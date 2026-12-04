import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { isRoomJoinable, isRoomPasswordCorrect, getRoomDataFromRoomId } from '../utils/room-utils.js';
import { getPlayerDataFromPlayerId } from '../utils/player-utils.js';
import axios from '../config/axios';
import { REGION, PROJECT_ID } from '../config/firebase.js';
import { DEFAULT_GAME_TYPE, getGameOptionById, normalizeGameType } from '../constants/gameTypes';

export default function JoinRoomPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const [isJoinable, setIsJoinable] = useState(true);
    const [isJoining, setIsJoining] = useState(false);
    const [error, setError] = useState(false);
    const [roomName, setRoomName] = useState('');
    const [gameType, setGameType] = useState(() => normalizeGameType(location.state?.gameType || DEFAULT_GAME_TYPE));
    const [formData, setFormData] = useState({
        playerName: '',
        password: ''
    });

    const roomId = location.state ? location.state.roomIdToJoin : undefined;
    const playerId = localStorage.getItem('playerId') ? localStorage.getItem('playerId') : undefined;

    const fallbackGameOption = getGameOptionById(DEFAULT_GAME_TYPE);
    const gameOption = getGameOptionById(gameType);
    const gameLabel = gameOption ? gameOption.title : (fallbackGameOption ? fallbackGameOption.title : 'Broadcast');

    useEffect(() => {
        const initializePage = async () => {
            if (!roomId) {
                setError('Room not found');
                setIsJoinable(false);
                return;
            }

            const roomData = await getRoomDataFromRoomId(roomId);
            if (!roomData) {
                setError('Unable to find this room');
                setIsJoinable(false);
                return;
            }

            setIsJoinable(roomData.isJoinable !== false);
            setRoomName(roomData.roomName || '');
            const resolvedGameType = normalizeGameType(roomData.gameType);
            setGameType(resolvedGameType);

            if (playerId) {
                const playerData = await getPlayerDataFromPlayerId(playerId);
                if (playerData.roomId === roomId) {
                    navigate('/waiting-room');
                }
            }
        };
        initializePage();
    }, [roomId, navigate, playerId]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem('gameType', gameType);
        }
    }, [gameType]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!roomId) {
            setError('Room not found');
            return;
        }
        setIsJoining(true);
        const fetchedIsRoomPasswordCorrect = await isRoomPasswordCorrect(roomId, formData.password);
        const fetchedIsRoomAvailableToJoin = await isRoomJoinable(roomId);
        if (!fetchedIsRoomPasswordCorrect) {
            setError('Wrong password');
            setIsJoining(false);
            return;
        }
        if (!fetchedIsRoomAvailableToJoin) {
            setError('You can no longer join this room');
            setIsJoining(false);
            return;
        }
        try {
            const playerResponse = await axios.post(`https://${REGION}-${PROJECT_ID}.cloudfunctions.net/savePlayerToDb`, {
                playerName: formData.playerName,
                roomId: roomId
            });

            const playerResult = playerResponse.data

            if (playerResult.success) {
                localStorage.setItem('playerId', playerResult.playerId);
                localStorage.setItem('gameType', gameType);
                navigate('/waiting-room');
            } else {
                setError(playerResult.message);
                setIsJoining(false);
            }
        } catch (error) {
            setError(error.response?.data?.message || 'Failed saving player to database');
            setIsJoining(false);
        }
    };

    return (
        <div className="page-frame page-frame--small space-y-6">
            <Link to="/" className="text-link text-sm">← Back to games</Link>
            <header className="space-y-2">
                <p className="section-label">{gameLabel}</p>
                <h1 className="page-title">{roomName ? `Join ${roomName}` : 'Join a room'}</h1>
            </header>
            {!isJoinable ? (
                <p className="panel text-muted" role="status">
                    {error || 'This game has started and the room is closed.'}
                </p>
            ) : (
                <form className="panel space-y-6" onSubmit={handleSubmit}>
                    <div className="form-fields">
                        <label className="field">
                            <span className="field-label">Your name</span>
                            <input
                                className="input"
                                type="text"
                                name="playerName"
                                value={formData.playerName}
                                onChange={handleChange}
                                required
                            />
                        </label>
                        <label className="field">
                            <span className="field-label">Room password</span>
                            <input
                                className="input"
                                type="password"
                                name="password"
                                value={formData.password}
                                onChange={handleChange}
                                required
                            />
                        </label>
                    </div>
                    {error && <p className="text-sm text-danger" role="alert">{error}</p>}
                    <button className="btn btn-primary w-full" type="submit" disabled={isJoining}>
                        {isJoining ? 'Joining room…' : 'Join Room'}
                    </button>
                </form>
            )}
        </div>
    );
}
