import React, { useState, useEffect, useId } from "react";
import { playerCollectionRef, roomsCollectionRef } from "../config/firebase";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { useLocation, useNavigate } from "react-router-dom";
import SharedDrawingCanvas from "../components/SharedDrawingCanvas";
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from "../utils/player-utils";
import { sampleComicPool } from "../utils/funnies-comic-pool";
import { canStartRoom, MIN_PLAYERS, NoProvidedComicsError, setComicSource, startRoom } from "../utils/room-utils";
import { DRAWN_COMICS, GAME_TYPES, getGameOptionById, normalizeGameType } from "../constants/gameTypes";

const COMIC_SOURCES = {
  provided: "Use provided comics",
  [DRAWN_COMICS]: "Player-drawn comics",
};

export default function WaitingRoomPage({ preview }) {
  const navigate = useNavigate();
  const headingId = useId();
  const { state } = useLocation();
  const playerId = preview?.playerId ?? localStorage.getItem("playerId");
  const initialRoom = state?.playerId === playerId ? state : null;
  const [roomId, setRoomId] = useState(initialRoom?.roomId ?? "");
  const [room, setRoom] = useState(preview?.room ?? null);
  const [players, setPlayers] = useState(preview?.players ?? []);
  const [savingReady, setSavingReady] = useState(false);
  const [savingSource, setSavingSource] = useState(false);
  const [starting, setStarting] = useState(false);
  const [showCanvas, setShowCanvas] = useState(false);
  const [error, setError] = useState("");
  const gameType = normalizeGameType(room ? room.gameType : localStorage.getItem("gameType"));
  const comicSource = room?.comicSource === DRAWN_COMICS ? DRAWN_COMICS : "provided";
  const roomName = room?.roomName || initialRoom?.roomName;
  const playersNeeded = MIN_PLAYERS - players.length;
  const playersNotReady = players.filter(player => player.isReady !== true).length;
  let startLabel = "Start Game";
  if (starting) {
    startLabel = "Starting…";
  } else if (players.length > 0 && playersNeeded > 0) {
    startLabel = `Need ${playersNeeded} more ${playersNeeded === 1 ? "player" : "players"}`;
  } else if (playersNotReady > 0) {
    startLabel = `Waiting for ${playersNotReady} ${playersNotReady === 1 ? "player" : "players"} to get ready`;
  }

  useEffect(() => {
    if (preview || roomId) return;
    let active = true;
    async function findRoom() {
      const id = playerId && await getRoomIdFromPlayerId(playerId);
      if (!active) return;
      if (id) setRoomId(id);
      else setError("Could not find your room");
    }
    findRoom();
    return () => { active = false; };
  }, [preview, roomId, playerId]);

  useEffect(() => {
    if (preview || !roomId) return;
    function handleError(error) {
      console.error("Could not listen to the waiting room:", error);
      setError("Could not stay connected to the room. Refresh to try again");
    }
    const stopRoom = onSnapshot(
      doc(roomsCollectionRef, roomId),
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.hasPendingWrites) return;
        if (snapshot.exists()) setRoom(snapshot.data());
        else if (!snapshot.metadata.fromCache) setError("This room is no longer available");
      },
      handleError,
    );
    const stopPlayers = subscribeToRoomPlayers(roomId, setPlayers, handleError);
    return () => {
      stopRoom();
      stopPlayers();
    };
  }, [preview, roomId]);

  useEffect(() => {
    if (preview || !room) return;
    localStorage.setItem("gameType", gameType);
    if (room.isJoinable === false) {
      const comicsPath = room.comicSource === DRAWN_COMICS && !room.funnies?.images?.length
        ? "/funnies-draw"
        : "/funnies-caption";
      navigate(gameType === GAME_TYPES.FUNNIES ? comicsPath : "/topic-vote", { replace: true });
    }
  }, [preview, room, gameType, navigate]);

  async function handleReady(event) {
    const isReady = event.target.checked;
    if (preview) {
      setPlayers(current => current.map(player => player.id === playerId ? { ...player, isReady } : player));
      return;
    }
    setSavingReady(true);
    setError("");
    try {
      const changes = { isReady };
      if (gameType === GAME_TYPES.FUNNIES) {
        changes.comicPoolPicks = isReady ? sampleComicPool() : [];
      }
      await updateDoc(doc(playerCollectionRef, playerId), changes);
    } catch (error) {
      console.error("Could not update readiness:", error);
      setError("Could not update your readiness. Try again");
    } finally {
      setSavingReady(false);
    }
  }

  async function handleStart() {
    if (preview) {
      preview.onStart(comicSource);
      return;
    }
    setStarting(true);
    setError("");
    try {
      if (!await startRoom(roomId, playerId, players)) {
        setError("Wait until everyone is ready, then try again");
      }
    } catch (error) {
      if (error instanceof NoProvidedComicsError) {
        setError("No provided comics are available. The host can switch to player-drawn comics.");
      } else {
        console.error("Could not start the game:", error);
        setError("Could not start the game. Try again");
      }
    } finally {
      setStarting(false);
    }
  }

  async function handleComicSource(event) {
    if (preview) {
      setRoom(current => ({ ...current, comicSource: event.target.value }));
      return;
    }
    if (savingSource) return;
    setSavingSource(true);
    setError("");
    try {
      await setComicSource(roomId, playerId, event.target.value);
    } catch (error) {
      console.error("Could not set the comic source:", error);
      setError("Could not change the comic source. Try again");
    } finally {
      setSavingSource(false);
    }
  }

  return (
    <div className="page-frame page-frame--small space-y-6">
      <section className="panel space-y-6" aria-labelledby={headingId}>
        <header className="space-y-2">
          <p className="section-label">{getGameOptionById(gameType).title}</p>
          <h1 id={headingId} className="page-title">
            {roomName ? `${roomName} Waiting Room` : "Waiting Room"}
          </h1>
        </header>
        <ul className="player-list">
          {players.map(player => {
            const name = player.playerName || "Unnamed Player";
            const isCurrentPlayer = player.id === playerId;
            return (
              <li key={player.id} className="flex flex-wrap items-center justify-between gap-x-3 py-3">
                <span className="min-w-0 break-words font-medium">{name}{isCurrentPlayer && " (you)"}</span>
                {isCurrentPlayer ? (
                  <label className="ml-auto flex items-center gap-x-2">
                    <span className="text-sm text-muted">Ready</span>
                    <input
                      type="checkbox"
                      className="readiness-check"
                      aria-label="I'm ready"
                      checked={player.isReady === true}
                      disabled={savingReady || starting || room?.isJoinable === false}
                      onChange={handleReady}
                    />
                  </label>
                ) : (
                  <span className={`ml-auto text-sm ${player.isReady ? "text-accent" : "text-muted"}`}>
                    {player.isReady ? "Ready" : "Waiting"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <div className="lobby-actions grid gap-4">
        {room && gameType === GAME_TYPES.FUNNIES && (
          room.hostPlayerId === playerId ? (
            <div className="comic-source-selector" role="radiogroup" aria-label="Comic source">
              {Object.entries(COMIC_SOURCES).map(([value, label]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={headingId + "-comic-source"}
                    className="sr-only"
                    value={value}
                    checked={comicSource === value}
                    onChange={handleComicSource}
                    aria-disabled={savingSource || undefined}
                    disabled={starting || room.isJoinable === false}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              {comicSource === DRAWN_COMICS ? COMIC_SOURCES[DRAWN_COMICS] : "Provided comics"}
            </p>
          )
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="grid justify-items-end" aria-live="polite">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!room || room.isJoinable === false || savingReady || savingSource || starting || !canStartRoom(players, playerId)}
            onClick={handleStart}
          >
            {startLabel}
          </button>
        </div>
      </div>
      {room && room.isJoinable !== false && (
        <div className="space-y-3">
          <button type="button" className="btn btn-secondary" aria-expanded={showCanvas}
            aria-controls={headingId + "-canvas"} onClick={() => setShowCanvas(open => !open)}>
            {showCanvas ? "Hide canvas" : "Show canvas"}
          </button>
          <div id={headingId + "-canvas"} hidden={!showCanvas}>
            {showCanvas && <SharedDrawingCanvas roomId={roomId} preview={preview} />}
          </div>
        </div>
      )}
    </div>
  );
}
