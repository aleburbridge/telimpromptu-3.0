import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc, query, where, onSnapshot } from 'firebase/firestore';
import { playerCollectionRef, roomsCollectionRef } from '../config/firebase.js';
import { getRoomIdFromPlayerId, isAllTopicVotesIn } from '../utils/player-utils.js';

export default function TopicVotePage() {
    const [voteSubmitted, setVoteSubmitted] = useState(false);
    const [isSettingUp, setIsSettingUp] = useState(false);
    const [roomId, setRoomId] = useState("");
    const navigate = useNavigate();

    useEffect(() => {
        const initializeVote = async () => {
            const playerId = localStorage.getItem('playerId');
            const fetchedRoomId = await getRoomIdFromPlayerId(playerId);
            setRoomId(fetchedRoomId);
        };
        initializeVote();
    }, []);

    useEffect(() => {
        if (!roomId) return;

        const q = query(playerCollectionRef, where("roomId", "==", roomId));
        const unsubscribe = onSnapshot(q, async (querySnapshot) => {
            const allVotesIn = await isAllTopicVotesIn(roomId);
            if (allVotesIn) {
                setIsSettingUp(true);

                const roomDocRef = doc(roomsCollectionRef, roomId);
                const unsubscribeRoom = onSnapshot(roomDocRef, (roomDoc) => {
                    const roomData = roomDoc.data();
                    if (roomData && roomData.rolesAssigned) {
                        unsubscribeRoom();
                        navigate('/headline');
                    }
                });

                return () => unsubscribeRoom();
            }
        });

        return () => unsubscribe();
    }, [roomId, navigate]);

    const submitVote = async (vote) => {
        const playerId = localStorage.getItem('playerId');
        if (playerId) {
            const playerDocRef = doc(playerCollectionRef, playerId);
            try {
                await updateDoc(playerDocRef, {
                    topicVote: vote
                });
                setVoteSubmitted(true);
            } catch (error) {
                console.error('Error updating vote:', error);
            }
        } else {
            console.error('No playerId found');
        }
    };

    return isSettingUp ?        
    <div className="page-frame page-frame--small flex-center" role="status">
        <p className='text-xl'>Setting things up</p>
        <div className="lds-spinner">
            <div></div><div></div><div></div><div></div><div></div>
            <div></div><div></div><div></div><div></div><div></div>
            <div></div><div></div>
        </div>
    </div> : (
        <div className="page-frame page-frame--small space-y-6">
            <header className="space-y-2">
                <h1 className="page-title">Vote on a story topic</h1>
                {voteSubmitted ? (
                    <p className="text-muted" role="status">Waiting for other players…</p>
                ) : (
                    <p className="text-muted">Each vote gives its topic a better chance of being picked.</p>
                )}
            </header>
            <div className="grid grid-cols-2 gap-3">
                {['Sports', 'Politics', 'Crime', 'Other'].map(topic => (
                    <button 
                        key={topic}
                        className="btn btn-secondary"
                        disabled={voteSubmitted}
                        onClick={() => submitVote(topic)}
                    >
                        {topic}
                    </button>
                ))}
            </div>
        </div>
    );
}
