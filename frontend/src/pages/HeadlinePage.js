import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { roomsCollectionRef } from '../config/firebase';
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from '../utils/player-utils';
import { setRoomHeadline } from '../utils/room-utils';
import { getRandomIdea } from '../utils/headline-ideas';
import { getRandomEmoji } from '../utils/topic-to-emoji';
import PlayersAndRoles from '../components/PlayersAndRoles';
import TypingIndicator from '../components/TypingIndicator';
import { awardsShowTopic } from '../constants/broadcastTopics';

export default function HeadlinePage({ preview }) {
    const navigate = useNavigate();
    const playerId = preview?.playerId ?? localStorage.getItem('playerId');
    const [roomId, setRoomId] = useState('');
    const [room, setRoom] = useState(preview?.room ?? null);
    const [players, setPlayers] = useState(preview?.players ?? null);
    const [headline, setHeadline] = useState(preview?.headline ?? '');
    const [idea, setIdea] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const topic = room?.topic;
    const isAwardsShow = topic === awardsShowTopic;
    const topicEmoji = useMemo(() => getRandomEmoji(topic), [topic]);
    const headlineWriter = players?.find(player => player.id === room?.headlineWriterId);
    const isHeadlineWriter = Boolean(playerId && room?.headlineWriterId === playerId);

    useEffect(() => {
        if (preview) return;
        let active = true;
        async function findRoom() {
            const id = playerId && await getRoomIdFromPlayerId(playerId);
            if (!active) return;
            if (id) setRoomId(id);
            else setError('Could not find your room');
        }
        findRoom();
        return () => { active = false; };
    }, [preview, playerId]);

    useEffect(() => {
        if (!roomId) return;
        function handleError(error) {
            console.error('Could not listen to the headline round:', error);
            setError('Could not stay connected to the room. Refresh to try again');
        }
        const stopRoom = onSnapshot(
            doc(roomsCollectionRef, roomId),
            { includeMetadataChanges: true },
            snapshot => {
                if (snapshot.metadata.hasPendingWrites) return;
                const data = snapshot.data();
                if (data?.headline) navigate('/prompt-answering', { replace: true });
                else if (data) setRoom(data);
                else if (!snapshot.metadata.fromCache) setError('This room is no longer available');
            },
            handleError,
        );
        const stopPlayers = subscribeToRoomPlayers(roomId, setPlayers, handleError);
        return () => {
            stopRoom();
            stopPlayers();
        };
    }, [roomId, navigate]);

    async function handleSubmit(event) {
        event.preventDefault();
        if (!headline.trim() || saving) return;
        if (preview) {
            preview.onSubmit();
            return;
        }
        setSaving(true);
        setError('');
        try {
            await setRoomHeadline(roomId, headline.trim());
        } catch (error) {
            console.error('Could not save headline:', error);
            setError('Could not save the headline. Try again');
            setSaving(false);
        }
    }

    if (!room) {
        return (
            <div className="page-frame page-frame--small">
                {error ? <p role="alert">{error}</p> : <p role="status">Setting things up…</p>}
            </div>
        );
    }

    return (
        <div className="page-frame page-frame--small space-y-6">
            <header className="space-y-2">
                <p className="section-label break-words">{room.roomName}</p>
                {!isHeadlineWriter && <p className="text-muted">{topicEmoji} {topic}</p>}
            </header>

            {isHeadlineWriter && (
                <form className="panel space-y-4" onSubmit={handleSubmit}>
                    <label className="field">
                        <span className="field-label">{isAwardsShow ? 'Name the awards show' : `Write the headline for a ${topic} story`}</span>
                        <textarea
                            className="input input--highlight"
                            value={headline}
                            onChange={event => setHeadline(event.target.value)}
                            readOnly={saving}
                        />
                    </label>
                    <div className="flex flex-wrap items-center gap-4">
                        <button type="submit" className="btn btn-primary" disabled={saving || !headline.trim()}>
                            {saving ? 'Saving…' : 'Submit'}
                        </button>
                        <button type="button" className="text-link" onClick={() => setIdea(getRandomIdea(topic))}>
                            Suggest an idea
                        </button>
                    </div>
                    {idea && <p className="text-muted" role="status">{idea}</p>}
                </form>
            )}
            {error && <p className="text-sm text-danger" role="alert">{error}</p>}
            <div className="space-y-2">
                {!isHeadlineWriter && (
                    <p className="text-muted break-words" role="status">
                        {headlineWriter?.playerName || 'A player'} {isAwardsShow ? 'is naming the awards show' : 'is writing the headline'}
                        <TypingIndicator />
                    </p>
                )}
                <PlayersAndRoles players={players} />
            </div>
        </div>
    );
}
