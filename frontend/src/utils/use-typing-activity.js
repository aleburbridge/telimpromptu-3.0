import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { roomsCollectionRef } from '../config/firebase';

const HEARTBEAT_MS = 2000;
const IDLE_MS = 3000;
const EXPIRY_MS = 6000;

export default function useTypingActivity(roomId, playerId) {
    const typingCollection = useMemo(() => roomId
        ? collection(doc(roomsCollectionRef, roomId), 'typing')
        : null, [roomId]);
    const playerRef = useMemo(() => typingCollection && playerId
        ? doc(typingCollection, playerId)
        : null, [typingCollection, playerId]);
    const [typingPlayers, setTypingPlayers] = useState(() => new Set());
    const lastWrite = useRef(null);
    const idleTimer = useRef(null);

    useEffect(() => {
        if (!typingCollection) return;
        let expiryTimer;
        const unsubscribe = onSnapshot(typingCollection, snapshot => {
            clearTimeout(expiryTimer);
            const activity = snapshot.docs.flatMap(player => {
                const updatedAt = player.data({ serverTimestamps: 'estimate' }).updatedAt;
                return updatedAt ? [{ id: player.id, expires: updatedAt.toMillis() + EXPIRY_MS }] : [];
            });

            function refresh() {
                const now = Date.now();
                const active = activity.filter(player => player.expires > now);
                setTypingPlayers(new Set(active.map(player => player.id)));
                if (active.length) {
                    expiryTimer = setTimeout(refresh, Math.min(...active.map(player => player.expires)) - now);
                }
            }
            refresh();
        }, error => console.error('Could not listen to typing activity:', error));
        return () => {
            unsubscribe();
            clearTimeout(expiryTimer);
        };
    }, [typingCollection]);

    const stopTyping = useCallback(() => {
        clearTimeout(idleTimer.current);
        if (!playerRef || lastWrite.current === null) return;
        lastWrite.current = null;
        deleteDoc(playerRef).catch(error => console.error('Could not clear typing activity:', error));
    }, [playerRef]);

    useEffect(() => stopTyping, [stopTyping]);

    function markTyping() {
        if (!playerRef) return;
        const now = performance.now();
        if (lastWrite.current === null || now - lastWrite.current >= HEARTBEAT_MS) {
            lastWrite.current = now;
            setDoc(playerRef, { updatedAt: serverTimestamp() })
                .catch(error => console.error('Could not publish typing activity:', error));
        }
        clearTimeout(idleTimer.current);
        idleTimer.current = setTimeout(stopTyping, IDLE_MS);
    }

    return { typingPlayers, markTyping, stopTyping };
}
