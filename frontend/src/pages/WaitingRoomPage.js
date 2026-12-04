import React, { useState, useEffect } from "react";
import { playerCollectionRef, roomsCollectionRef } from "../config/firebase";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from "../utils/player-utils";
import { canStartRoom, MIN_PLAYERS, startRoom } from "../utils/room-utils";
import { GAME_TYPES, getGameOptionById, normalizeGameType } from "../constants/gameTypes";

export default function WaitingRoomPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const playerId = localStorage.getItem("playerId");
  const createdRoom = state?.playerId === playerId ? state : null;
  const [roomId, setRoomId] = useState(createdRoom?.roomId ?? "");
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [savingReady, setSavingReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const gameType = normalizeGameType(room ? room.gameType : localStorage.getItem("gameType"));
  const playersNeeded = MIN_PLAYERS - players.length;

  useEffect(() => {
    if (roomId) return;
    let active = true;
    async function findRoom() {
      const id = playerId && await getRoomIdFromPlayerId(playerId);
      if (!active) return;
      if (id) setRoomId(id);
      else setError("Could not find your room.");
    }
    findRoom();
    return () => { active = false; };
  }, [roomId, playerId]);

  useEffect(() => {
    if (!roomId) return;
    function handleError(error) {
      console.error("Could not listen to the waiting room:", error);
      setError("Could not stay connected to the room. Refresh to try again.");
    }
    const stopRoom = onSnapshot(
      doc(roomsCollectionRef, roomId),
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.hasPendingWrites) return;
        if (snapshot.exists()) setRoom(snapshot.data());
        else if (!snapshot.metadata.fromCache) setError("This room is no longer available.");
      },
      handleError,
    );
    const stopPlayers = subscribeToRoomPlayers(roomId, setPlayers, handleError);
    return () => {
      stopRoom();
      stopPlayers();
    };
  }, [roomId]);

  useEffect(() => {
    if (!room) return;
    localStorage.setItem("gameType", gameType);
    if (room.isJoinable === false) {
      navigate(gameType === GAME_TYPES.FUNNIES ? "/funnies-caption" : "/topic-vote", { replace: true });
    }
  }, [room, gameType, navigate]);

  async function handleReady(event) {
    const isReady = event.target.checked;
    setSavingReady(true);
    setError("");
    try {
      await updateDoc(doc(playerCollectionRef, playerId), { isReady });
    } catch (error) {
      console.error("Could not update readiness:", error);
      setError("Could not update your readiness. Try again.");
    } finally {
      setSavingReady(false);
    }
  }

  async function handleStart() {
    setStarting(true);
    setError("");
    try {
      if (!await startRoom(roomId, playerId, players)) {
        setError("Wait until everyone is ready, then try again.");
      }
    } catch (error) {
      console.error("Could not start the game:", error);
      setError("Could not start the game. Try again.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="page-frame page-frame--small space-y-6">
      <header className="space-y-2">
        <p className="section-label">{getGameOptionById(gameType).title}</p>
        <h1 className="page-title">Waiting room</h1>
      </header>
      <section className="panel space-y-3" aria-labelledby="waiting-room-name">
        <h2 id="waiting-room-name" className="section-title break-words">
          {room?.roomName || createdRoom?.roomName || "Players"}
        </h2>
        <ul className="player-list">
          {players.map(player => {
            const name = player.playerName || "Unnamed Player";
            return (
              <li key={player.id} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
                {player.id === playerId ? (
                  <label className="flex flex-wrap items-center gap-x-2">
                    <span className="min-w-0 break-words font-medium">{name} (you)</span>
                    <input
                      type="checkbox"
                      className="readiness-check"
                      aria-label="I'm ready"
                      checked={player.isReady === true}
                      disabled={savingReady || starting || room?.isJoinable === false}
                      onChange={handleReady}
                    />
                    <span className="text-sm text-muted">Ready</span>
                  </label>
                ) : (
                  <>
                    <span className="min-w-0 break-words font-medium">{name}</span>
                    <span className={player.isReady ? "text-sm text-accent" : "text-sm text-muted"}>
                      {player.isReady ? "Ready" : "Waiting"}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <div className="grid gap-3">
        {players.length > 0 && playersNeeded > 0 && (
          <p className="text-sm text-muted">Need {playersNeeded} more to start</p>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button
          type="button"
          className="btn btn-primary"
          disabled={!room || room.isJoinable === false || savingReady || starting || !canStartRoom(players, playerId)}
          onClick={handleStart}
        >
          {starting ? "Starting…" : "Start Game"}
        </button>
      </div>
      <Link to="/" className="text-link text-sm">← Leave Room</Link>
    </div>
  );
}
