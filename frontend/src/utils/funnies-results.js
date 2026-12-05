import { collection, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../config/firebase";
import { FUNNIES_TITLE, GAME_TYPES } from "../constants/gameTypes";
import { drawingPlayerId } from "./funnies-drawings";
import { decodeResponsesMap, getRoundImages, tallyVotesByCaption } from "./funnies-utils";
import { rememberSession } from "./past-sessions";

export const FUNNIES_RESULTS_COLLECTION = "funniesResults";

export function funniesWinnersPath(resultId) {
  return resultId ? `/funnies-winners/${resultId}` : "/funnies-winners";
}

export function rememberFunniesSession(resultId, roomName, playerName) {
  if (!resultId || !playerName) return;
  rememberSession({
    gameType: GAME_TYPES.FUNNIES,
    path: funniesWinnersPath(resultId),
    title: roomName || FUNNIES_TITLE,
    playerName,
  });
}

export function buildFunniesPanels(room, playersMap) {
  const { funnies } = room;
  const responses = Object.entries(decodeResponsesMap(funnies.responses));
  const tallies = tallyVotesByCaption(funnies.votes);
  return getRoundImages(room).map((imageId) => {
    const captions = responses
      .map(([playerId, entries]) => ({
        caption: entries[imageId],
        playerName: playersMap[playerId] || "Anonymous Player",
        votes: tallies[imageId]?.[playerId] || 0,
      }))
      .filter(({ caption }) => typeof caption === "string" && caption.trim())
      .sort((first, second) => second.votes - first.votes || first.playerName.localeCompare(second.playerName));

    const artistName = playersMap[drawingPlayerId(imageId)];
    return typeof artistName === "string" ? { imageId, captions, artistName } : { imageId, captions };
  });
}

export async function archiveFunniesResults(transaction, room, playersMap) {
  const panels = buildFunniesPanels(room, playersMap);
  const results = collection(db, FUNNIES_RESULTS_COLLECTION);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const resultRef = doc(results, doc(results).id.slice(0, 6));
    const existing = await transaction.get(resultRef);
    if (!existing.exists()) {
      transaction.set(resultRef, { panels, createdAt: serverTimestamp() });
      return resultRef.id;
    }
  }

  throw new Error("Could not allocate a Funnies result ID.");
}

export function hasFinishedFunnies(room) {
  const imageCount = getRoundImages(room).length;
  const imageIndex = room.funnies?.presentation?.imageIndex;
  return imageCount > 0 && Number.isInteger(imageIndex) && imageIndex >= imageCount;
}
