import * as admin from "firebase-admin";
import * as functions from "firebase-functions";
import { FieldValue, GrpcStatus } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import cors from "cors";
import { segments } from "./segments";
import { assignPrompts } from "./prompt-assignments";
import {
  Segment,
  ScriptLine,
  Player,
  Script,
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
function newPlayerData(playerName: string, roomId: string) {
  return {
    playerName,
    roomId,
    isReady: false,
    role: null,
    topicVote: null,
    prompts: [],
    createdAt: FieldValue.serverTimestamp(),
    lastActive: FieldValue.serverTimestamp(),
  };
}

function savePlayer(requirePassword: boolean) {
  return functions.https.onRequest((req, res) => {
    corsHandler(req, res, async () => {
      try {
        const { playerName, roomId, password } = req.body ?? {};
        if (typeof playerName !== "string" || !playerName ||
            typeof roomId !== "string" || !roomId || roomId.includes("/")) {
          return res.status(400).send({
            success: false,
            message: "playerName and roomId are required",
          });
        }
        if (requirePassword && (typeof password !== "string" || !password)) {
          return res.status(400).send({ success: false, message: "Room password is required" });
        }

        const roomRef = roomsCollectionRef.doc(roomId);
        const playerRef = playersCollectionRef.doc();
        const names = playersCollectionRef
          .where("playerName", "==", playerName)
          .where("roomId", "==", roomId)
          .limit(1);
        const result = await firestore.runTransaction(async (transaction) => {
          const [roomSnapshot, matchingNames] = await Promise.all([
            transaction.get(roomRef),
            transaction.get(names),
          ]);
          const room = roomSnapshot.data();
          if (!room) return { status: 404, message: "Room not found" };
          if (requirePassword && room.password !== password) {
            return { status: 403, message: "Wrong password" };
          }
          if (room.isJoinable === false) {
            return { status: 409, message: "You can no longer join this room" };
          }
          if (!matchingNames.empty) return { status: 409, message: "Name taken" };

          transaction.create(playerRef, newPlayerData(playerName, roomId));
          transaction.update(roomRef, { players: FieldValue.arrayUnion(playerRef.id) });
          return {
            roomName: room.roomName ?? "",
            gameType: normalizeGameType(room.gameType),
          };
        });

        if (result.status) {
          return res.status(result.status).send({ success: false, message: result.message });
        }
        return res.status(200).send({
          success: true,
          playerId: playerRef.id,
          ...(requirePassword && { roomId, roomName: result.roomName, gameType: result.gameType }),
        });
      } catch (error) {
        console.error("Error in player creation process:", error);
        return res.status(500).send({
          success: false,
          message: "Failed to create player due to an error.",
        });
      }
    });
  });
}

export const savePlayerToDb = savePlayer(false);
export const joinRoom = savePlayer(true);

// ----------------- ROOM FUNCTIONS -------------------

const isRoomNameAvailable = async (roomName: string): Promise<boolean> => {
  const q = roomsCollectionRef.where(
    "roomNameLower",
    "==",
    roomName.toLowerCase(),
  );
  const docSnapshot = await q.limit(1).get();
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
      const { roomName, password, gameType, playerName } = req.body;

      if (typeof roomName !== "string" || !roomName || typeof password !== "string" || !password) {
        return res
          .status(400)
          .send({
            success: false,
            message: "roomName and password are required",
          });
      }
      if (playerName !== undefined && (typeof playerName !== "string" || !playerName)) {
        return res.status(400).send({ success: false, message: "A player name is required" });
      }

      const available = await isRoomNameAvailable(roomName);
      if (!available) {
        return res
          .status(400)
          .send({ success: false, message: "Room name taken" });
      }

      const resolvedGameType = normalizeGameType(gameType);

      const roomNameLower = roomName.toLowerCase();
      // The lookup also covers older rooms with auto-generated IDs. A create
      // precondition on the same ID protects against simultaneous submissions.
      const roomId = createHash("sha256").update(roomNameLower).digest("hex");
      const hostRef = playerName === undefined ? null : playersCollectionRef.doc();
      const batch = firestore.batch();
      batch.create(roomsCollectionRef.doc(roomId), {
        roomName,
        roomNameLower,
        password,
        gameType: resolvedGameType,
        funnies: null,
        players: hostRef ? [hostRef.id] : [],
        ...(hostRef && { hostPlayerId: hostRef.id }),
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
      if (hostRef) batch.create(hostRef, newPlayerData(playerName, roomId));
      await batch.commit();

      return res.status(200).send({
        success: true,
        roomId,
        gameType: resolvedGameType,
        ...(hostRef && { playerId: hostRef.id }),
      });
    } catch (error) {
      if ((error as { code?: number }).code === GrpcStatus.ALREADY_EXISTS) {
        return res.status(400).send({ success: false, message: "Room name taken" });
      }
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
          
          const isAllVotesIn = players.length > 0 && players.every(player => Boolean(player.topicVote));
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

export const onTopicAssigned = functions.firestore
  .document("rooms/{roomId}")
  .onUpdate(async (change, context) => {
    const topic = change.after.data().topic;
    if (!topic || change.before.data().topic === topic) return;

    const roomId = context.params.roomId;
    const roomRef = roomsCollectionRef.doc(roomId);
    await firestore.runTransaction(async (transaction) => {
      const room = await transaction.get(roomRef);
      const roomData = room.data();
      if (!roomData || roomData.topic !== topic || roomData.segmentIds?.length) return;

      const snapshot = await transaction.get(playersCollectionRef.where("roomId", "==", roomId));
      const players = assignRoles(topic, snapshot.docs.map((doc) => ({
        ...doc.data(), id: doc.id,
      }) as Player));
      if (!players.length) throw new Error(`No players in room ${roomId}`);

      const segmentIds = generateListOfSegmentIds(topic, players.map((player) => player.role));
      const script = aggregateScriptData(segmentIds);
      const prompts = assignPrompts(script.lines, script.prompts, players);
      for (const player of players) {
        transaction.update(playersCollectionRef.doc(player.id), {
          role: player.role,
          lastName: getRandomLastName(player.role),
          prompts: prompts.get(player.id),
        });
      }

      const mother = players.find((player) => player.role === "mother");
      const motherOf = mother && getRandomElement(players.filter((player) => player.id !== mother.id));
      const headlineWriterId = roomData.headlineWriterId && roomData.gamesPlayed < 1
        ? roomData.headlineWriterId
        : getRandomElement(players).id;
      transaction.update(roomRef, {
        segmentIds,
        headlineWriterId,
        rolesAssigned: true,
        ...(motherOf && { motherOf: motherOf.playerName }),
      });
    });
  });

function assignRoles(topic: string, players: Player[]) {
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

  for (let i = roles.length - 1; i > 0; i--) {
    const randomIndex = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[randomIndex]] = [roles[randomIndex], roles[i]];
  }

  const anchors = ["host", "cohost"];
  const guests = roles.length ? roles : ["guestexpert"];
  return players.map((player, index) => ({
    ...player,
    role: anchors[index] ?? guests[(index - anchors.length) % guests.length],
  }));
}

const getRandomLastName = (role: string) => {
  const roleEntry = roleToLastNameList.find((entry) => entry.role === role);
  if (roleEntry) {
    const lastNames = roleEntry.lastNames;
    return lastNames[Math.floor(Math.random() * lastNames.length)];
  }
  console.warn(`🔍 [getRandomLastName] No last names found for role: ${role}, using fallback`);
  return "Unknown"; // Fallback last name instead of empty string
};

// ----------- SCRIPT FUNCTIONS -----------------

const segmentTags = {
  introduction: "introduction",
  segment: "segment",
  closing: "closing",
};

const getRandomElement = <T>(array: T[]): T => {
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
  for (const segmentId of segmentIds) {
    const eligibleSegments = segments.filter(
      (s) => s.id.toLowerCase() === segmentId.toLowerCase(),
    );
    if (eligibleSegments.length !== 1) {
      throw new Error(`CAN'T BUILD THE SCRIPT, ${segmentId} does not exist`);
    }
    script.lines.push(...eligibleSegments[0].lines);
    script.prompts.push(...eligibleSegments[0].prompts);
  }
  return script;
}
