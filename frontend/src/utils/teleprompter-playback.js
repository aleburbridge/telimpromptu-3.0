import { collection, deleteDoc, doc, getDocFromServer, runTransaction, setDoc, serverTimestamp } from 'firebase/firestore';

export const MIN_SPEED = -5;
export const MAX_SPEED = 5;
const DEFAULT_SPEED = 2;
const SPEED_UNIT_MS = 40;

export function getPlayback(room) {
    const saved = room.teleprompterPlayback;
    return {
        speed: Number.isFinite(room.teleprompterSpeed) ? room.teleprompterSpeed : DEFAULT_SPEED,
        paused: saved?.paused ?? true,
        position: saved?.position ?? 0,
        anchoredAt: saved?.anchoredAt ?? 0,
    };
}

export function getPlaybackPosition(playback, now, end) {
    const elapsed = Math.max(0, now - playback.anchoredAt);
    const distance = playback.paused ? 0 : elapsed * playback.speed / SPEED_UNIT_MS;
    return Math.max(0, Math.min(end, playback.position + distance));
}

export function changePlayback(playback, change, now, end) {
    const speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, playback.speed + (change.speedStep ?? 0)));
    const paused = change.paused ?? playback.paused;
    if (speed === playback.speed && paused === playback.paused) return playback;

    const anchoredAt = Math.max(now, playback.anchoredAt);
    return { speed, paused, anchoredAt, position: getPlaybackPosition(playback, anchoredAt, end) };
}

export async function synchronizeClock(roomRef) {
    const sampleRef = doc(collection(roomRef, 'teleprompterClockSamples'));
    const sentAt = performance.now();
    await setDoc(sampleRef, { time: serverTimestamp() });
    const acknowledgedAt = performance.now();

    try {
        const sample = await getDocFromServer(sampleRef);
        // The server timestamp falls within the write round trip. Use a monotonic client clock
        // so a device's wall clock and changes to it can't move the reading position.
        return sample.data().time.toMillis() - (sentAt + acknowledgedAt) / 2;
    } finally {
        deleteDoc(sampleRef).catch(error => console.error('Could not remove clock sample:', error));
    }
}

export function updatePlayback(db, roomRef, change, now, end) {
    return runTransaction(db, async transaction => {
        const room = await transaction.get(roomRef);
        if (!room.exists()) throw new Error('The teleprompter room is no longer available.');

        const current = getPlayback(room.data());
        const next = changePlayback(current, change, now(), end);
        if (next === current) return;

        const { speed, ...teleprompterPlayback } = next;
        transaction.update(roomRef, { teleprompterSpeed: speed, teleprompterPlayback });
    });
}
