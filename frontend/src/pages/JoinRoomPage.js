import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { getRoomDataFromRoomId } from '../utils/room-utils.js';
import { getPlayerDataFromPlayerId } from '../utils/player-utils.js';
import axios from '../config/axios';
import { REGION, PROJECT_ID } from '../config/firebase.js';
import { getGameOptionById, normalizeGameType } from '../constants/gameTypes';

export default function JoinRoomPage({ preview }) {
    const { state } = useLocation();
    const navigate = useNavigate();
    const [lookup, setLookup] = useState(null);
    const [isJoining, setIsJoining] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const [formData, setFormData] = useState({
        playerName: '',
        password: ''
    });

    const roomId = preview?.room.id ?? state?.roomIdToJoin;
    const playerId = preview ? null : localStorage.getItem('playerId');
    const selectedRoom = typeof state?.roomName === 'string' ? state : null;
    const fetchedRoom = lookup?.roomId === roomId ? lookup?.data : undefined;
    const room = preview?.room ?? selectedRoom ?? fetchedRoom;
    const gameLabel = getGameOptionById(normalizeGameType(room?.gameType ?? state?.gameType)).title;
    const roomStatus = !roomId ? 'Room not found'
        : room === undefined ? 'Looking up room…'
        : room === null ? 'Unable to find this room'
        : room.isJoinable === false ? 'This game has started and the room is closed'
        : '';

    useEffect(() => {
        if (preview || !roomId) return;
        let active = true;
        const roomDetails = selectedRoom
            ? Promise.resolve(selectedRoom)
            : getRoomDataFromRoomId(roomId).then(data => {
                if (active) setLookup({ roomId, data });
                return data;
            });

        if (playerId) {
            Promise.all([roomDetails, getPlayerDataFromPlayerId(playerId)]).then(([data, player]) => {
                if (active && !submitting.current && data && player?.roomId === roomId) {
                    localStorage.setItem('gameType', normalizeGameType(data.gameType));
                    navigate('/waiting-room', { state: { roomId, playerId, roomName: data.roomName } });
                }
            });
        }
        return () => { active = false; };
    }, [preview, roomId, selectedRoom, playerId, navigate]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (preview) {
            preview.onJoin();
            return;
        }
        if (!roomId || submitting.current) return;
        submitting.current = true;
        setIsJoining(true);
        setError('');

        try {
            const { data } = await axios.post(
                `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/joinRoom`,
                new URLSearchParams({ ...formData, roomId }),
                { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
            );
            if (!data.success || !data.roomId || !data.playerId) {
                setError(data.message || 'Could not join the room. Try again');
                return;
            }

            localStorage.setItem('playerId', data.playerId);
            localStorage.setItem('gameType', normalizeGameType(data.gameType));
            navigate('/waiting-room', {
                state: { roomId: data.roomId, playerId: data.playerId, roomName: data.roomName },
            });
        } catch (error) {
            setError(error.response?.data?.message || 'Could not join the room. Try again');
        } finally {
            submitting.current = false;
            setIsJoining(false);
        }
    };

    return (
        <div className="page-frame page-frame--small space-y-6">
            {room && (
                <header className="space-y-2">
                    <p className="section-label">{gameLabel}</p>
                    <h1 className="page-title">{room.roomName ? `Join ${room.roomName}` : 'Join a room'}</h1>
                </header>
            )}
            {roomStatus ? (
                <p className="panel text-muted" role="status">
                    {roomStatus}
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
