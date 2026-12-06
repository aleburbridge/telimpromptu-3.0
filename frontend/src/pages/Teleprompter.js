import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CopyIcon, DashIcon, HomeIcon, PauseIcon, PlayIcon, PlusIcon, SyncIcon } from '@primer/octicons-react';
import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { Link, useParams } from 'react-router-dom';
import ShareLink from '../components/ShareLink';
import SharedDrawingCanvas from '../components/SharedDrawingCanvas';
import { GAME_TYPES } from '../constants/gameTypes';
import { db } from '../config/firebase';
import { getRoomIdFromPlayerId } from '../utils/player-utils';
import { getPlayersInRoom, getRoomIdFromRoomName } from '../utils/room-utils';
import { getRoomScriptSegments, getSegments, renderTeleprompterDialogue } from '../utils/scripts-utils';
import { rememberSession } from '../utils/past-sessions';
import { layoutDialogue, READING_HEIGHT, READING_WIDTH, ROW_HEIGHT } from '../utils/teleprompter-layout';
import {
    changePlayback, getPlayback, getPlaybackEndDelay, getPlaybackPosition, MAX_SPEED, MIN_SPEED, synchronizeClock, updatePlayback,
} from '../utils/teleprompter-playback';
import {
    archiveTeleprompter, hasFinishedTeleprompterScript,
    TELEPROMPTER_RESULTS_COLLECTION, teleprompterReplayPath,
} from '../utils/teleprompter-results';
import './Teleprompter.css';

export default function Teleprompter({ preview }) {
    const { roomName, resultId } = useParams();
    if (preview) return <TeleprompterReplay preview={preview} />;
    if (resultId) return <TeleprompterReplay key={resultId} resultId={resultId} />;
    return <RoomTeleprompter key={roomName ?? ''} roomName={roomName} />;
}

function RoomTeleprompter({ roomName }) {
    const [playerId] = useState(() => localStorage.getItem('playerId'));
    const [roomId, setRoomId] = useState(null);
    const [room, setRoom] = useState(null);
    const [connected, setConnected] = useState(false);
    const [scriptData, setScriptData] = useState(null);
    const [clockOffset, setClockOffset] = useState(null);
    const [updating, setUpdating] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [actionMessage, setActionMessage] = useState('');
    const [archiveError, setArchiveError] = useState(false);
    const [archiveAttempt, setArchiveAttempt] = useState(0);
    const roomRef = useMemo(() => roomId ? doc(db, 'rooms', roomId) : null, [roomId]);
    const hasSegments = Boolean(room?.segmentIds?.length);
    const needsLegacyCatalog = hasSegments && !getRoomScriptSegments(room);

    useEffect(() => {
        let active = true;
        async function findRoom() {
            try {
                const id = roomName
                    ? await getRoomIdFromRoomName(roomName.toLowerCase())
                    : playerId && await getRoomIdFromPlayerId(playerId);
                if (!active) return;
                if (typeof id === 'string' && id) {
                    setRoomId(id);
                } else {
                    setLoadError('Teleprompter room not found');
                }
            } catch (error) {
                console.error('Could not find teleprompter room:', error);
                if (active) setLoadError('Could not load the teleprompter room');
            }
        }
        findRoom();
        return () => { active = false; };
    }, [playerId, roomName]);

    useEffect(() => {
        if (!roomRef) return;
        return onSnapshot(roomRef, { includeMetadataChanges: true }, snapshot => {
            if (snapshot.metadata.hasPendingWrites) return;
            setConnected(!snapshot.metadata.fromCache);
            if (snapshot.exists()) {
                setRoom(snapshot.data());
            } else if (!snapshot.metadata.fromCache) {
                setLoadError('Teleprompter room not found');
            }
        }, error => {
            console.error('Could not listen to teleprompter room:', error);
            setConnected(false);
            setLoadError('Lost the connection to the teleprompter room');
        });
    }, [roomRef]);

    useEffect(() => {
        if (!roomId || !hasSegments) return;
        let active = true;
        async function loadScriptData() {
            try {
                const [segments, players] = await Promise.all([
                    needsLegacyCatalog ? getSegments() : [],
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
                if (active) setLoadError('Could not load the script');
            }
        }
        loadScriptData();
        return () => { active = false; };
    }, [hasSegments, needsLegacyCatalog, roomId]);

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
        if (!scriptData) return null;
        const segments = getRoomScriptSegments(room, scriptData.segments);
        return segments && layoutDialogue(renderTeleprompterDialogue(segments, room, scriptData.players));
    }, [room, scriptData]);
    const resultId = room?.teleprompterResultId;
    const canArchive = connected && scriptData && hasFinishedTeleprompterScript(
        room, getRoomScriptSegments(room, scriptData.segments), scriptData.players,
    );

    useEffect(() => {
        if (resultId || !canArchive) return;
        let active = true;
        setArchiveError(false);
        archiveTeleprompter(roomRef, scriptData.segments, scriptData.players).catch(error => {
            console.error('Could not save the teleprompter script:', error);
            if (active) setArchiveError(true);
        });
        return () => { active = false; };
    }, [archiveAttempt, canArchive, resultId, roomRef, scriptData]);

    const player = scriptData?.players.find(player => player.id === playerId);
    const title = room?.headline || room?.roomName;
    useEffect(() => {
        if (!resultId || !player) return;
        rememberSession({
            gameType: GAME_TYPES.BROADCAST,
            path: teleprompterReplayPath(resultId),
            title: title || 'Teleprompter',
            playerName: player.playerName,
            role: player.role,
        });
    }, [player, resultId, title]);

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

    async function changeRoomPlayback(change) {
        if (!ready || updating) return;
        setUpdating(true);
        setActionMessage('');
        try {
            await updatePlayback(db, roomRef, change, () => performance.now() + clockOffset, layout.end);
        } catch (error) {
            console.error('Could not update teleprompter playback:', error);
            setActionMessage('Could not update room playback. Try again');
        } finally {
            setUpdating(false);
        }
    }

    async function copyRoomLink() {
        try {
            const path = '/teleprompter/' + encodeURIComponent(room.roomName);
            await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
            setActionMessage('Room link copied');
        } catch (error) {
            setActionMessage('Could not copy the room link');
        }
    }

    let readingMessage = loadError;
    if (!readingMessage && !room) readingMessage = 'Connecting to the room…';
    if (!readingMessage && !hasSegments) readingMessage = 'Waiting for the script…';
    if (!readingMessage && !scriptData) readingMessage = 'Loading the script…';
    if (!readingMessage && !layout?.turns.length) readingMessage = 'The script is unavailable';
    const connectionMessage = layout?.turns.length && !ready && !loadError
        ? connected ? 'Synchronizing playback…' : 'Reconnecting…'
        : '';

    return (
        <TeleprompterScreen
            layout={layout} playback={playback} clockOffset={clockOffset}
            readingMessage={readingMessage} feedback={connectionMessage || actionMessage}
            disabled={!ready || updating} onChange={changeRoomPlayback}
            showHome={completed || Boolean(loadError)} resultId={resultId}
            finishedDrawing={completed && roomId && (
                <div className="teleprompter-drawing"><SharedDrawingCanvas roomId={roomId} readOnly /></div>
            )}
            controls={<>
                {room?.roomName && (
                    <TeleprompterButton label="Copy live room link" icon={CopyIcon} onClick={copyRoomLink} />
                )}
                {!resultId && archiveError && (
                    <TeleprompterButton label="Retry saving share link" icon={SyncIcon}
                        onClick={() => setArchiveAttempt(attempt => attempt + 1)} />
                )}
            </>}
        />
    );
}

function TeleprompterReplay({ resultId, preview }) {
    const [layout, setLayout] = useState(() => preview ? layoutDialogue(preview.lines) : null);
    const [loadError, setLoadError] = useState('');
    const [feedback, setFeedback] = useState('');
    const [playback, setPlayback] = useState(() => getPlayback({}));
    const [completed, setCompleted] = useState(false);

    useEffect(() => {
        if (preview) return;
        let active = true;
        async function loadReplay() {
            try {
                if (!/^[A-Za-z0-9]{20}$/.test(resultId)) throw new Error('Invalid replay ID');
                const snapshot = await getDocFromServer(doc(db, TELEPROMPTER_RESULTS_COLLECTION, resultId));
                const lines = snapshot.data()?.lines;
                if (!Array.isArray(lines) || !lines.length || lines.some(line =>
                    typeof line?.speaker !== 'string' || typeof line.content !== 'string',
                )) throw new Error('Missing replay dialogue');
                if (active) setLayout(layoutDialogue(lines));
            } catch (error) {
                if (active) setLoadError('Could not load the teleprompter replay');
            }
        }
        loadReplay();
        return () => { active = false; };
    }, [preview, resultId]);

    useEffect(() => {
        if (!layout || playback.paused) return;
        const delay = getPlaybackEndDelay(playback, performance.now(), layout.end);
        if (delay === null) return;
        const timer = setTimeout(() => {
            setPlayback(current => ({ ...current, paused: true, position: layout.end }));
            setCompleted(true);
        }, Math.ceil(delay));
        return () => clearTimeout(timer);
    }, [layout, playback]);

    function changeReplay(change) {
        const now = performance.now();
        if (completed && change.paused === false) {
            setCompleted(false);
            setPlayback(current => ({ ...current, paused: false, position: 0, anchoredAt: now }));
            return;
        }
        setPlayback(current => changePlayback(current, change, now, layout.end));
    }

    async function copyPreviewLink() {
        try {
            await navigator.clipboard.writeText(new URL(preview.livePath, window.location.origin).href);
            setFeedback('Room link copied');
        } catch {
            setFeedback('Could not copy the room link');
        }
    }

    return (
        <TeleprompterScreen
            layout={layout} playback={playback} clockOffset={0}
            readingMessage={layout ? '' : loadError || 'Loading the teleprompter replay…'}
            disabled={!layout} onChange={changeReplay} showHome={completed || Boolean(loadError)}
            homePath={preview?.homePath} sharePath={preview?.sharePath} resultId={layout ? resultId : null}
            feedback={feedback}
            controls={preview?.livePath && (
                <TeleprompterButton label="Copy live room link" icon={CopyIcon} onClick={copyPreviewLink} />
            )}
        />
    );
}

function TeleprompterScreen({
    layout, playback, clockOffset, readingMessage, feedback, disabled, onChange, controls, showHome, resultId,
    homePath = '/', sharePath = resultId ? teleprompterReplayPath(resultId) : null, finishedDrawing,
}) {
    return (
        <div className="teleprompter">
            {readingMessage ? (
                <div className="teleprompter-stage teleprompter-status" role="status">{readingMessage}</div>
            ) : (
                <ReadingWindow layout={layout} playback={playback} clockOffset={clockOffset} />
            )}
            <div className="teleprompter-controls" role="group" aria-label="Playback controls">
                <TeleprompterButton label="Slower" icon={DashIcon} disabled={disabled || playback.speed <= MIN_SPEED}
                    onClick={() => onChange({ speedStep: -1 })} />
                <TeleprompterButton label={playback.paused ? 'Play' : 'Pause'} icon={playback.paused ? PlayIcon : PauseIcon}
                    disabled={disabled} onClick={() => onChange({ paused: !playback.paused })} />
                <TeleprompterButton label="Faster" icon={PlusIcon} disabled={disabled || playback.speed >= MAX_SPEED}
                    onClick={() => onChange({ speedStep: 1 })} />
                <output aria-label="Playback speed">{playback.speed}</output>
                {controls}
                {showHome && (
                    <Link to={homePath} className="btn btn-secondary teleprompter-control" aria-label="Back to Home" title="Back to Home">
                        <HomeIcon size={20} aria-hidden="true" />
                    </Link>
                )}
            </div>
            {feedback && <div className="teleprompter-feedback" role="status">{feedback}</div>}
            {sharePath && (
                <div className="teleprompter-share">
                    <ShareLink path={sharePath} label="Share teleprompter" iconOnly />
                </div>
            )}
            {finishedDrawing}
        </div>
    );
}

function TeleprompterButton({ label, icon: Icon, disabled, onClick }) {
    return (
        <button type="button" className="btn btn-secondary teleprompter-control" aria-label={label} title={label}
            disabled={disabled} onClick={onClick}>
            <Icon size={20} aria-hidden="true" />
        </button>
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
        // Fit wide glyphs within the shared playback rows on every device.
        const observer = new ResizeObserver(entries => {
            for (const { target, contentRect } of entries) {
                const rowWidth = target.parentElement.clientWidth;
                const scale = contentRect.width > rowWidth ? rowWidth / contentRect.width : 1;
                target.style.setProperty('--row-scale', scale);
            }
        });
        trackRef.current.querySelectorAll('.teleprompter-row-text').forEach(text => observer.observe(text));
        return () => observer.disconnect();
    }, [layout]);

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
            <div className="teleprompter-window teleprompter-type" ref={windowRef} style={{ width: READING_WIDTH, height: READING_HEIGHT }}>
                <div className="teleprompter-track" ref={trackRef}
                    style={{ paddingTop: layout.startPadding, '--teleprompter-row-height': ROW_HEIGHT + 'px' }}>
                    {layout.turns.map(({ rows, gap }, index) => (
                        <p key={index} style={{ marginBottom: gap }}>
                            {rows.map(({ speaker, content }, row) => (
                                <span dir="auto" className="teleprompter-row" key={row}>
                                    <span className="teleprompter-row-text">
                                        <span className="text-accent">{speaker}</span>{content}
                                    </span>
                                </span>
                            ))}
                        </p>
                    ))}
                </div>
            </div>
        </section>
    );
}
