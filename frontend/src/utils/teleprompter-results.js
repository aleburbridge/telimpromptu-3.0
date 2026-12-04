import { collection, doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "../config/firebase";
import { getRoomScriptSegments, hasPromptAnswer, renderTeleprompterDialogue } from "./scripts-utils";

export const TELEPROMPTER_RESULTS_COLLECTION = "teleprompterResults";

export function teleprompterReplayPath(resultId) {
  return `/teleprompter/replay/${resultId}`;
}

export function hasFinishedTeleprompterScript(room, segments, players) {
  if (!segments?.length || !segments.some(({ lines }) => lines.length)) return false;
  return segments.every(segment => (segment.prompts ?? []).every(prompt =>
    (prompt.subPrompts ?? [prompt]).every(({ id, type }) =>
      hasPromptAnswer(room.responses, id)
      && (type !== "player" || players.some(player => player.id === room.responses[id])),
    ),
  ));
}

export function archiveTeleprompter(roomRef, catalog, players) {
  return runTransaction(db, async transaction => {
    const room = (await transaction.get(roomRef)).data();
    if (!room) throw new Error("This room is no longer available.");
    if (room.teleprompterResultId) return room.teleprompterResultId;

    const segments = getRoomScriptSegments(room, catalog);
    if (!hasFinishedTeleprompterScript(room, segments, players)) return null;

    const resultRef = doc(collection(db, TELEPROMPTER_RESULTS_COLLECTION));
    transaction.set(resultRef, {
      title: room.headline || room.roomName || "Teleprompter",
      lines: renderTeleprompterDialogue(segments, room, players),
      createdAt: serverTimestamp(),
    });
    transaction.update(roomRef, { teleprompterResultId: resultRef.id });
    return resultRef.id;
  });
}
