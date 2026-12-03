import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../config/firebase";
import { getGameOptionById, normalizeGameType } from "../constants/gameTypes";

export default function AllRoomsList({ selectedGameType }) {
  const navigate = useNavigate();
  const [roomsList, setRoomsList] = useState(null);
  const [isUnavailable, setIsUnavailable] = useState(!db);
  const preferredGameType =
    typeof selectedGameType === "string"
      ? normalizeGameType(selectedGameType)
      : null;

  useEffect(() => {
    if (!db) return;

    const roomsCollectionRef = collection(db, "rooms");
    const unsubscribe = onSnapshot(roomsCollectionRef, (snapshot) => {
      const oneHourAgo = new Date(Date.now() - 3600 * 1000);
      const rooms = snapshot.docs
        .map((docSnapshot) => {
          const data = docSnapshot.data();
          const createdAtValue = data.createdAt;
          const createdAtDate =
            createdAtValue && typeof createdAtValue.toDate === "function"
              ? createdAtValue.toDate()
              : createdAtValue instanceof Date
              ? createdAtValue
              : null;

          return {
            id: docSnapshot.id,
            ...data,
            createdAtDate,
            gameType: normalizeGameType(data?.gameType),
          };
        })
        .filter(
          (room) =>
            room.isJoinable !== false &&
            room.createdAtDate &&
            room.createdAtDate > oneHourAgo,
        )
        .sort((a, b) => (b.createdAtDate?.getTime() || 0) - (a.createdAtDate?.getTime() || 0));
      setRoomsList(rooms);
    }, () => setIsUnavailable(true));

    return () => unsubscribe();
  }, []);

  const handleRoomClick = (room) => () => {
    navigate("/join-room", {
      state: { roomIdToJoin: room.id, gameType: room.gameType },
    });
  };

  return (
    <section className="rooms-section space-y-3" aria-labelledby="active-rooms">
      <h2 id="active-rooms" className="section-title">Active rooms</h2>
      {(isUnavailable || !roomsList?.length) && (
        <p className="text-sm text-muted" role="status">
          {isUnavailable
            ? "Room list is unavailable."
            : roomsList
              ? "No rooms open to join."
              : "Looking for open rooms…"}
        </p>
      )}
      {!!roomsList?.length && (
        <ul className="grid gap-2">
          {roomsList.map((room) => {
            const gameLabel = getGameOptionById(room.gameType)?.title || "Broadcast";
            return (
              <li key={room.id}>
                <button
                  type="button"
                  className="room-row"
                  data-preferred={room.gameType === preferredGameType}
                  onClick={handleRoomClick(room)}
                >
                  <span className="min-w-0 break-words">
                    <span className="block font-semibold">
                      {room.roomName || "Unnamed Room"}
                    </span>
                    <span className="block text-sm text-muted">{gameLabel}</span>
                  </span>
                  <span className="text-accent" aria-hidden="true">→</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
