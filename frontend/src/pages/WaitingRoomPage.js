import React, { useState, useEffect } from "react";
import { playerCollectionRef } from "../config/firebase.js";
import { doc, query, where, onSnapshot, updateDoc } from "firebase/firestore";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getRoomIdFromPlayerId } from "../utils/player-utils.js";
import { getRoomDataFromRoomId } from "../utils/room-utils.js";
import {
  DEFAULT_GAME_TYPE,
  GAME_TYPES,
  getGameOptionById,
  normalizeGameType,
} from "../constants/gameTypes";

export default function WaitingRoomPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const playerId = localStorage.getItem("playerId");
  const createdRoom = state?.playerId === playerId ? state : null;
  const [roomName, setRoomName] = useState(createdRoom?.roomName ?? "");
  const [gameType, setGameType] = useState(() => {
    if (typeof window === "undefined") {
      return null;
    }
    const stored = window.localStorage.getItem("gameType");
    return stored ? normalizeGameType(stored) : null;
  });
  const [roomId, setRoomId] = useState(createdRoom?.roomId ?? "");
  const [readyToStart, setReadyToStart] = useState(false);
  const [playerClickedStart, setPlayerClickedStart] = useState(false);
  const [playersList, setPlayersList] = useState([]);

  const fallbackGameOption = getGameOptionById(DEFAULT_GAME_TYPE);
  const normalizedGameType = gameType
    ? normalizeGameType(gameType)
    : null;

  const activeGameOption = normalizedGameType
    ? getGameOptionById(normalizedGameType)
    : null;
  const gameLabel = activeGameOption
    ? activeGameOption.title
    : fallbackGameOption?.title || "Broadcast";

  useEffect(() => {
    if (typeof window !== "undefined" && normalizedGameType) {
      window.localStorage.setItem("gameType", normalizedGameType);
    }
  }, [normalizedGameType]);

  useEffect(() => {
    if (createdRoom || !playerId) return;
    const initializeRoom = async () => {
      const fetchedRoomId = await getRoomIdFromPlayerId(playerId);
      if (fetchedRoomId) {
        setRoomId(fetchedRoomId);
        try {
          const roomData = await getRoomDataFromRoomId(fetchedRoomId);
          if (roomData) {
            setRoomName(roomData.roomName || "");
            const resolvedGameType = normalizeGameType(roomData.gameType);
            setGameType((previous) => resolvedGameType || previous || DEFAULT_GAME_TYPE);
          } else {
            setGameType((previous) => previous || DEFAULT_GAME_TYPE);
          }
        } catch (error) {
          console.error("Error fetching room data:", error);
        }
      }
    };
    initializeRoom();
  }, [createdRoom, playerId]);

  useEffect(() => {
    if (!roomId) return;

    const q = query(playerCollectionRef, where("roomId", "==", roomId));
    const unsubscribe = onSnapshot(q, async (querySnapshot) => {
      const players = [];
      let allReady = true;
      querySnapshot.forEach((doc) => {
        const player = doc.data();
        player.docId = doc.id;
        players.push(player);
        if (!player.isReady) {
          allReady = false;
        }
      });
      setPlayersList(players);
      setReadyToStart(players.length > 2);

      if (players.length > 2 && allReady) {
        if (!normalizedGameType) {
          return;
        }

        if (normalizedGameType === GAME_TYPES.FUNNIES) {
          navigate("/funnies-caption");
        } else {
          navigate("/topic-vote");
        }
      }
    });

    return () => unsubscribe();
  }, [roomId, navigate, normalizedGameType]);

  const handleClick = async () => {
    const playerDocRef = doc(playerCollectionRef, playerId);
    setPlayerClickedStart(true);
    await updateDoc(playerDocRef, {
      isReady: true,
    });
  };

  return (
    <div className="page-frame page-frame--small space-y-6">
      <header className="space-y-2">
        <p className="section-label">{gameLabel}</p>
        <h1 className="page-title">Waiting room</h1>
        <p className="text-muted break-words">{roomName}</p>
      </header>
      <section className="panel space-y-3" aria-labelledby="waiting-players">
        <h2 id="waiting-players" className="section-title">Players</h2>
        <ul className="player-list">
          {playersList.map((player) => (
            <li key={player.docId} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
              <span className="min-w-0 break-words font-medium">
                {player.playerName || "Unnamed Player"}
                {player.docId === playerId ? " (you)" : ""}
              </span>
              {readyToStart && (
                <span className={player.isReady ? "text-sm text-accent" : "text-sm text-muted"}>
                  {player.isReady ? "Ready" : "Waiting"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <div className="grid gap-3">
        {readyToStart && (
          <p className="text-sm text-muted">Once the game starts, the room closes to new players.</p>
        )}
        <button
          className="btn btn-primary"
          disabled={playerClickedStart || !readyToStart}
          onClick={handleClick}
        >
          {readyToStart
            ? "Ready to Start"
            : `Need ${3 - playersList.length} more to start`}
        </button>
      </div>
      <Link to="/" className="text-link text-sm">← Leave Room</Link>
    </div>
  );
}
