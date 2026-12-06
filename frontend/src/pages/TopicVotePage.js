import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { playerCollectionRef, roomsCollectionRef } from '../config/firebase';
import SharedDrawingCanvas from '../components/SharedDrawingCanvas';
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from '../utils/player-utils';

const TOPICS = ['Sports', 'Politics', 'Crime', 'Other'];

export default function TopicVotePage({ preview }) {
    const playerId = preview?.playerId ?? localStorage.getItem('playerId');
    const [roomId, setRoomId] = useState('');
    const [players, setPlayers] = useState(preview?.players ?? []);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const player = players.find(player => player.id === playerId);
    const allVotesIn = players.length > 0 && players.every(player => player.topicVote);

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
            console.error('Could not listen to voting updates:', error);
            setError('Could not stay connected to the room. Refresh to try again');
        }
        const stopRoom = onSnapshot(doc(roomsCollectionRef, roomId), snapshot => {
            if (snapshot.data()?.rolesAssigned) navigate('/headline', { replace: true });
            else if (!snapshot.exists() && !snapshot.metadata.fromCache) setError('This room is no longer available');
        }, handleError);
        const stopPlayers = subscribeToRoomPlayers(roomId, setPlayers, handleError);
        return () => {
            stopRoom();
            stopPlayers();
        };
    }, [roomId, navigate]);

    async function submitVote(vote) {
        if (preview) {
            setPlayers(current => current.map(player => player.id === playerId ? { ...player, topicVote: vote } : player));
            preview.onVote();
            return;
        }
        setError('');
        setSubmitting(true);
        try {
            await updateDoc(doc(playerCollectionRef, playerId), { topicVote: vote });
        } catch (error) {
            console.error('Could not save vote:', error);
            setError('Could not save your vote. Try again');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="page-frame page-frame--small space-y-6">
            <header className="space-y-2">
                <h1 className="page-title">Vote on a story topic</h1>
                {allVotesIn ? (
                    <p className="text-muted" role="status">Setting things up…</p>
                ) : player?.topicVote ? (
                    <p className="text-muted" role="status">Waiting for other players…</p>
                ) : (
                    <p className="text-muted">Each vote increases a topic’s chances</p>
                )}
            </header>
            <div className="grid grid-cols-2 gap-3">
                {TOPICS.map(topic => (
                    <button
                        key={topic}
                        type="button"
                        className="btn btn-secondary topic-vote-button"
                        aria-pressed={player?.topicVote === topic}
                        disabled={!player || submitting || Boolean(player.topicVote)}
                        onClick={() => submitVote(topic)}
                    >
                        {topic}
                    </button>
                ))}
            </div>
            {error && <p className="text-sm text-danger" role="alert">{error}</p>}
            <section className="panel space-y-3" aria-labelledby="player-votes">
                <h2 id="player-votes" className="section-title">Player votes</h2>
                <ul className="player-list">
                    {players.map(player => (
                        <li key={player.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                            <span className="min-w-0 break-words font-medium">
                                {player.playerName || 'Unnamed Player'}{player.id === playerId ? ' (you)' : ''}
                            </span>
                            <span className={player.topicVote ? 'text-sm text-accent' : 'text-sm text-muted'}>
                                {player.topicVote || 'Hasn’t voted'}
                            </span>
                        </li>
                    ))}
                </ul>
            </section>
            {player && <SharedDrawingCanvas preview={preview} />}
        </div>
    );
}
