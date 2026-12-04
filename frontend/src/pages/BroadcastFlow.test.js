import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { collection, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from '../utils/player-utils';
import useTypingActivity from '../utils/use-typing-activity';
import WaitingRoomPage from './WaitingRoomPage';
import TopicVotePage from './TopicVotePage';

jest.mock('../config/firebase', () => ({
    playerCollectionRef: 'players',
    roomsCollectionRef: 'rooms',
}));
jest.mock('../config/axios', () => ({}));
jest.mock('../utils/player-utils', () => ({
    getRoomIdFromPlayerId: jest.fn(),
    subscribeToRoomPlayers: jest.fn(),
}));
jest.mock('firebase/firestore', () => ({
    collection: jest.fn(),
    deleteDoc: jest.fn(),
    doc: jest.fn(),
    onSnapshot: jest.fn(),
    runTransaction: jest.fn(),
    serverTimestamp: jest.fn(),
    setDoc: jest.fn(),
    updateDoc: jest.fn(),
}));

const players = [
    { id: 'alex', playerName: 'Alex', roomId: 'test-room', isReady: false },
    { id: 'beka', playerName: 'Beka', roomId: 'test-room', isReady: true },
    { id: 'sam', playerName: 'Sam', roomId: 'test-room', isReady: false },
];
const room = { roomName: 'Pet', gameType: 'broadcast', isJoinable: true, players: players.map(player => player.id) };

let publishRoom;
let publishPlayers;

function snapshot(data, id) {
    return { data: () => data, id, exists: () => Boolean(data), metadata: {} };
}

function renderFlow(path) {
    return render(
        <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
                <Route path="/waiting-room" element={<WaitingRoomPage />} />
                <Route path="/topic-vote" element={<TopicVotePage />} />
                <Route path="/headline" element={<h1>The headline</h1>} />
            </Routes>
        </MemoryRouter>,
    );
}

beforeEach(() => {
    localStorage.setItem('playerId', 'alex');
    getRoomIdFromPlayerId.mockResolvedValue('test-room');
    collection.mockImplementation((ref, name) => `${ref}/${name}`);
    doc.mockImplementation((ref, id) => `${ref}/${id}`);
    serverTimestamp.mockReturnValue('server timestamp');
    setDoc.mockResolvedValue();
    deleteDoc.mockResolvedValue();
    updateDoc.mockResolvedValue();
    onSnapshot.mockImplementation((ref, options, onRoom) => {
        publishRoom = typeof options === 'function' ? options : onRoom;
        publishRoom(snapshot(room));
        return jest.fn();
    });
    subscribeToRoomPlayers.mockImplementation((roomId, onPlayers) => {
        publishPlayers = onPlayers;
        onPlayers(players);
        return jest.fn();
    });
});

afterEach(() => localStorage.clear());

test('keeps players in the lobby until a single enabled Start Game click closes the room', async () => {
    renderFlow('/waiting-room');
    const namedRoom = await screen.findByRole('region', { name: 'Pet' });
    const ready = within(namedRoom).getByRole('checkbox', { name: "I'm ready" });
    const start = screen.getByRole('button', { name: 'Start Game' });
    expect(ready.checked).toBe(false);
    expect(start.disabled).toBe(true);

    fireEvent.click(ready);
    expect(updateDoc).toHaveBeenCalledWith('players/alex', { isReady: true });

    const readyPlayers = players.map(player => ({ ...player, isReady: true }));
    await act(async () => publishPlayers(readyPlayers));
    await waitFor(() => expect(start.disabled).toBe(false));
    expect(screen.getByRole('heading', { name: 'Waiting room' })).toBeTruthy();

    const transaction = {
        get: jest.fn(ref => ref === 'rooms/test-room'
            ? snapshot(room)
            : snapshot(readyPlayers.find(player => ref === `players/${player.id}`), ref.split('/')[1])),
        update: jest.fn(),
    };
    runTransaction.mockImplementation((db, start) => start(transaction));
    fireEvent.click(start);
    await screen.findByRole('button', { name: 'Start Game' });
    expect(transaction.update).toHaveBeenCalledWith('rooms/test-room', { isJoinable: false });

    act(() => publishRoom(snapshot({ ...room, isJoinable: false })));
    await screen.findByText('Alex (you)');
    expect(screen.getByRole('heading', { name: 'Vote on a story topic' })).toBeTruthy();
});

test('shows each live vote alongside the players who have yet to vote', async () => {
    renderFlow('/topic-vote');
    const votes = await screen.findByRole('region', { name: 'Player votes' });
    await waitFor(() => expect(within(votes).getAllByText('Hasn’t voted')).toHaveLength(3));

    const sports = screen.getByRole('button', { name: 'Sports' });
    fireEvent.click(sports);
    expect(updateDoc).toHaveBeenCalledWith('players/alex', { topicVote: 'Sports' });
    await act(async () => publishPlayers([
        { ...players[0], topicVote: 'Sports' },
        { ...players[1], topicVote: 'Other' },
        players[2],
    ]));

    const [alex, beka, sam] = within(votes).getAllByRole('listitem');
    expect(within(alex).getByText('Alex (you)')).toBeTruthy();
    expect(within(alex).getByText('Sports')).toBeTruthy();
    expect(within(beka).getByText('Beka')).toBeTruthy();
    expect(within(beka).getByText('Other')).toBeTruthy();
    expect(within(sam).getByText('Sam')).toBeTruthy();
    expect(within(sam).getByText('Hasn’t voted')).toBeTruthy();
    expect(sports.disabled).toBe(true);
});

test('reports typing once for a burst of keystrokes and expires idle activity for other players', () => {
    jest.useFakeTimers();
    try {
        let publishTyping;
        onSnapshot.mockImplementation((ref, onTyping) => {
            publishTyping = onTyping;
            return jest.fn();
        });
        const { result, unmount } = renderHook(() => useTypingActivity('test-room', 'alex'));
        act(() => {
            result.current.markTyping();
            result.current.markTyping();
        });
        expect(setDoc).toHaveBeenCalledTimes(1);
        expect(setDoc).toHaveBeenCalledWith('rooms/test-room/typing/alex', { updatedAt: 'server timestamp' });

        const bekaTypedAt = Date.now();
        act(() => publishTyping({ docs: [snapshot({ updatedAt: { toMillis: () => bekaTypedAt } }, 'beka')] }));
        expect(result.current.typingPlayers.has('beka')).toBe(true);

        act(() => jest.advanceTimersByTime(3000));
        expect(deleteDoc).toHaveBeenCalledWith('rooms/test-room/typing/alex');
        act(() => jest.advanceTimersByTime(3001));
        expect(result.current.typingPlayers.has('beka')).toBe(false);
        unmount();
    } finally {
        jest.useRealTimers();
    }
});
