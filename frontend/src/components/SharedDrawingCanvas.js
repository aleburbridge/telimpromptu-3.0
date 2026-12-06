import { onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "../config/firebase";
import { applyDrawingChange, latestUndoableAction, readSharedBoard, saveDrawingChange, sharedBoardRef } from "../utils/shared-drawing";
import DrawingCanvas from "./DrawingCanvas";

const label = "Shared drawing canvas";
const artistKey = "waitingCanvas:artist";

function drawingId() {
  return window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export default function SharedDrawingCanvas({ roomId, preview }) {
  if (!preview && (!db || !roomId)) return null;
  return (
    <div className="shared-drawing space-y-2">
      <p className="section-label">Shared canvas</p>
      {preview ? <DrawingCanvas label={label} /> : <LiveDrawingCanvas key={roomId} roomId={roomId} />}
    </div>
  );
}

function LiveDrawingCanvas({ roomId }) {
  const ref = useMemo(() => sharedBoardRef(db, roomId), [roomId]);
  const [artistId] = useState(() => {
    const id = drawingId();
    try {
      const storedId = sessionStorage.getItem(artistKey);
      if (storedId) return storedId;
      sessionStorage.setItem(artistKey, id);
    } catch {
      // Undo can use this ID for the current visit if storage is unavailable.
    }
    return id;
  });
  const [board, setBoard] = useState(null);
  const [pending, setPending] = useState([]);
  const [connectionError, setConnectionError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const queue = useRef(Promise.resolve());
  const visibleBoard = useMemo(() => board && pending.reduce(applyDrawingChange, board), [board, pending]);
  const undoId = visibleBoard && latestUndoableAction(visibleBoard.actions, artistId);

  function receiveBoard(next) {
    setBoard(current => !current || next.revision > current.revision ? next : current);
  }

  useEffect(() => onSnapshot(ref, snapshot => {
    receiveBoard(readSharedBoard(snapshot.data()));
  }, error => {
    console.error("Could not load the shared canvas", error);
    setConnectionError(true);
  }), [ref]);

  function submit(change) {
    const id = drawingId();
    const action = { ...change, id, artistId };
    setSaveError(false);
    setPending(actions => [...actions, action]);
    queue.current = queue.current.then(async () => {
      try {
        receiveBoard(await saveDrawingChange(db, ref, action));
      } catch (error) {
        console.error("Could not update the shared canvas", error);
        setSaveError(true);
      } finally {
        setPending(actions => actions.filter(action => action.id !== id));
      }
    });
  }

  return (
    <>
      <DrawingCanvas
        label={label}
        sharedBoard={visibleBoard}
        onDraw={submit}
        onUndo={() => submit({ undoId })}
        canUndoShared={Boolean(undoId)}
        disabled={connectionError}
      />
      {connectionError && <p role="status" className="text-sm text-danger">Could not connect to the shared canvas</p>}
      {saveError && <p role="status" className="text-sm text-danger">Could not share your last canvas change. Try again</p>}
    </>
  );
}
