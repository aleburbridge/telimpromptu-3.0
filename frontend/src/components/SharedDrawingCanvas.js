import { onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "../config/firebase";
import { liveDrawingCollection, liveDrawingQuery, publishLiveStroke, readLiveStrokes } from "../utils/live-drawing";
import { applyDrawingChange, latestUndoableAction, readSharedBoard, saveDrawingChange, sharedBoardRef } from "../utils/shared-drawing";
import DrawingCanvas from "./DrawingCanvas";

const label = "Shared drawing canvas";
const artistKey = "waitingCanvas:artist";

function drawingId() {
  return window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export default function SharedDrawingCanvas({ roomId, preview, readOnly }) {
  if (!preview && (!db || !roomId)) return null;
  return (
    <div className="shared-drawing space-y-2">
      <p className="section-label">Shared canvas</p>
      {preview ? <DrawingCanvas label={label} readOnly={readOnly} /> : (
        <LiveDrawingCanvas key={roomId} roomId={roomId} readOnly={readOnly} />
      )}
    </div>
  );
}

function removePreview(preview) {
  preview?.remove().catch(error => console.error("Could not remove the live stroke", error));
}

function LiveDrawingCanvas({ roomId, readOnly }) {
  const ref = useMemo(() => sharedBoardRef(db, roomId), [roomId]);
  const strokes = useMemo(() => readOnly ? null : liveDrawingCollection(db, roomId), [readOnly, roomId]);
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
  const [liveStrokes, setLiveStrokes] = useState([]);
  const [connectionError, setConnectionError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const queue = useRef(Promise.resolve());
  const activePreview = useRef(null);
  const visibleBoard = useMemo(() => board && pending.reduce(applyDrawingChange, board), [board, pending]);
  const undoId = visibleBoard && latestUndoableAction(visibleBoard.actions, artistId);

  const visiblePreviews = useMemo(() => {
    const committedIds = new Set(visibleBoard?.actions.map(action => action.id));
    return liveStrokes.filter(stroke => !committedIds.has(stroke.id))
      .sort((first, second) => first.id.localeCompare(second.id));
  }, [liveStrokes, visibleBoard]);

  function receiveBoard(next) {
    setBoard(current => !current || next.revision > current.revision ? next : current);
  }

  useEffect(() => onSnapshot(ref, snapshot => {
    receiveBoard(readSharedBoard(snapshot.data()));
  }, error => {
    console.error("Could not load the shared canvas", error);
    setConnectionError(true);
  }), [ref]);

  useEffect(() => {
    if (!strokes) return;
    const stop = onSnapshot(liveDrawingQuery(strokes), snapshot => {
      setLiveStrokes(readLiveStrokes(snapshot, artistId).filter(stroke => stroke.expiresAt > Date.now()));
    }, error => console.error("Could not listen for live strokes", error));
    return () => {
      stop();
      removePreview(activePreview.current);
      activePreview.current = null;
    };
  }, [artistId, strokes]);

  useEffect(() => {
    if (!liveStrokes.length) return;
    const expiry = Math.min(...liveStrokes.map(stroke => stroke.expiresAt));
    const timer = setTimeout(() => {
      setLiveStrokes(current => current.filter(stroke => stroke.expiresAt > Date.now()));
    }, Math.max(0, expiry - Date.now()));
    return () => clearTimeout(timer);
  }, [liveStrokes]);

  function showStroke(change) {
    const existing = activePreview.current;
    if (existing) {
      existing.update({ ...change, id: existing.id, artistId });
    } else {
      activePreview.current = publishLiveStroke(strokes, { ...change, id: drawingId(), artistId });
    }
  }

  function submit(change) {
    const preview = change.width ? activePreview.current : null;
    if (preview) {
      preview.stop();
      activePreview.current = null;
    }
    const id = preview?.id ?? drawingId();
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
        removePreview(preview);
        setPending(actions => actions.filter(action => action.id !== id));
      }
    });
  }

  return (
    <>
      <DrawingCanvas
        label={label}
        sharedBoard={visibleBoard}
        liveStrokes={visiblePreviews}
        readOnly={readOnly}
        onStrokePreview={readOnly ? undefined : showStroke}
        onDraw={readOnly ? undefined : submit}
        onUndo={() => submit({ undoId })}
        canUndoShared={Boolean(undoId)}
        disabled={connectionError}
      />
      {connectionError && <p role="status" className="text-sm text-danger">Could not connect to the shared canvas</p>}
      {saveError && <p role="status" className="text-sm text-danger">Could not share your last canvas change. Try again</p>}
    </>
  );
}
