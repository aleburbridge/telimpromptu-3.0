import { collection, deleteDoc, doc, limit, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { validAction } from "./shared-drawing";

const UPDATE_INTERVAL_MS = 100;
const HEARTBEAT_MS = 5_000;
const EXPIRY_MS = 15_000;
const LIVE_TOOLS = ["pen", "highlighter", "eraser"];

export function liveDrawingCollection(db, roomId) {
  return collection(db, "rooms", roomId, "waitingCanvasStrokes");
}

export const liveDrawingQuery = strokes => query(strokes, orderBy("updatedAt", "desc"), limit(32));

export function readLiveStrokes(snapshot, artistId) {
  return snapshot.docs.flatMap(strokeDoc => {
    const { updatedAt, ...stroke } = strokeDoc.data();
    if (stroke.artistId === artistId || !LIVE_TOOLS.includes(stroke.tool) ||
        !validAction(stroke) || typeof updatedAt?.toMillis !== "function") return [];
    return [{ ...stroke, expiresAt: updatedAt.toMillis() + EXPIRY_MS }];
  });
}

export function publishLiveStroke(strokes, initialStroke) {
  const ref = doc(strokes, initialStroke.id);
  let stroke = initialStroke;
  let dirty = true;
  let lastSent = -Infinity;
  let timer;
  let writing;
  let stopped = false;

  function schedule() {
    clearTimeout(timer);
    if (stopped || writing) return;
    const delay = lastSent + (dirty ? UPDATE_INTERVAL_MS : HEARTBEAT_MS) - performance.now();
    if (delay > 0) {
      timer = setTimeout(schedule, delay);
      return;
    }

    lastSent = performance.now();
    dirty = false;
    // Snapshot the points so pointer events can keep adding to the local stroke.
    writing = setDoc(ref, { ...stroke, points: [...stroke.points], updatedAt: serverTimestamp() }).catch(error => {
      stopped = true;
      console.error("Could not share the live stroke", error);
    }).finally(() => {
      writing = null;
      schedule();
    });
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
  }

  schedule();
  return {
    id: initialStroke.id,
    update(nextStroke) {
      stroke = nextStroke;
      dirty = true;
      schedule();
    },
    stop,
    async remove() {
      stop();
      // A queued preview write must land before deletion so it cannot recreate the stroke.
      await writing;
      await deleteDoc(ref);
    },
  };
}
