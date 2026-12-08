import { FieldPath, runTransaction } from "firebase/firestore";
import { getPlayersInRoom } from "./room-utils";
import axios from "../config/axios";
import { REGION, PROJECT_ID } from "../config/firebase";

export function getPromptOwners(players) {
  // Older rounds can have multiple claims on the same answer slot.
  const owners = new Map();
  for (const player of players) {
    for (const id of player.prompts ?? []) {
      if (!owners.has(id) || player.id < owners.get(id)) owners.set(id, player.id);
    }
  }
  return owners;
}

export function hasPromptAnswer(responses, id) {
  return typeof responses?.[id] === "string" && responses[id].trim() !== "";
}

function getPromptDependencies({ description = "", context = [] }) {
  return [
    ...context.map(({ promptId }) => promptId),
    ...Array.from(description.matchAll(/\{!([\w-]+)\}/g), ([, id]) => id),
  ];
}

export function isPromptReady(prompt, responses) {
  return getPromptDependencies(prompt).every(id => hasPromptAnswer(responses, id));
}

export function savePromptAnswer(roomRef, id, answer) {
  return runTransaction(roomRef.firestore, async transaction => {
    const room = await transaction.get(roomRef);
    if (!room.exists()) throw new Error("This room is no longer available.");
    if (!hasPromptAnswer(room.data().responses, id)) {
      transaction.update(roomRef, new FieldPath("responses", id), answer);
    }
  });
}

// call this every time someone answers a prompt
// but make sure someone doesnt get served a prompt already served!!!
export function getAvailablePrompts(segment, answers) {
    return segment.prompts
      .filter(prompt => !prompt.dependencies || prompt.dependencies.every(dep => dep in answers))
      .reduce((acc, prompt) => ({ ...acc, [prompt.id]: prompt.description }), {});
}

// Assigns prompts to the input list of players.
// Returns a map from player ID to the prompts they are assigned to.
//
// @details
// Players are not able to receive prompts that they will speak in the final
// script. For example, if the player assigned is to the "Host" role, they will
// not be eligible to receive any prompt used in a script line with the "Host"
// speaker.
//
// Attempts to assign in a way that balances the number of prompts a player has
// to fulfill. Does so in a lazy, not very well-done way. I'm gonna be honest.
//
// input:
// - scriptLines: list<ScriptLine>
//  - example: {speaker: "Host", content: 'Tonight we have a special treat for you all. We have {@zookeeper} the zookeeper here from the {!zoo-name}!' },
// - promptObjects: list of JSON objects representing the prompts to assign.
//                  Two schemas are expected:
//    1. Prompt: {id: string, description: string, dependencies: list<string>}
//    2. PromptGroup: {groupId: string, prompts: list<Prompt>}
// - list<Player>
//    - example: [{id: "1", role: "Host"}, {id: "2", role: "Cohost"}]
// output:
// - map<string, list<AssignedPrompt>>
export function assignPrompts(scriptLines, promptObjects, players) {
  const speakerToReferencedVariables = mapSpeakersToPromptsReferenced(scriptLines);

  // Output object; will store all players to a list of the prompts they've
  // been assigned to.
  const playerToAssignedPrompts = new Map();
  for (const player of players) {
    playerToAssignedPrompts.set(player.id, []);
  }

  // TODO: Iterating through this based on the input order.
  // To better balance prompt assignments, the list we iterate through should
  // be sorted based on the number of prompts contained within a promptObject.
  // I.e.: If a list has prompt objects of size {1, 1, 3}, we should iterate in
  // the order {3, 1, 1}. We could do this through a custom sort on size of
  // getPrompts's result.
  // Not doing this cos it doesn't matter that much for V1.
  for (const promptObject of promptObjects) {
    const prompts = getPrompts(promptObject);

    // assign to an eligible player with the least amount of prompts assigned
    // to them already.
    let curMinPrompts = Infinity;
    let eligiblePlayerIds = [];
    for (const player of players) {
      const playerId = player.id;
      const isPlayerEligibleForPrompt = !(playerId in speakerToReferencedVariables) ||
        containsAny(speakerToReferencedVariables[playerId], prompts.map(p => p.id));
      if (!isPlayerEligibleForPrompt) {
        continue;
      }

      const numPromptsAssignedToPlayer = playerToAssignedPrompts.get(playerId).length;
      if (numPromptsAssignedToPlayer <= curMinPrompts) {
        if (numPromptsAssignedToPlayer < curMinPrompts) {
          curMinPrompts = numPromptsAssignedToPlayer;
          eligiblePlayerIds = [];
        }
        eligiblePlayerIds.push(playerId);
      }
    }

    if (eligiblePlayerIds.length === 0) {
      throw new Error(`For some reason, couldn't assign prompt ${promptObject}`);
    }

    const playerIdToAssign = getRandomElement(eligiblePlayerIds);
    const assignedPrompts = playerToAssignedPrompts.get(playerIdToAssign);

    // Handle groupId to ensure group prompts are treated as one unit
    if (promptObject.groupId) {
      if (!assignedPrompts.some(p => p.groupId === promptObject.groupId)) {
        assignedPrompts.push(promptObject);
      }
    } else {
      for (const prompt of prompts) {
        assignedPrompts.push(prompt);
      }
    }
  }
  return playerToAssignedPrompts;
}


function getRandomElement(list) {
  const randomIndex = Math.floor(Math.random() * list.length);
  return list[randomIndex];
}

function containsAny(set, values) {
  for (const value of values) {
    if (set.has(value)) {
        return true;
    }
  }
  return false;
}

// Returns all the prompts referenced by the input prompt object
function getPrompts(promptObject) {
  if (promptObject.hasOwnProperty("prompts")) {
    return promptObject.prompts;
  }
  return [promptObject];
}

// Returns a map of speakers to the prompts that they will reference in the
// final script based on the input script lines.
function mapSpeakersToPromptsReferenced(scriptLines) {
  const speakerToReferencedVariables = {};
  for (const line of scriptLines) {
    const lineSpeaker = line.speaker;
    if (!(lineSpeaker in speakerToReferencedVariables)) {
      speakerToReferencedVariables[lineSpeaker] = new Set();
    }

    const promptIdsReferenced = getReferencedPrompts(line.content);
    for (const promptId of promptIdsReferenced) {
      speakerToReferencedVariables[lineSpeaker].add(promptId);
    }
  }
  return speakerToReferencedVariables;
}

// Returns a list of prompt IDs referenced by a given ScriptLine's content.
//
// Example: "That's right {@Cohost}, {!dog_name} really did {!dog_action}"
// Output: ["dog_name", "dog_action"]
function getReferencedPrompts(scriptText) {
  // match against {!TOKEN}
  const promptIdRegex = /{!([^\s{}]+)}/g;
  const promptIds = [];
  let match;

  // Loop through all matches and extract tokens
  while ((match = promptIdRegex.exec(scriptText)) !== null) {
    promptIds.push(match[1]); // Add the matched token to the tokens array
  }
  return promptIds;
}

// input:
//  - text: string
//     - example: "Welcome to tonight's story, {#headline}. I'm {@cohost}. I {!cohost_activity} on the weekends."
//  - gameVariables: map<string: string>
//     - example: {"headline": "dog dead"}
//  - players: list<Player>
//     - example: [{role: "cohost", name: "chris"}]
//  - promptVariables: map {string: string}
//     - example: {"cohost_activity": "dig holes"}
// output: string
//  - example: "Welcome to tonight's story, dog dead. I'm chris. I dig holes on the weekends."
export function interpolateScriptLineContent(text, gameVariables, players, promptVariables) {
  let outputText = text;

  // match and replace {!TOKEN}
  outputText = outputText.replace(/{!(.*?)}/g, (match, promptVariableId) => {
    return promptVariables[promptVariableId.trim()] || match;
  });
  // match and replace {#TOKEN}
  outputText = outputText.replace(/{#(.*?)}/g, (match, gameVariableId) => {
    return gameVariables[gameVariableId.trim()] || match;
  });
  // match and replace {@TOKEN}
  outputText = outputText.replace(/{@(.*?)}/g, (match, roleName) => {
    const playersWithName = players.filter(p => p.role === roleName)
    if (playersWithName.length !== 1) {
      return match;
    }
    return playersWithName[0].name;
  });

  return outputText;
}

export function fillPromptSpeakers(prompts, players) {
  const getPlayerNameByRole = (role) => {
    const player = players.find(p => p.role?.toLowerCase() === role.toLowerCase());
    return player ? `${player.playerName}` : role;
  };

  return prompts.map(prompt => {
    return {...prompt, speaker: getPlayerNameByRole(prompt.speaker)}
  });
}

export async function replaceSpeakerInPrompts(prompts, roomId) {
  return fillPromptSpeakers(prompts, await getPlayersInRoom(roomId));
}

export function getScriptPromptsById(segments) {
  return new Map(segments.flatMap(({ prompts = [] }) =>
    prompts.flatMap(prompt => (prompt.subPrompts ?? [prompt]).map(entry => [entry.id, entry])),
  ));
}

export function getPromptPlaceholders({ segments, players }, segmentId, prompt) {
  const segment = segments.find(({ id }) => id === segmentId);
  const roles = new Set((segment.speakers ?? segment.lines.map(({ speaker }) => speaker))
    .map(role => role.toLowerCase()).filter(role => role !== "mother-child"));
  const nameOptions = players.filter(({ role }) => roles.has(role?.toLowerCase())).flatMap(player => {
    const role = player.role.toLowerCase();
    return [
      { token: `{@${role}}`, label: player.playerName },
      { token: `{@${role}-lastname}`, label: player.lastName },
    ];
  });

  const promptsById = getScriptPromptsById(segments);
  const dependents = new Set([prompt.id]);
  for (const dependent of dependents) {
    for (const [id, definition] of promptsById) {
      if (getPromptDependencies(definition).includes(dependent)) dependents.add(id);
    }
  }

  // An update from a different guest can appear in the next broadcast.
  const rotatingUpdates = new Set(segments.map(({ continuity }) => continuity?.updateId));
  const localIds = getScriptPromptsById([segment]).keys();
  const contextIds = (prompt.context ?? []).map(({ promptId }) => promptId).filter(id => !rotatingUpdates.has(id));
  const answerOptions = [...new Set([...localIds, ...contextIds])].flatMap(id => {
    const definition = promptsById.get(id);
    return definition && !dependents.has(id) ? [{ token: `{!${id}}`, label: definition.description }] : [];
  });

  return [...nameOptions, ...answerOptions, { token: "{#headline}", label: "Headline" }];
}

export function getRoomScriptSegments(room, catalog) {
  const ids = room?.segmentIds;
  if (!ids?.length) return null;
  const published = room.scriptSegments;
  if (published?.length === ids.length && published.every((segment, index) => segment.id === ids[index])) {
    return published;
  }
  const segments = catalog && ids.map(id => catalog.get(id));
  return segments?.every(Boolean) ? segments : null;
}

export function fillPromptPlaceholders(prompts, roomData, players, { includePromptResponses = false } = {}) {
  const responses = roomData.responses || {};
  const namesMapping = {};
  players.forEach(player => {
    const role = player.role?.toLowerCase();
    if (!role || Object.hasOwn(namesMapping, role)) return;
    namesMapping[role] = player.playerName;
    namesMapping[`${role}-lastname`] = player.lastName;
  });
  const momChild = getMomChild(roomData, players);
  const getResponse = id => id === 'whose-mom' ? momChild?.playerName : responses[id];

  return prompts.map(prompt => {
    const text = prompt.description || prompt.content;
    const parts = includePromptResponses ? [] : null;
    let cursor = 0;
    // One pass keeps literal tokens inside player-written text intact.
    const prefilledDescription = text.replace(/\{([!@#])([\w-]+)\}([.!?])?/g, (match, kind, id, ending, index) => {
      let replacement = namesMapping[id];
      if (kind === '!') replacement = getResponse(id);
      if (kind === '#') replacement = roomData[id === 'mother-of' ? 'motherOf' : id];
      if (!replacement) return match;

      if (ending) {
        replacement = String(replacement).trimEnd();
        if (ending !== '.' && /[^.]\.$/.test(replacement)) replacement = replacement.slice(0, -1);
        else if (/[.!?…][”"’')\]]*$/.test(replacement)) ending = '';
      }

      if (parts) {
        const variable = kind === '@'
          ? { field: id.endsWith('-lastname') ? 'lastName' : 'playerName', key: id.replace(/-lastname$/, '') }
          : kind === '#' && id === 'headline' ? { field: 'headline' } : undefined;
        parts.push({ text: text.slice(cursor, index) }, {
          text: String(replacement),
          ...(kind === '!' && { promptId: id }),
          ...(variable && { variable }),
        });
        if (ending) parts.push({ text: ending });
        cursor = index + match.length;
      }
      return ending ? replacement + ending : replacement;
    });

    if (parts) {
      parts.push({ text: text.slice(cursor) });
      return { ...prompt, description: prefilledDescription, content: prefilledDescription, parts };
    }
    const context = prompt.context?.flatMap(entry => {
      const text = getResponse(entry.promptId);
      return text ? [{ ...entry, text }] : [];
    });
    return { ...prompt, description: prefilledDescription, content: prefilledDescription, ...(context && { context }) };
  });
}

function getMomChild(room, players) {
  const childId = room.responses?.['whose-mom'];
  return childId
    ? players.find(player => player.id === childId)
    : players.find(player => player.playerName === room.motherOf);
}

const momSignOffIntroductions = new Set([
  "We've saved the last word for {#mother-of}'s mom. You're on the air, ma'am.",
  "We've saved the last word for {!whose-mom}'s mom. You're on the air, ma'am.",
  "We'll leave you with one last call. We have {!whose-mom}'s mom on the line.",
]);

export function renderTeleprompterDialogue(segments, room, players, options) {
  const child = getMomChild(room, players);

  return segments.flatMap(segment => {
    let greetedMom = false;
    return fillPromptPlaceholders(segment.lines, room, players, options).map(({ speaker, content, parts }, index) => {
      const role = speaker.toLowerCase();
      const player = role === 'mother-child' ? child : players.find(p => p.role?.toLowerCase() === role);
      const isMomChild = child && player?.id === child.id;
      const followsMom = segment.lines[index - 1]?.speaker.toLowerCase() === 'mother';
      if (isMomChild && momSignOffIntroductions.has(segment.lines[index].content)) {
        content = "We've said the last word for a caller named....why, it's my mom!";
        if (parts) parts = [{ text: content }];
      }
      if (!segment.continuity && !greetedMom && followsMom && role !== 'mother' && isMomChild) {
        content = 'Hi, Mom! ' + content;
        parts?.unshift({ text: 'Hi, Mom! ' });
        greetedMom = true;
      }
      return {
        speaker: player?.playerName || speaker,
        content,
        ...(parts && { parts, speakerRole: player?.role?.toLowerCase() }),
      };
    });
  });
}

export async function getSegments() {
  const response = await axios.get(`https://${REGION}-${PROJECT_ID}.cloudfunctions.net/getSegments`);
  return response.data || [];
}

const scriptReviewUrl = process.env.REACT_APP_SCRIPT_REVIEW_URL
  || `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/getScriptReview`;

export async function getScriptReview(topic, segmentIds, signal) {
  const { data } = await axios.get(scriptReviewUrl, {
    params: { topic, segmentIds: segmentIds?.join(',') },
    signal,
  });
  if (!Array.isArray(data?.segments) || data.segments.length < 2) {
    throw new Error('Script review is unavailable.');
  }
  return data;
}

export async function sendScriptReviewEdit(key, body) {
  const url = scriptReviewUrl.replace(/getScriptReview$/, 'updateScriptReview');
  const headers = { Authorization: `Bearer ${key}` };
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    headers,
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const { message } = await response.json().catch(() => ({}));
    throw new Error(message || 'Could not reach the script editor. Try again.');
  }
}

export async function getSegmentData(segmentId) {
  const segments = await getSegments();
  const segment = segments.find(s => s.id === segmentId);
  if (!segment) {
      throw new Error(`Segment with ID ${segmentId} not found`);
  }
  return segment;
}
