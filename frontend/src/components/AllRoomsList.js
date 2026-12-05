import React, { useState, useEffect, useId } from "react";
import { useNavigate } from "react-router-dom";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../config/firebase";
import { GAME_TYPES, getGameOptionById, normalizeGameType } from "../constants/gameTypes";

const ROOM_SEARCH_THRESHOLD = 5;

export default function AllRoomsList({ selectedGameType, previewRooms, onPreviewJoin }) {
  const navigate = useNavigate();
  const headingId = useId();
  const [roomsList, setRoomsList] = useState(previewRooms ?? null);
  const [isUnavailable, setIsUnavailable] = useState(!db);
  const [roomQuery, setRoomQuery] = useState("");
  const showSearch = roomsList?.length > ROOM_SEARCH_THRESHOLD;
  const searchTerm = roomQuery.trim().toLowerCase();
  const visibleRooms = roomsList?.filter(room =>
    (room.roomName || "Unnamed Room").toLowerCase().includes(searchTerm),
  ) ?? [];
  const preferredGameType =
    typeof selectedGameType === "string"
      ? normalizeGameType(selectedGameType)
      : null;

  useEffect(() => {
    if (previewRooms || !db) return;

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
            !room.teleprompterCompleted &&
            (room.isJoinable !== false || room.gameType === GAME_TYPES.BROADCAST) &&
            room.createdAtDate &&
            room.createdAtDate > oneHourAgo,
        )
        .sort((a, b) => (b.createdAtDate?.getTime() || 0) - (a.createdAtDate?.getTime() || 0));
      setRoomsList(rooms);
      if (rooms.length <= ROOM_SEARCH_THRESHOLD) setRoomQuery("");
    }, () => setIsUnavailable(true));

    return () => unsubscribe();
  }, [previewRooms]);

  const handleRoomClick = (room) => () => {
    if (onPreviewJoin) {
      onPreviewJoin(room.gameType);
      return;
    }
    navigate("/join-room", {
      state: {
        roomIdToJoin: room.id,
        roomName: room.roomName || "",
        gameType: room.gameType,
      },
    });
  };

  return (
    <section className="rooms-section room-stack" aria-labelledby={headingId}>
      <h2 id={headingId} className="section-title">Active rooms</h2>
      {showSearch && (
        <input
          className="input input--highlight"
          type="search"
          aria-label="Search rooms"
          placeholder="Search rooms"
          value={roomQuery}
          onChange={event => setRoomQuery(event.target.value)}
        />
      )}
      {!visibleRooms.length && (
        <p className="text-sm text-muted" role="status">
          {roomsList?.length
            ? "No matching rooms"
            : isUnavailable || roomsList
              ? "No Rooms"
              : "Looking for active rooms…"}
        </p>
      )}
      {visibleRooms.length > 0 && (
        <ul className="room-stack">
          {visibleRooms.map((room) => {
            const gameLabel = getGameOptionById(room.gameType).title;
            const isJoinable = room.isJoinable !== false;
            const RoomRow = isJoinable ? "button" : "div";
            return (
              <li key={room.id}>
                <RoomRow
                  type={isJoinable ? "button" : undefined}
                  className="room-row"
                  data-preferred={room.gameType === preferredGameType}
                  onClick={isJoinable ? handleRoomClick(room) : undefined}
                >
                  <span className="min-w-0 break-words">
                    <span className="room-row-title block font-semibold">
                      {room.roomName || "Unnamed Room"}
                    </span>
                    <span className="block text-sm text-muted">{gameLabel}</span>
                  </span>
                  {isJoinable ? (
                    <span className="text-accent" aria-hidden="true">→</span>
                  ) : (
                    <span className="text-sm text-muted">In progress</span>
                  )}
                </RoomRow>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
