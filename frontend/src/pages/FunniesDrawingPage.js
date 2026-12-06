import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import DrawingCanvas from "../components/DrawingCanvas";
import PlayersAndRoles from "../components/PlayersAndRoles";
import SharedDrawingCanvas from "../components/SharedDrawingCanvas";
import { db, IS_FIREBASE_CONFIGURED } from "../config/firebase";
import { DRAWN_COMICS, GAME_TYPES } from "../constants/gameTypes";
import {
  DRAWING_SAVE_WINDOW_MS,
  drawingDeadline,
  drawingImage,
  playerDrawingRef,
  saveDrawingProgress,
} from "../utils/funnies-drawings";
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from "../utils/player-utils";

export default function FunniesDrawingPage({ preview }) {
  const navigate = useNavigate();
  const playerId = preview ? preview.playerId : localStorage.getItem("playerId");
  const [roomId, setRoomId] = useState(null);
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState(preview?.players ?? null);
  const [playersError, setPlayersError] = useState(false);
  const [initialImage, setInitialImage] = useState(preview ? null : undefined);
  const [hasInk, setHasInk] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const canvas = useRef(null);
  const dirty = useRef(false);
  const saving = useRef(false);

  const deadline = drawingDeadline(room);
  const images = room?.funnies?.images;
  const roundClosed = Array.isArray(images);
  const finishedPlayerIds = new Set(room?.comicDrawing?.finishedPlayers ?? preview?.finishedPlayerIds);
  const finished = finishedPlayerIds.has(playerId);
  const seconds = preview ? 72 : Math.max(0, Math.ceil((deadline - now) / 1000));
  const outOfTime = seconds === 0;

  useEffect(() => {
    if (preview) return;
    if (!IS_FIREBASE_CONFIGURED) {
      setLoadError("This environment is not configured to connect to Firebase");
      return;
    }
    let active = true;
    async function findRoom() {
      const id = playerId && await getRoomIdFromPlayerId(playerId);
      if (!active) return;
      if (id) setRoomId(id);
      else navigate("/", { replace: true });
    }
    findRoom();
    return () => { active = false; };
  }, [navigate, playerId, preview]);

  useEffect(() => {
    if (!roomId) return;
    const stopRoom = onSnapshot(doc(db, "rooms", roomId), (snapshot) => {
      const nextRoom = snapshot.data();
      if (!nextRoom?.players?.includes(playerId) || nextRoom.gameType !== GAME_TYPES.FUNNIES) {
        navigate("/", { replace: true });
      } else if (nextRoom.isJoinable !== false) {
        navigate("/waiting-room", { replace: true });
      } else if (nextRoom.comicSource !== DRAWN_COMICS || nextRoom.funnies?.images?.length) {
        navigate("/funnies-caption", { replace: true });
      } else {
        setRoom(nextRoom);
      }
    }, (error) => {
      console.error("Could not load the drawing round", error);
      setLoadError("Could not load the drawing round. Check your connection and refresh");
    });
    const stopPlayers = subscribeToRoomPlayers(roomId, (nextPlayers) => {
      setPlayers(nextPlayers);
      setPlayersError(false);
    }, (error) => {
      console.error("Could not load players in the drawing round", error);
      setPlayersError(true);
    });
    return () => {
      stopRoom();
      stopPlayers();
    };
  }, [navigate, playerId, roomId]);

  useEffect(() => {
    if (!deadline || roundClosed || finished) return;
    let active = true;
    getDoc(playerDrawingRef(roomId, playerId)).then((snapshot) => {
      if (!active) return;
      const image = drawingImage(snapshot.data());
      setHasInk(Boolean(image));
      setInitialImage(image);
    }).catch((error) => {
      if (!active) return;
      console.error("Could not restore drawing draft", error);
      setLoadError("Could not load your drawing. Check your connection and refresh");
    });
    return () => { active = false; };
  }, [deadline, finished, playerId, roomId, roundClosed]);

  useEffect(() => {
    if (!deadline || roundClosed) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline, roundClosed]);

  useEffect(() => {
    if (!deadline || roundClosed || saving.current) return;

    const close = now >= deadline + DRAWING_SAVE_WINDOW_MS;
    const submit = !finished && (submitting || outOfTime);
    if (!close && !submit && (finished || !dirty.current)) return;

    const image = close ? undefined : canvas.current?.getImage();
    saving.current = true;
    dirty.current = false;

    saveDrawingProgress(roomId, playerId, { image, submit }).then(() => {
      setSaveError("");
    }).catch((error) => {
      console.error("Could not save drawing progress", error);
      if (image !== undefined) dirty.current = true;
      setSubmitting(false);
      setSaveError("Could not save your drawing. Retrying when connected…");
    }).finally(() => {
      saving.current = false;
    });
  }, [deadline, finished, now, outOfTime, playerId, roomId, roundClosed, submitting]);

  const handleDrawingChange = useCallback((hasInk) => {
    dirty.current = true;
    setHasInk(hasInk);
  }, []);

  const playerIds = [...new Set(room?.players ?? preview?.players?.map(player => player.id))];
  const playersById = new Map(players?.map(player => [player.id, player]));
  const roomPlayers = players && playerIds.map(id => playersById.get(id) || { id });
  const unfinishedPlayerIds = playerIds.filter(id => !finishedPlayerIds.has(id));
  const pendingPlayerIds = new Set(outOfTime ? [] : unfinishedPlayerIds);
  const finishedCount = playerIds.length - unfinishedPlayerIds.length;
  return (
    <div className="page-frame space-y-4">
      {roundClosed ? (
        <p role="status">No drawings were saved this round</p>
      ) : loadError ? (
        <p role="alert" className="text-danger">{loadError}</p>
      ) : !deadline && !preview ? (
        <p role="status" className="text-muted">Loading drawing round…</p>
      ) : finished || outOfTime ? (
        <>
          <p role="status">{outOfTime ? "Time’s up. Getting the comics ready…" : "Drawing submitted. Waiting for the other players…"}</p>
          <p className="text-sm text-muted">{finishedCount} of {playerIds.length} players finished</p>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="page-title">Draw a comic</h1>
            <div className="font-semibold tabular-nums" role="timer" aria-label="Time left">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </div>
          </div>
          <p className="text-muted">Draw a scene for everyone to caption</p>
        </>
      )}
      {!roundClosed && !loadError && initialImage !== undefined && (
        <div className="space-y-4" hidden={finished || outOfTime}>
          <DrawingCanvas ref={canvas} initialImage={initialImage} disabled={finished || outOfTime || submitting} onChange={handleDrawingChange} />
          <button
            type="button"
            className="btn funnies-submit"
            disabled={!hasInk || submitting}
            onClick={preview?.onSubmit ?? (() => setSubmitting(true))}
          >
            {submitting ? "Submitting…" : "Submit"}
          </button>
        </div>
      )}
      {saveError && !roundClosed && <p role="alert" className="text-sm text-danger">{saveError}</p>}
      {(deadline || preview?.players) && !roundClosed && !loadError && (
        playersError && !roomPlayers ? (
          <p role="status" className="text-sm text-muted">Could not load players</p>
        ) : (
          <PlayersAndRoles
            label="Players"
            players={roomPlayers}
            pendingPlayerIds={pendingPlayerIds}
            pendingLabel="Still drawing"
          />
        )
      )}
      {(finished || outOfTime) && (deadline || preview) && !roundClosed && !loadError && (
        <SharedDrawingCanvas preview={preview} />
      )}
    </div>
  );
}
