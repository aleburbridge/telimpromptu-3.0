import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { isHeadlineWriter, getPlayerDataFromPlayerId } from '../utils/player-utils';
import { getRoomDataFromRoomId, setRoomHeadline } from '../utils/room-utils';
import { getRandomIdea } from '../utils/headline-ideas';
import { getRandomEmoji } from '../utils/topic-to-emoji';
import PlayersAndRoles from '../components/PlayersAndRoles';

export default function HeadlinePage() {
    const navigate = useNavigate();
    const [isUserHeadlineWriter, setIsUserHeadlineWriter] = useState(false);
    const [headlineWriterName, setHeadlineWriterName] = useState('');
    const [topic, setTopic] = useState('');
    const [headline, setHeadline] = useState('');
    const [idea, setIdea] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [roomName, setRoomName] = useState('');
    const [roomId, setRoomId] = useState('');
    const [topicEmoji, setTopicEmoji] = useState('');

    useEffect(() => {
        const initializeRoom = async () => {
            setIsLoading(true);
            try {
                const playerId = localStorage.getItem('playerId');
                const playerData = await getPlayerDataFromPlayerId(playerId);
                const roomId = playerData.roomId;
                setRoomId(roomId)
                const roomData = await getRoomDataFromRoomId(roomId);
                const fetchedIsHeadlineWriter = await isHeadlineWriter(playerId);
                setIsUserHeadlineWriter(fetchedIsHeadlineWriter);
                const fetchedHeadlineWriterData = await getPlayerDataFromPlayerId(roomData.headlineWriterId);
                setHeadlineWriterName(fetchedHeadlineWriterData.playerName);
                setTopic(roomData.topic);
                setTopicEmoji(getRandomEmoji(roomData.topic));
                setRoomName(roomData.roomName);
            } catch (error) {
                console.error(error);
            } finally {
                setIsLoading(false);
            }
        };

        initializeRoom();
    }, []);

    useEffect(() => {
        if (!roomId) return;

        const roomDocRef = doc(db, 'rooms', roomId);
        const unsubscribe = onSnapshot(roomDocRef, (docSnapshot) => {
            const roomData = docSnapshot.data();

            if (roomData && roomData.headline) {
                navigate('/prompt-answering');
            }
        });

        return () => unsubscribe();
    }, [roomId, navigate])

    const handleInputChange = (event) => {
        setHeadline(event.target.value);
    };

    const handleSubmit = async (e) => {
        const playerId = localStorage.getItem('playerId');
        const playerData = await getPlayerDataFromPlayerId(playerId);
        const roomId = playerData.roomId;
        await setRoomHeadline(roomId, headline);
    };

    const handleIdeaRequest = () => {
        const newIdea = getRandomIdea(topic);
        setIdea(newIdea);
    };

    return isLoading ? (
        <div className="page-frame page-frame--small flex-center" role="status">
            <p className='text-xl'>Setting things up</p>
            <div className="lds-spinner">
                <div></div><div></div><div></div><div></div><div></div>
                <div></div><div></div><div></div><div></div><div></div>
                <div></div><div></div>
            </div>
        </div>
    ) : (
        <div className="page-frame page-frame--small space-y-6">
            <header className="space-y-2">
                <p className="section-label break-words">{roomName}</p>
                <h1 className="page-title">The headline</h1>
                <p className="text-muted">Topic: {topicEmoji} {topic}</p>
            </header>

            {!isUserHeadlineWriter && (
                <p className="panel text-muted" role="status">
                    {headlineWriterName} is writing the headline…
                </p>
            )}

            {isUserHeadlineWriter && (
                <section className="panel space-y-4">
                    <label className="field">
                        <span className="field-label">Write the headline for a {topic} story.</span>
                        <textarea className="input" onChange={handleInputChange} />
                    </label>
                    <div className="flex flex-wrap items-center gap-4">
                        <button className="btn btn-primary" onClick={handleSubmit}>Submit</button>
                        <button className="text-link" onClick={handleIdeaRequest}>Want an idea?</button>
                    </div>
                    {idea && <p className="text-muted">Idea: {idea}</p>}
                </section>
            )}
            <PlayersAndRoles roomId={roomId} />
        </div>
    );
}
