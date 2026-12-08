import { collection, doc, getDocFromServer, runTransaction, setDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import { DRAWN_COMICS, GAME_TYPES } from "../constants/gameTypes";

export const DRAWING_DURATION_MS = 180_000;
export const DRAWING_SAVE_WINDOW_MS = 5_000;
const DRAWINGS_COLLECTION = "funniesDrawings";

export function drawingDeadline(room) {
  const startedAt = room?.comicDrawing?.startedAt;
  return startedAt ? startedAt.toMillis() + DRAWING_DURATION_MS : null;
}

export function isDrawingComic(imageId) {
  return typeof imageId === "string" && /^drawing_[\w-]+$/.test(imageId);
}

function drawingId(roomId, playerId) {
  return `drawing_${roomId}_${playerId}`;
}

export function drawingPlayerId(imageId) {
  return /^drawing_[\w-]+_([a-z\d]+)$/i.exec(imageId)?.[1];
}

export function drawingIdentity(imageId, drawing) {
  return {
    // Each room gives a player a new ID and at most one original drawing.
    // Older saved versions kept that player ID in their document IDs.
    comicId: drawing?.comicId || drawingPlayerId(imageId) || imageId,
    isEdited: drawing?.isEdited ?? imageId.startsWith("drawing_saved-"),
  };
}

export function drawingRef(imageId) {
  return doc(db, DRAWINGS_COLLECTION, imageId);
}

export function playerDrawingRef(roomId, playerId) {
  return drawingRef(drawingId(roomId, playerId));
}

export function drawingImage(data) {
  const image = data?.image;
  return typeof image === "string" && /^data:image\/(?:jpeg|png);base64,/.test(image)
    ? image
    : null;
}

export async function loadDrawingImage(imageId) {
  const snapshot = await getDocFromServer(drawingRef(imageId));
  return drawingImage(snapshot.data());
}

export async function saveDrawingVersion(sourceImageId, image) {
  const { id } = doc(collection(db, DRAWINGS_COLLECTION));
  const artistId = drawingPlayerId(sourceImageId);
  const imageId = `drawing_saved-${id}${artistId ? `_${artistId}` : ""}`;
  const source = (await getDocFromServer(drawingRef(sourceImageId))).data();
  const { comicId, isEdited } = drawingIdentity(sourceImageId, source);
  const version = { image, comicId, isEdited: isEdited || image !== drawingImage(source) };
  await setDoc(drawingRef(imageId), version);
  return imageId;
}

export function saveDrawingProgress(roomId, playerId, { image, submit }) {
  const roomRef = doc(db, "rooms", roomId);
  return runTransaction(db, async (transaction) => {
    const room = (await transaction.get(roomRef)).data();
    if (room?.gameType !== GAME_TYPES.FUNNIES || room.comicSource !== DRAWN_COMICS
        || room.isJoinable !== false || !room.players?.includes(playerId)
        || Array.isArray(room.funnies?.images)) return;

    const deadline = drawingDeadline(room);
    if (!deadline) return;

    const now = Date.now();
    const canSave = now < deadline + DRAWING_SAVE_WINDOW_MS;
    const saved = new Set(room.comicDrawing.savedPlayers);
    const finished = new Set(room.comicDrawing.finishedPlayers);
    const changes = {};
    if (canSave && !finished.has(playerId)) {
      if (image !== undefined && (submit || now < deadline)) {
        const ref = playerDrawingRef(roomId, playerId);
        if (image) {
          transaction.set(ref, { image });
          saved.add(playerId);
        } else if (saved.delete(playerId)) {
          transaction.delete(ref);
        }
        if (saved.size !== room.comicDrawing.savedPlayers.length) {
          changes["comicDrawing.savedPlayers"] = [...saved];
        }
      }
      if (submit) {
        finished.add(playerId);
        changes["comicDrawing.finishedPlayers"] = [...finished];
      }
    }

    // After the save window, any connected player can close the round using saved drafts.
    if (!canSave || room.players.every((id) => finished.has(id))) {
      changes.funnies = {
        images: [...new Set(room.players)].filter((id) => saved.has(id)).map((id) => drawingId(roomId, id)),
      };
    }
    if (Object.keys(changes).length) transaction.update(roomRef, changes);
  });
}
