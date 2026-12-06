import { doc, runTransaction } from "firebase/firestore";
import { canvasHasInk, createDrawingContext, encodeDrawing, loadDrawingImage, paintDrawingActions } from "./drawing-canvas";

const HISTORY_LIMIT = 36;
const CHECKPOINT_INTERVAL = 12;
const CHECKPOINT_IMAGE_LIMIT = 700_000;
const DRAWING_TOOLS = ["pen", "highlighter", "eraser", "fill"];

export const emptySharedBoard = { revision: 0, image: "", actions: [] };
export const sharedBoardRef = (db, roomId) => doc(db, "rooms", roomId, "waitingCanvas", "board");

export function validAction(action) {
  if (typeof action?.id !== "string" || typeof action.artistId !== "string") return false;
  if (action.tool === "clear") return true;
  const { tool, points, color, width } = action;
  return DRAWING_TOOLS.includes(tool) && /^#[0-9a-f]{6}$/i.test(color) &&
    Array.isArray(points) && points.length >= 2 && points.length <= 640 && points.length % 2 === 0 &&
    points.every(Number.isSafeInteger) && (tool === "fill" ? points.length === 2 : [3, 8, 12, 20, 30, 60].includes(width));
}

export function readSharedBoard(data) {
  if (!data || !Number.isSafeInteger(data.revision) || !Array.isArray(data.actions)) return emptySharedBoard;
  return {
    revision: data.revision,
    image: typeof data.image === "string" && data.image.startsWith("data:image/png;base64,") ? data.image : "",
    actions: data.actions.filter(validAction),
  };
}

export function applyDrawingChange(board, change) {
  if (change.undoId) {
    const actions = board.actions.filter(action => action.id !== change.undoId || action.artistId !== change.artistId);
    return actions.length === board.actions.length ? board : { ...board, actions };
  }
  if (board.actions.some(action => action.id === change.id)) return board;
  return { ...board, actions: [...board.actions, change] };
}

export function latestUndoableAction(actions, artistId) {
  for (let index = actions.length - 1; index >= 0; index--) {
    const action = actions[index];
    if (action.artistId === artistId) return action.id;
    if (action.tool === "clear") break;
  }
  return null;
}

export async function saveDrawingChange(db, ref, change) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(ref);
    const board = readSharedBoard(snapshot.data());
    const updated = applyDrawingChange(board, change);
    if (updated === board) return board;

    const next = { ...updated, revision: board.revision + 1 };
    if (next.actions.length > HISTORY_LIMIT) {
      // Keep older marks on the board while bounding the undo history and document size.
      const olderActions = next.actions.slice(0, CHECKPOINT_INTERVAL);
      const context = createDrawingContext();
      if (next.image && !olderActions.some(action => action.tool === "clear")) {
        const image = await loadDrawingImage(next.image).catch(() => null);
        if (image) context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
      }
      paintDrawingActions(context, olderActions);
      next.image = canvasHasInk(context) ? encodeDrawing(context.canvas, CHECKPOINT_IMAGE_LIMIT) : "";
      next.actions = next.actions.slice(CHECKPOINT_INTERVAL);
    }
    transaction.set(ref, next);
    return next;
  });
}
