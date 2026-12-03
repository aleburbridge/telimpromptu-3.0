import * as admin from "firebase-admin";
import * as functions from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import cors from "cors";
import { segments } from "./segments";
import {
  Segment,
  ScriptLine,
  Player,
  Script,
  Prompt,
  PromptObject,
  RoomData,
  GameType,
  FunniesState,
} from "./types";
import { roleToLastNameList } from "./role-to-lastname";

admin.initializeApp();
const firestore = admin.firestore();
const playersCollectionRef = firestore.collection("players");
const roomsCollectionRef = firestore.collection("rooms");

const corsHandler = cors({ origin: true });

const SUPPORTED_GAME_TYPES: readonly GameType[] = ["broadcast", "funnies"];
const DEFAULT_GAME_TYPE: GameType = "broadcast";

function normalizeGameType(value: unknown): GameType {
  if (typeof value === "string") {
    const lowered = value.toLowerCase();
    if ((SUPPORTED_GAME_TYPES as readonly string[]).includes(lowered)) {
      return lowered as GameType;
    }
  }
  return DEFAULT_GAME_TYPE;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

function normalizeStringRecordArray(
  value: unknown,
): Record<string, string[]> | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const result: Record<string, string[]> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const normalized = normalizeStringArray(entry);
    if (normalized.length > 0) {
      result[key] = normalized;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function normalizeFunniesResponses(
  value: unknown,
): Record<string, Record<string, string>> | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const responses: Record<string, Record<string, string>> = {};
  for (const [playerId, playerResponses] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (typeof playerResponses !== "object" || playerResponses === null) {
      continue;
    }
    const normalizedPlayerResponses: Record<string, string> = {};
    for (const [imageId, caption] of Object.entries(
      playerResponses as Record<string, unknown>,
    )) {
      if (typeof caption === "string") {
        normalizedPlayerResponses[imageId] = caption;
      }
    }
    if (Object.keys(normalizedPlayerResponses).length > 0) {
      responses[playerId] = normalizedPlayerResponses;
    }
  }
  return Object.keys(responses).length > 0 ? responses : undefined;
}

function normalizeFunniesState(value: unknown): FunniesState | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const images = normalizeStringArray(raw.images);
  const orders = normalizeStringRecordArray(raw.orders);
  const responses = normalizeFunniesResponses(raw.responses);
  const completedPlayers = normalizeStringArray(raw.completedPlayers);
  const hasOrders = orders && Object.keys(orders).length > 0;
  const hasResponses = responses && Object.keys(responses).length > 0;
  const hasCompleted = completedPlayers.length > 0;
  const hasImages = images.length > 0;

  if (!hasImages && !hasOrders && !hasResponses && !hasCompleted) {
    return null;
  }

  return {
    images,
    orders,
    responses,
    completedPlayers: hasCompleted ? completedPlayers : undefined,
    updatedAt: raw.updatedAt as admin.firestore.Timestamp | undefined,
  };
}

function containsAny(set: Set<string>, array: string[]): boolean {
  for (const item of array) {
    if (set.has(item)) {
      return true;
    }
  }
  return false;
}

export const getSegments = functions.https.onRequest((req, res) => {
  corsHandler(req, res, async () => {
    try {
      return res.status(200).send(segments);
    } catch (error) {
      console.error(error);
      return res
        .status(500)
        .send({ success: false, message: "Error getting segments" });
    }
  });
});

// ----------------- Player FUNCTIONS -------------------
async function isPlayerNameAvailable(
  playerName: string,
  roomId: string,
): Promise<boolean> {
  const querySnapshot = await playersCollectionRef
    .where("playerName", "==", playerName)
    .where("roomId", "==", roomId)
    .get();
  return querySnapshot.empty;
}

export const savePlayerToDb = functions.https.onRequest((req, res) => {
  corsHandler(req, res, async () => {
    try {
      const { playerName, roomId } = req.body;

      if (!playerName || !roomId) {
        return res
          .status(400)
          .send({
            success: false,
            message: "playerName and roomId are required",
          });
      }

      const available = await isPlayerNameAvailable(playerName, roomId);
      if (available) {
        const docRef = await playersCollectionRef.add({
          playerName: playerName,
          roomId: roomId,
          isReady: false,
          role: null,
          topicVote: null,
          prompts: [],
          createdAt: FieldValue.serverTimestamp(),
          lastActive: FieldValue.serverTimestamp(),
        });

        const roomDocRef = roomsCollectionRef.doc(roomId);
        await roomDocRef.update({
          players: FieldValue.arrayUnion(docRef.id),
        });

        return res.status(200).send({ success: true, playerId: docRef.id });
      } else {
        return res.status(409).send({ success: false, message: "Name taken" });
      }
    } catch (error) {
      console.error("Error in player creation process: ", error);
      return res
        .status(500)
        .send({
          success: false,
          message: "Failed to create player due to an error.",
        });
    }
  });
});

// ----------------- ROOM FUNCTIONS -------------------

const isRoomNameAvailable = async (roomName: string): Promise<boolean> => {
  const q = roomsCollectionRef.where(
    "roomNameLower",
    "==",
    roomName.toLowerCase(),
  );
  const docSnapshot = await q.get();
  return docSnapshot.empty;
};

export const getRoomDataFromRoomId = async (roomId: string) => {
  try {
    const docRef = roomsCollectionRef.doc(roomId);
    const docSnapshot = await docRef.get();
    if (docSnapshot.exists) {
      const rawData = docSnapshot.data() ?? {};
      const recordData = rawData as Record<string, unknown>;
      const roomData: RoomData = {
        ...(rawData as RoomData),
        id: docSnapshot.id,
        gameType: normalizeGameType(recordData.gameType),
        funnies: normalizeFunniesState(recordData.funnies),
      };
      return roomData;
    } else {
      console.error("Room not found:", roomId);
      return null;
    }
  } catch (error) {
    // CHRIS - i think standard practice is to re-throw the error
    console.error("Error getting room data from room ID:", error);
    return null;
  }
};

export const saveRoomToDb = functions.https.onRequest((req, res) => {
  corsHandler(req, res, async () => {
    try {
      const { roomName, password, gameType } = req.body;

      if (!roomName || !password) {
        return res
          .status(400)
          .send({
            success: false,
            message: "roomName and password are required",
          });
      }

      const available = await isRoomNameAvailable(roomName);
      if (!available) {
        return res
          .status(400)
          .send({ success: false, message: "Room name taken" });
      }

      const resolvedGameType = normalizeGameType(gameType);

      const docRef = await roomsCollectionRef.add({
        roomName: roomName,
        roomNameLower: roomName.toLowerCase(),
        password: password,
        gameType: resolvedGameType,
        funnies: null,
        players: [],
        rolesAssigned: false,
        segmentIds: null,
        responses: {},
        headlineWriterId: null,
        headline: null,
        isJoinable: true,
        topic: null,
        teleprompterSpeed: 2,
        currentPage: null,
        gamesPlayed: 0,
        createdAt: new Date(),
      });

      return res
        .status(200)
        .send({ success: true, roomId: docRef.id, gameType: resolvedGameType });
    } catch (error) {
      console.error("Could not save room", error);
      return res
        .status(500)
        .send({ success: false, message: "Error saving room to database" });
    }
  });
});

async function readRoomPlayers(roomId: string): Promise<Player[]> {
  const snapshot = await playersCollectionRef.where("roomId", "==", roomId).get();
  return snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Player);
}

export const getPlayersInRoom = functions.https.onRequest((req, res) => {
  // returns list of player objects
  corsHandler(req, res, async () => {
    try {
      const { roomId } = req.query;

      if (typeof roomId !== "string" || !roomId) {
        return res
          .status(400)
          .send({ success: false, message: "roomId is required" });
      }

      return res.status(200).send(await readRoomPlayers(roomId));
    } catch (error) {
      console.error(`Error getting players from room`, error);
      return res
        .status(500)
        .send({ success: false, message: "Error getting players from room" });
    }
  });
});

export const getRoomData = functions.https.onRequest((req, res) => {
  corsHandler(req, res, async () => {
    try {
      const { roomId } = req.query;

      if (!roomId) {
        return res
          .status(400)
          .send({ success: false, message: "roomId is required" });
      }

      const roomData = await getRoomDataFromRoomId(roomId as string);
      return res.status(200).send(roomData);
    } catch (error) {
      console.error(`Error getting room data`, error);
      return res
        .status(500)
        .send({ success: false, message: "Error getting room data" });
    }
  });
});

// ---------- GAME FUNCTIONS ---------------

enum Topics {
  Any = "any",
  Sports = "sports",
  Politics = "politics",
  Crime = "crime",
  Other = "any",
}

const topicToRolesMap = new Map<string, string[]>([
  [
    Topics.Any.toLowerCase(),
    [
      "fieldreporter",
      "guestexpert",
      "mother",
      "witness",
      "bystander",
      "expert",
    ],
  ],
  [
    Topics.Sports.toLowerCase(),
    [
      "player",
      "coach",
      "fan",
      "analyst",
      "referee",
      "commentator",
      "sportscaster",
      "athlete",
    ],
  ],
  [
    Topics.Politics.toLowerCase(),
    [
      "politician",
      "politicalcorrespondent",
      "campaignstrategist",
      "voter",
      "pundit",
      "advisor",
      "lobbyist",
    ],
  ],
  [
    Topics.Crime.toLowerCase(),
    [
      "criminal",
      "detective",
      "witness",
      "criminologist",
      "guestexpert",
      "prosecutor",
      "defense",
      "victim",
    ],
  ],
]);

// checks if all topics are in then tallies the votes when they are
export const onTopicVoteSubmitted = functions.firestore
  .document("players/{playerId}")
  .onUpdate(async (change, context) => {
    const playerId = context.params.playerId;
    const beforeData = change.before.data();
    const afterData = change.after.data();

    console.log('🔍 [onTopicVoteSubmitted] Player', playerId, 'vote changed from', beforeData.topicVote, 'to', afterData.topicVote);

    const topicVotedOn = beforeData.topicVote !== afterData.topicVote;
    if (!topicVotedOn) {
      return null;
    }

    const isNewData = beforeData.topicVote !== afterData.topicVote;
    if (isNewData) {
      try {
        const roomId = afterData.roomId;
        console.log('🔍 [onTopicVoteSubmitted] Checking votes for roomId:', roomId);
        const roomDoc = await roomsCollectionRef.doc(roomId).get();
        if (!roomDoc.exists) {
          throw new Error(`Room with ID ${roomId} does not exist`);
        }

        const roomData = roomDoc.data();
        if (roomData) {
          const playerIds = roomData.players || [];
          console.log('🔍 [onTopicVoteSubmitted] PlayerIds in room:', playerIds);
          
          // Get actual player data to check topic votes
          const playerDocsQuery = playersCollectionRef.where("roomId", "==", roomId);
          const playerSnapshot = await playerDocsQuery.get();
          const players = playerSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as (Player & { id: string })[];
          console.log('🔍 [onTopicVoteSubmitted] All players and their votes:', players.map(p => ({ id: p.id, name: p.playerName, vote: p.topicVote })));
          
          const isAllVotesIn = players.every(
            (player: any) => player.topicVote !== null,
          );
          console.log('🔍 [onTopicVoteSubmitted] All votes in?', isAllVotesIn);

          if (!isAllVotesIn) {
            return null;
          }

          console.log('🔍 [onTopicVoteSubmitted] Tallying votes');
          await tallyVotes(roomId);
        }
      } catch (error) {
        console.error("🔍 [onTopicVoteSubmitted] Error checking if all votes are in:", error);
        throw error;
      }
    }

    return null;
  });

async function tallyVotes(roomId: string) {
  try {
    console.log('🔍 [tallyVotes] Starting vote tally for roomId:', roomId);
    const roomPlayersQuery = playersCollectionRef.where("roomId", "==", roomId);
    const querySnapshot = await roomPlayersQuery.get();
    const topicVotes: string[] = [];

    querySnapshot.docs.forEach((doc) => {
      const player = doc.data() as Player;
      console.log('���� [tallyVotes] Player', player.playerName, 'voted for:', player.topicVote);
      topicVotes.push(player.topicVote);
    });

    console.log('🔍 [tallyVotes] All votes:', topicVotes);

    for (let i = topicVotes.length - 1; i > 0; i--) {
      const randomIndex = Math.floor(Math.random() * (i + 1));
      [topicVotes[i], topicVotes[randomIndex]] = [
        topicVotes[randomIndex],
        topicVotes[i],
      ];
    }

    let topicToAssign = "other";

    if (topicVotes.length === 0) {
      console.log('🔍 [tallyVotes] No votes found, assigning default topic:', topicToAssign);
      await setRoomTopic(roomId, topicToAssign);
      return;
    }

    topicToAssign = topicVotes[Math.floor(Math.random() * topicVotes.length)];
    console.log('🔍 [tallyVotes] Selected topic:', topicToAssign);

    await setRoomTopic(roomId, topicToAssign);
  } catch (error) {
    console.error('🔍 [tallyVotes] Error:', error);
    throw new Error("Error tallying topic votes");
  }
}

async function setRoomTopic(roomId: string, topic: string): Promise<void> {
  try {
    console.log('🔍 [setRoomTopic] Setting topic', topic, 'for roomId:', roomId);
    const roomDocRef = roomsCollectionRef.doc(roomId);
    await firestore.runTransaction(async (transaction) => {
      const room = await transaction.get(roomDocRef);
      if (room.data()?.topic) return;
      transaction.update(roomDocRef, { topic, isJoinable: false });
    });
  } catch (error) {
    console.error("🔍 [setRoomTopic] Error setting room topic:", error);
  }
}

export async function randomlyAssignHeadlineWriter(roomId: string) {
  if (roomId === null || roomId === "") {
    return { success: false, message: `room does not exist` };
  }

  const roomData = await getRoomDataFromRoomId(roomId);
  let players = [];
  if (roomData && roomData.headlineWriterId && roomData.gamesPlayed < 1) {
    return;
  }

  try {
    if (roomData) {
      players = roomData.players;
      console.log("players are", players);
    }
    const luckyGuy = players[Math.floor(Math.random() * players.length)];
    const roomDocRef = roomsCollectionRef.doc(roomId);
    await roomDocRef.update({ headlineWriterId: luckyGuy });

    return {
      success: true,
      message: `Headline writer assigned as ${luckyGuy.id}`,
    };
  } catch (error) {
    console.error("Error in assigning headline writer:", error);
    return { success: false, message: `Headline writer not assigned` };
  }
}

export const onTopicAssigned = functions.firestore
  .document("rooms/{roomId}")
  .onUpdate(async (change, context) => {
    const roomId = context.params.roomId;
    console.log('🔍 [onTopicAssigned] Triggered for roomId:', roomId);

    const beforeData = change.before.data();
    const afterData = change.after.data();

    const topic = afterData.topic;
    if (!topic || beforeData.topic === topic) return null;

    try {
      const roomRef = roomsCollectionRef.doc(roomId);
      const room = await roomRef.get();
      if (!room.exists || room.data()?.segmentIds?.length) return null;
      await randomlyAssignHeadlineWriter(roomId);
      await assignRoles(roomId);

      const players = await readRoomPlayers(roomId);
      const roles = players.flatMap((player) => player.role ? [player.role] : []);
      if (!roles.length || roles.length !== players.length) {
        throw new Error(`Roles are missing for room ID ${roomId}`);
      }

      const segmentIds = generateListOfSegmentIds(topic, roles);
      const script = aggregateScriptData(segmentIds);
      const assignedPrompts = assignPrompts(script.lines, script.prompts, players);
      const batch = firestore.batch();
      for (const [player, assignment] of assignedPrompts.entries()) {
        const promptIds = assignment.flatMap(getPrompts).map((prompt) => prompt.id);
        batch.update(playersCollectionRef.doc(player), { prompts: promptIds });
      }
      // Open the headline page once the whole cast has its prompts.
      batch.update(roomRef, { segmentIds, rolesAssigned: true });
      await batch.commit();
    } catch (error) {
      console.error("🔍 [onTopicAssigned] Error in API calls: ", error);
    }

    return null;
  });

const assignRoles = async (roomId: string) => {
  try {
    const roomData = await getRoomDataFromRoomId(roomId);
    if (!roomData || !roomData.topic) {
      throw new Error("Room data is incomplete or topic is missing");
    }

    const topic = roomData.topic as Topics;
    const specificRoles = topicToRolesMap.get(topic.toLowerCase()) || [];
    const anyRoles = topicToRolesMap.get(Topics.Any.toLowerCase()) || [];
    const roles = [...new Set([...specificRoles, ...anyRoles])].filter((role) =>
      segments.some((segment) =>
        segment.tag === segmentTags.segment &&
        segmentHasTopic(segment, topic) &&
        segmentContainsOnlyTheseRoles(segment, ["host", "cohost", role]) &&
        segment.lines.some((line) => line.speaker.toLowerCase() === role),
      ),
    );

    // Shuffle roles
    for (let i = roles.length - 1; i > 0; i--) {
      const randomIndex = Math.floor(Math.random() * (i + 1));
      [roles[i], roles[randomIndex]] = [roles[randomIndex], roles[i]];
    }

    const roomPlayersQuery = playersCollectionRef.where("roomId", "==", roomId);
    const querySnapshot = await roomPlayersQuery.get();
    const players: Player[] = querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Player[];

    console.log('🔍 [assignRoles] Assigning roles to', players.length, 'players');
    console.log('🔍 [assignRoles] Available roles:', roles);

    let motherPlayer: Player | null = null;
    let randomPlayerName = "";

        for (const [index, player] of players.entries()) {
      let role = "";
      if (index === 0) {
        role = "host";
      } else if (index === 1) {
        role = "cohost";
      } else {
        // Ensure we cycle through available roles instead of falling back to "viewer"
        if (roles.length > 0) {
          const roleIndex = (index - 2) % roles.length;
          role = roles[roleIndex];
        } else {
          // Emergency fallback if no roles available
          role = "guestexpert";
        }
      }

      console.log('🔍 [assignRoles] Assigning role', role, 'to player', player.playerName, 'at index', index);

      const playerDocRef = playersCollectionRef.doc(player.id);
      const lastName = getRandomLastName(role);

      if (role === "mother") {
        motherPlayer = player;
      }

      try {
        await playerDocRef.update({ role: role, lastName: lastName });
        console.log('🔍 [assignRoles] Successfully updated player', player.playerName, 'with role:', role, 'lastName:', lastName);
      } catch (updateError) {
        console.error('🔍 [assignRoles] Failed to update player', player.playerName, 'with role:', role, 'Error:', updateError);
        throw updateError; // Re-throw to be caught by outer catch
      }
    }

    console.log('🔍 [assignRoles] Successfully assigned roles to all players');

    if (motherPlayer) {
      const otherPlayers = players.filter(
        (player) => player.id !== motherPlayer!.id,
      );
      const randomPlayer =
        otherPlayers[Math.floor(Math.random() * otherPlayers.length)];
      randomPlayerName = randomPlayer ? randomPlayer.playerName : "";

      if (randomPlayerName) {
        const roomDocRef = roomsCollectionRef.doc(roomId);
        await roomDocRef.update({ motherOf: randomPlayerName });
      }
    }
  } catch (error) {
    console.error("Error assigning roles:", error);
  }
};

export default assignRoles;
const getRandomLastName = (role: string) => {
  const roleEntry = roleToLastNameList.find((entry) => entry.role === role);
  if (roleEntry) {
    const lastNames = roleEntry.lastNames;
    return lastNames[Math.floor(Math.random() * lastNames.length)];
  }
  console.warn(`🔍 [getRandomLastName] No last names found for role: ${role}, using fallback`);
  return "Unknown"; // Fallback last name instead of empty string
};

function assignPrompts(
  scriptLines: ScriptLine[],
  promptObjects: PromptObject[],
  players: Player[],
): Map<string, PromptObject[]> {
  const speakerToReferencedVariables =
    mapSpeakersToPromptsReferenced(scriptLines);

  const playerToAssignedPrompts = new Map<string, PromptObject[]>();
  for (const player of players) {
    playerToAssignedPrompts.set(player.id, []);
  }

  for (const promptObject of promptObjects) {
    const prompts = getPrompts(promptObject);
    console.log('🔍 [assignPrompts] Processing prompt object:', promptObject.id || promptObject.groupId);

    let curMinPrompts = Infinity;
    let eligiblePlayerIds: string[] = [];
    for (const player of players) {
      // todo this should error or something
      const playerRole = player.role?.toLowerCase() ?? "";
      const playerId = player.id;
      const promptIds = prompts.map((p) => p.id!);
      const playerSpeaksPromptValue =
        speakerToReferencedVariables[playerRole] &&
        containsAny(speakerToReferencedVariables[playerRole], promptIds);
      const isPlayerEligibleForPrompt = !playerSpeaksPromptValue;
      console.log('🔍 [assignPrompts] Player', player.playerName, '(', playerRole, ') eligible for prompt?', isPlayerEligibleForPrompt, 'speaks prompt?', playerSpeaksPromptValue);
      if (!isPlayerEligibleForPrompt) {
        continue;
      }

      const numPromptsAssignedToPlayer =
        playerToAssignedPrompts.get(playerId)?.length ?? 0;
      if (numPromptsAssignedToPlayer <= curMinPrompts) {
        if (numPromptsAssignedToPlayer < curMinPrompts) {
          curMinPrompts = numPromptsAssignedToPlayer;
          eligiblePlayerIds = [];
        }
        eligiblePlayerIds.push(playerId);
      }
    }

    console.log('🔍 [assignPrompts] Eligible players for prompt:', eligiblePlayerIds);
    if (eligiblePlayerIds.length === 0) {
      console.warn(`No eligible players for prompt ${promptObject.id}, assigning to random player`);
      eligiblePlayerIds = players.map(p => p.id);
    }

    const playerIdToAssign = getRandomElement(eligiblePlayerIds);
    console.log('🔍 [assignPrompts] Assigned prompt to player:', playerIdToAssign);
    const assignedPrompts = playerToAssignedPrompts.get(playerIdToAssign)!;

    if (promptObject.groupId) {
      if (!assignedPrompts.some((p) => p.groupId === promptObject.groupId)) {
        assignedPrompts.push(promptObject);
      }
    } else {
      assignedPrompts.push(promptObject);
    }
  }
  return playerToAssignedPrompts;
}

// ----------- SCRIPT FUNCTIONS -----------------

const segmentTags = {
  introduction: "introduction",
  segment: "segment",
  closing: "closing",
};

const getRandomElement = (array: any[]) => {
  return array[Math.floor(Math.random() * array.length)];
};

const segmentHasTopic = (segment: Segment, topic: string) => {
  return (
    segment.topic === "any" ||
    segment.topic.toLowerCase() === topic.toLowerCase()
  );
};

const segmentContainsOnlyTheseRoles = (segment: Segment, roles: string[]) => {
  const segmentRoles = segment.lines.map((l) => l.speaker.toLowerCase());
  const lowerCaseRoles = roles.map((role) => role.toLowerCase());
  return segmentRoles.every((role) => lowerCaseRoles.includes(role));
};

function generateListOfSegmentIds(
  topic: string,
  roles: string[],
) {
  console.log('🔍 [generateListOfSegmentIds] Building script for topic:', topic, 'with roles:', roles);
  const out: string[] = [];

  // Add introduction segment
  const introSegments = segments.filter(
    (s) =>
      s.tag === segmentTags.introduction &&
      segmentHasTopic(s, topic) &&
      segmentContainsOnlyTheseRoles(s, roles),
  );
  const chosenIntroSegment = getRandomElement(introSegments);
  out.push(chosenIntroSegment.id);

  // Get all available story segments
  const availableStorySegments = segments.filter(
    (s) =>
      s.tag === segmentTags.segment &&
      segmentHasTopic(s, topic) &&
      segmentContainsOnlyTheseRoles(s, roles),
  );

  console.log('🔍 [generateListOfSegmentIds] Available story segments:', availableStorySegments.length);

  // Give each guest a story segment. Multiple versions of the same interview
  // are alternatives, so a guest won't get reintroduced with a different premise.
  const rolesCovered = new Set(['host', 'cohost']); // Host and cohost always have lines
  for (const role of roles.map(role => role.toLowerCase())) {
    if (rolesCovered.has(role)) continue;

    const segmentsForRole = availableStorySegments.filter(segment =>
      segment.lines.some(line => line.speaker.toLowerCase() === role),
    );

    console.log('🔍 [generateListOfSegmentIds] Segments available for role', role + ':', segmentsForRole.length);

    if (segmentsForRole.length > 0) {
      const chosenSegment = getRandomElement(segmentsForRole);
      out.push(chosenSegment.id);

      const segmentRoles = chosenSegment.lines.map((line: ScriptLine) => line.speaker.toLowerCase());
      segmentRoles.forEach((segmentRole: string) => rolesCovered.add(segmentRole));

      console.log('🔍 [generateListOfSegmentIds] Added segment', chosenSegment.id, 'for role', role);
    } else {
      console.warn('🔍 [generateListOfSegmentIds] No segments found for role:', role);
    }
  }

  // Add closing segment
  const closingSegments = segments.filter(
    (s) =>
      s.tag === segmentTags.closing &&
      segmentHasTopic(s, topic) &&
      segmentContainsOnlyTheseRoles(s, roles),
  );
  const chosenClosingSegment = getRandomElement(closingSegments);
  out.push(chosenClosingSegment.id);

  console.log('🔍 [generateListOfSegmentIds] Final segment list:', out);
  console.log('🔍 [generateListOfSegmentIds] Roles covered:', Array.from(rolesCovered));

  return out;
}

function aggregateScriptData(segmentIds: string[]): Script {
  const script: Script = { lines: [], prompts: [] };
  const seenPromptIds = new Set<string>();
  for (const segmentId of segmentIds) {
    const eligibleSegments = segments.filter(
      (s) => s.id.toLowerCase() === segmentId.toLowerCase(),
    );
    if (eligibleSegments.length !== 1) {
      throw new Error(`CAN'T BUILD THE SCRIPT, ${segmentId} does not exist`);
    }
    script.lines.push(...eligibleSegments[0].lines);
    for (const prompt of eligibleSegments[0].prompts) {
      // Recurring bits can share an answer across more than one segment.
      if (prompt.id) {
        if (seenPromptIds.has(prompt.id)) continue;
        seenPromptIds.add(prompt.id);
      }
      script.prompts.push(prompt);
    }
  }
  return script;
}

function mapSpeakersToPromptsReferenced(
  scriptLines: ScriptLine[],
): Record<string, Set<string>> {
  const speakerToReferencedVariables: Record<string, Set<string>> = {};
  for (const line of scriptLines) {
    const lineSpeaker = line.speaker.toLowerCase();
    if (!(lineSpeaker in speakerToReferencedVariables)) {
      speakerToReferencedVariables[lineSpeaker] = new Set<string>();
    }

    const promptIdsReferenced = getReferencedPrompts(line.content);
    for (const promptId of promptIdsReferenced) {
      speakerToReferencedVariables[lineSpeaker].add(promptId);
    }
  }
  return speakerToReferencedVariables;
}

function getReferencedPrompts(scriptText: string) {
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

function getPrompts(promptObject: PromptObject): Prompt[] {
  // guaranteed every prompt object has subprompts or is itself a prompt
  return promptObject.subPrompts ?? [promptObject];
}
