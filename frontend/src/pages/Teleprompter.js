import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useParams } from 'react-router-dom';
import { db } from '../config/firebase';
import { getRoomIdFromPlayerId } from '../utils/player-utils';
import { getPlayersInRoom, getRoomIdFromRoomName } from '../utils/room-utils';
import { fillPromptPlaceholders, fillPromptSpeakers, getSegments } from '../utils/scripts-utils';
import { layoutDialogue, READING_HEIGHT, READING_WIDTH, ROW_HEIGHT } from '../utils/teleprompter-layout';
import {
    getPlayback, getPlaybackEndDelay, getPlaybackPosition, MAX_SPEED, MIN_SPEED, synchronizeClock, updatePlayback,
} from '../utils/teleprompter-playback';
import './Teleprompter.css';

export default function Teleprompter() {
    const { roomName } = useParams();
    return <RoomTeleprompter key={roomName ?? ''} roomName={roomName} />;
}

function RoomTeleprompter({ roomName }) {
    const [roomId, setRoomId] = useState(null);
    const [room, setRoom] = useState(null);
    const [connected, setConnected] = useState(false);
    const [scriptData, setScriptData] = useState(null);
    const [clockOffset, setClockOffset] = useState(null);
    const [updating, setUpdating] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [actionMessage, setActionMessage] = useState('');
    const roomRef = useMemo(() => roomId ? doc(db, 'rooms', roomId) : null, [roomId]);
    const hasSegments = Boolean(room?.segmentIds?.length);

    useEffect(() => {
        let active = true;
        async function findRoom() {
            try {
                const playerId = localStorage.getItem('playerId');
                const id = roomName
                    ? await getRoomIdFromRoomName(roomName.toLowerCase())
                    : playerId && await getRoomIdFromPlayerId(playerId);
                if (!active) return;
                if (typeof id === 'string' && id) {
                    setRoomId(id);
                } else {
                    setLoadError('Teleprompter room not found.');
                }
            } catch (error) {
                console.error('Could not find teleprompter room:', error);
                if (active) setLoadError('Could not load the teleprompter room.');
            }
        }
        findRoom();
        return () => { active = false; };
    }, [roomName]);

    useEffect(() => {
        if (!roomRef) return;
        return onSnapshot(roomRef, { includeMetadataChanges: true }, snapshot => {
            if (snapshot.metadata.hasPendingWrites) return;
            setConnected(!snapshot.metadata.fromCache);
            if (snapshot.exists()) {
                setRoom(snapshot.data());
            } else if (!snapshot.metadata.fromCache) {
                setLoadError('Teleprompter room not found.');
            }
        }, error => {
            console.error('Could not listen to teleprompter room:', error);
            setConnected(false);
            setLoadError('Lost the connection to the teleprompter room.');
        });
    }, [roomRef]);

    useEffect(() => {
        if (!roomId || !hasSegments) return;
        let active = true;
        async function loadScriptData() {
            try {
                const [segments, players] = await Promise.all([
                    getSegments(),
                    getPlayersInRoom(roomId),
                ]);
                if (!Array.isArray(segments) || !Array.isArray(players)) {
                    throw new Error('Script segments or players are unavailable.');
                }
                if (active) {
                    setScriptData({ segments: new Map(segments.map(segment => [segment.id, segment])), players });
                }
            } catch (error) {
                console.error('Could not load teleprompter script:', error);
                if (active) setLoadError('Could not load the script.');
            }
        }
        loadScriptData();
        return () => { active = false; };
    }, [hasSegments, roomId]);

    useEffect(() => {
        if (!roomRef || !connected || !hasSegments) return;
        let active = true;
        let sampling = false;
        let retry;
        async function syncClock() {
            if (sampling || document.hidden) return;
            clearTimeout(retry);
            sampling = true;
            try {
                const offset = await synchronizeClock(roomRef);
                if (active) setClockOffset(offset);
            } catch (error) {
                console.error('Could not synchronize teleprompter clock:', error);
                if (active) retry = setTimeout(syncClock, 5000);
            } finally {
                sampling = false;
            }
        }
        syncClock();
        document.addEventListener('visibilitychange', syncClock);
        return () => {
            active = false;
            clearTimeout(retry);
            document.removeEventListener('visibilitychange', syncClock);
        };
    }, [connected, hasSegments, roomRef]);

    const layout = useMemo(() => {
        if (!hasSegments || !scriptData) return null;
        const segments = room.segmentIds.map(id => scriptData.segments.get(id));
        if (segments.some(segment => !segment)) return null;
        const lines = segments.flatMap(segment => segment.lines);
        const filled = fillPromptPlaceholders(lines, room, scriptData.players);
        return layoutDialogue(fillPromptSpeakers(filled, scriptData.players));
    }, [hasSegments, room, scriptData]);

    const playback = getPlayback(room ?? {});
    const { anchoredAt, paused, position, speed } = playback;
    const end = layout?.end;
    const completed = room?.teleprompterCompleted === true;
    const ready = Boolean(!loadError && layout?.turns.length && clockOffset !== null && connected);

    useEffect(() => {
        if (!ready || completed) return;
        const playback = { anchoredAt, paused, position, speed };
        const now = () => performance.now() + clockOffset;
        let timeout;
        let active = true;

        async function finishWhenReady() {
            const delay = getPlaybackEndDelay(playback, now(), end);
            if (delay === null) return;
            if (delay > 0) {
                timeout = setTimeout(finishWhenReady, Math.ceil(delay));
                return;
            }

            try {
                await updatePlayback(db, roomRef, {}, now, end);
            } catch (error) {
                console.error('Could not mark teleprompter playback complete:', error);
                if (active) timeout = setTimeout(finishWhenReady, 5000);
            }
        }

        finishWhenReady();
        return () => {
            active = false;
            clearTimeout(timeout);
        };
    }, [anchoredAt, clockOffset, completed, end, paused, position, ready, roomRef, speed]);

    async function changePlayback(change) {
        if (!ready || updating) return;
        setUpdating(true);
        setActionMessage('');
        try {
            await updatePlayback(db, roomRef, change, () => performance.now() + clockOffset, layout.end);
        } catch (error) {
            console.error('Could not update teleprompter playback:', error);
            setActionMessage('Could not update room playback. Try again.');
        } finally {
            setUpdating(false);
        }
    }

    async function copyRoomLink() {
        try {
            const path = '/teleprompter/' + encodeURIComponent(room.roomName);
            await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
            setActionMessage('Room link copied.');
        } catch (error) {
            setActionMessage('Could not copy the room link.');
        }
    }

    let readingMessage = loadError;
    if (!readingMessage && !room) readingMessage = 'Connecting to the room…';
    if (!readingMessage && !hasSegments) readingMessage = 'Waiting for the script…';
    if (!readingMessage && !scriptData) readingMessage = 'Loading the script…';
    if (!readingMessage && !layout?.turns.length) readingMessage = 'The script is unavailable.';
    const connectionMessage = layout?.turns.length && !ready && !loadError
        ? connected ? 'Synchronizing playback…' : 'Reconnecting…'
        : '';

    return (
        <div className="teleprompter">
            {readingMessage ? (
                <div className="teleprompter-stage teleprompter-status" role="status">{readingMessage}</div>
            ) : (
                <ReadingWindow layout={layout} playback={playback} clockOffset={clockOffset} />
            )}
            <div className="teleprompter-controls" role="group" aria-label="Room playback controls">
                <button type="button" disabled={!ready || updating || playback.speed <= MIN_SPEED}
                    onClick={() => changePlayback({ speedStep: -1 })}>Slower</button>
                <button type="button" className="teleprompter-play"
                    disabled={!ready || updating} onClick={() => changePlayback({ paused: !playback.paused })}>
                    {playback.paused ? 'Play' : 'Pause'}
                </button>
                <button type="button" disabled={!ready || updating || playback.speed >= MAX_SPEED}
                    onClick={() => changePlayback({ speedStep: 1 })}>Faster</button>
                <output aria-label="Playback speed">{playback.speed}</output>
                {room?.roomName && <button type="button" onClick={copyRoomLink}>Copy link</button>}
            </div>
            <div className="teleprompter-feedback" role="status">{connectionMessage || actionMessage}</div>
        </div>
    );
}

function ReadingWindow({ layout, playback, clockOffset }) {
    const stageRef = useRef(null);
    const windowRef = useRef(null);
    const trackRef = useRef(null);
    const { anchoredAt, paused, position, speed } = playback;

    useLayoutEffect(() => {
        const stage = stageRef.current;
        const readingWindow = windowRef.current;
        function fitWindow() {
            const scale = Math.min(stage.clientWidth / READING_WIDTH, stage.clientHeight / READING_HEIGHT);
            readingWindow.style.setProperty('--reading-scale', scale);
        }
        fitWindow();
        const observer = new ResizeObserver(fitWindow);
        observer.observe(stage);
        return () => observer.disconnect();
    }, []);

    useLayoutEffect(() => {
        const track = trackRef.current;
        let frame;
        function renderPosition() {
            const now = clockOffset === null ? anchoredAt : performance.now() + clockOffset;
            const offset = getPlaybackPosition({ anchoredAt, paused, position, speed }, now, layout.end);
            track.style.transform = 'translateY(' + -offset + 'px)';
            if (!paused && speed !== 0 && clockOffset !== null && (speed > 0 ? offset < layout.end : offset > 0)) {
                frame = requestAnimationFrame(renderPosition);
            }
        }
        renderPosition();
        return () => cancelAnimationFrame(frame);
    }, [anchoredAt, paused, position, speed, clockOffset, layout.end]);

    return (
        <section className="teleprompter-stage" aria-label="Teleprompter script" ref={stageRef}>
            <div className="teleprompter-window" ref={windowRef} style={{ width: READING_WIDTH, height: READING_HEIGHT }}>
                <div className="teleprompter-track" ref={trackRef}
                    style={{ paddingTop: layout.startPadding, '--teleprompter-row-height': ROW_HEIGHT + 'px' }}>
                    {layout.turns.map(({ rows, gap }, index) => (
                        <p key={index} style={{ marginBottom: gap }}>
                            {rows.map(({ speaker, content }, row) => (
                                <span dir="auto" className="teleprompter-row" key={row}>
                                    <span className="text-accent">{speaker}</span>{content}
                                </span>
                            ))}
                        </p>
                    ))}
                </div>
            </div>
        </section>
    );
}
