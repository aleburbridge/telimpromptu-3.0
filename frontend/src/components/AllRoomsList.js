import React, { useState, useEffect, useId } from "react";
import { useNavigate } from "react-router-dom";
import { getGameOptionById, normalizeGameType } from "../constants/gameTypes";

const ROOM_SEARCH_THRESHOLD = 5;

export default function AllRoomsList({ rooms, selectedGameType, onPreviewJoin }) {
  const navigate = useNavigate();
  const headingId = useId();
  const [roomQuery, setRoomQuery] = useState("");
  const showSearch = rooms.length > ROOM_SEARCH_THRESHOLD;
  const searchTerm = showSearch ? roomQuery.trim().toLowerCase() : "";
  const visibleRooms = searchTerm
    ? rooms.filter(room => (room.roomName || "Unnamed Room").toLowerCase().includes(searchTerm))
    : rooms;
  const preferredGameType =
    typeof selectedGameType === "string"
      ? normalizeGameType(selectedGameType)
      : null;

  useEffect(() => {
    if (!showSearch) setRoomQuery("");
  }, [showSearch]);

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
          {rooms.length ? "No matching rooms" : "No Rooms"}
        </p>
      )}
      {visibleRooms.length > 0 && (
        <ul className="room-stack">
          {visibleRooms.map((room) => {
            const gameLabel = getGameOptionById(room.gameType).title;
            const isJoinable = !room.isFinished && room.isJoinable !== false;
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
                    <span className="text-sm text-muted">{room.isFinished ? "Finished" : "In progress"}</span>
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
