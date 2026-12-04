import { collection, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../config/firebase";
import { decodeResponsesMap, sanitizeImageSet, tallyVotesByCaption } from "./funnies-utils";

export const FUNNIES_RESULTS_COLLECTION = "funniesResults";

export function funniesWinnersPath(resultId) {
  return resultId ? `/funnies-winners/${resultId}` : "/funnies-winners";
}

export function archiveFunniesResults(transaction, funnies, playersMap) {
  const responses = Object.entries(decodeResponsesMap(funnies.responses));
  const tallies = tallyVotesByCaption(funnies.votes);
  const panels = sanitizeImageSet(funnies.images).map((imageId) => {
    const captions = responses
      .map(([playerId, entries]) => ({
        caption: entries[imageId],
        playerName: playersMap[playerId] || "Anonymous Player",
        votes: tallies[imageId]?.[playerId] || 0,
      }))
      .filter(({ caption }) => typeof caption === "string" && caption.trim())
      .sort((first, second) => second.votes - first.votes || first.playerName.localeCompare(second.playerName));

    return { imageId, captions };
  });

  const resultRef = doc(collection(db, FUNNIES_RESULTS_COLLECTION));
  transaction.set(resultRef, { panels, createdAt: serverTimestamp() });
  return resultRef.id;
}

export function hasFinishedFunnies(funnies) {
  const imageCount = sanitizeImageSet(funnies?.images).length;
  const imageIndex = funnies?.presentation?.imageIndex;
  return imageCount > 0 && Number.isInteger(imageIndex) && imageIndex >= imageCount;
}
