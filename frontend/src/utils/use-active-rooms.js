import { useEffect, useState } from "react";
import { onSnapshot, orderBy, query, where } from "firebase/firestore";
import { roomsCollectionRef } from "../config/firebase";
import { GAME_TYPES, normalizeGameType } from "../constants/gameTypes";
import { hasFinishedFunnies } from "./funnies-results";

const ROOM_AGE_LIMIT_MS = 60 * 60 * 1000;
const INITIAL_LOAD_TIMEOUT_MS = 10000;

function activeRoomCutoff() {
  return new Date(Date.now() - ROOM_AGE_LIMIT_MS);
}

export default function useActiveRooms() {
  const [rooms, setRooms] = useState(null);
  const [failed, setFailed] = useState(!roomsCollectionRef);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!roomsCollectionRef) return;

    const recentRooms = query(
      roomsCollectionRef,
      where("createdAt", ">", activeRoomCutoff()),
      orderBy("createdAt", "desc"),
    );
    const timeout = window.setTimeout(() => setFailed(true), INITIAL_LOAD_TIMEOUT_MS);
    const unsubscribe = onSnapshot(
      recentRooms,
      // The server can confirm the cached results without changing any documents.
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.fromCache) return;

        window.clearTimeout(timeout);
        const cutoff = activeRoomCutoff();
        const activeRooms = snapshot.docs.flatMap(room => {
          const data = room.data();
          const { createdAt, gameType, isJoinable, roomName, teleprompterCompleted } = data;
          const createdAtDate = createdAt instanceof Date ? createdAt : createdAt?.toDate?.();
          if (!(createdAtDate > cutoff)) return [];

          const normalizedGameType = normalizeGameType(gameType);
          const isBroadcast = normalizedGameType === GAME_TYPES.BROADCAST;
          const isFinished = isBroadcast ? teleprompterCompleted === true : hasFinishedFunnies(data);
          if (isJoinable === false && !isBroadcast && !isFinished) return [];

          return [{ id: room.id, gameType: normalizedGameType, isJoinable, isFinished, roomName }];
        });
        setRooms(activeRooms);
        setFailed(false);
      },
      () => {
        window.clearTimeout(timeout);
        setFailed(true);
      },
    );

    return () => {
      window.clearTimeout(timeout);
      unsubscribe();
    };
  }, [attempt]);

  function retry() {
    setRooms(null);
    setFailed(false);
    setAttempt(current => current + 1);
  }

  return { rooms, failed, retry: roomsCollectionRef ? retry : null };
}
