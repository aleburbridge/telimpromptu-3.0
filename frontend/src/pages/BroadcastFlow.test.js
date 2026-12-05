import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { FieldPath, collection, deleteDoc, doc, getDoc, getDocFromServer, getDocs, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import App from '../App';
import AllRoomsList from '../components/AllRoomsList';
import axios from '../config/axios';
import { readPastSessions } from '../utils/past-sessions';
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from '../utils/player-utils';
import HomePage from './HomePage';
import JoinRoomPage from './JoinRoomPage';
import PromptAnswering from './PromptAnswering';
import WaitingRoomPage from './WaitingRoomPage';
import TopicVotePage from './TopicVotePage';
import Teleprompter from './Teleprompter';

jest.mock('../config/firebase', () => ({
    db: 'db',
    playerCollectionRef: 'players',
    roomsCollectionRef: 'rooms',
}));
jest.mock('../config/axios', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('../utils/player-utils', () => ({
    getPlayerDataFromPlayerId: jest.fn(),
    getRoomIdFromPlayerId: jest.fn(),
    subscribeToRoomPlayers: jest.fn(),
}));
jest.mock('firebase/firestore', () => ({
    FieldPath: jest.fn(),
    collection: jest.fn(),
    deleteDoc: jest.fn(),
    doc: jest.fn(),
    getDoc: jest.fn(),
    getDocFromServer: jest.fn(),
    getDocs: jest.fn(),
    onSnapshot: jest.fn(),
    query: jest.fn(),
    runTransaction: jest.fn(),
    serverTimestamp: jest.fn(),
    setDoc: jest.fn(),
    updateDoc: jest.fn(),
    where: jest.fn(),
}));

const players = [
    { id: 'alex', playerName: 'Alex', roomId: 'test-room', isReady: false },
    { id: 'beka', playerName: 'Beka', roomId: 'test-room', isReady: true },
    { id: 'sam', playerName: 'Sam', roomId: 'test-room', isReady: false },
];
const room = { roomName: 'Pet', gameType: 'broadcast', isJoinable: true, players: players.map(player => player.id) };
const resultId = 'a1234567890123456789';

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
                <Route path="/prompt-answering" element={<PromptAnswering />} />
            </Routes>
        </MemoryRouter>,
    );
}

beforeEach(() => {
    localStorage.setItem('playerId', 'alex');
    getRoomIdFromPlayerId.mockResolvedValue('test-room');
    collection.mockImplementation((ref, name) => `${ref}/${name}`);
    doc.mockImplementation((ref, ...path) => ref === 'db/teleprompterResults' ? { id: resultId } : [ref, ...path].join('/'));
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

test('shows game descriptions in setup and returns to the game picker through the header', async () => {
    onSnapshot.mockImplementationOnce((ref, listen) => {
        listen({ docs: [] });
        return jest.fn();
    });
    render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <App />
        </MemoryRouter>,
    );

    expect(screen.queryByRole('region', { name: 'Past sessions' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Create Room' }));
    const setup = await screen.findByRole('form', { name: 'Room setup' });
    expect(within(setup).queryByRole('heading', { name: 'Room setup' })).toBeNull();
    expect(within(setup).getByRole('button', { name: 'Create Room' })).toBeTruthy();
    expect(within(setup).getByRole('button', { name: /Teleprompter Write a fill-in-the-blank news script/ })).toBeTruthy();
    fireEvent.click(within(setup).getByRole('button', { name: /Comics Caption comic strips/ }));

    fireEvent.click(screen.getByRole('link', { name: 'Telimpromptu' }));
    const picker = await screen.findByRole('group', { name: 'Game' });
    expect(within(picker).getByRole('button', { name: /^Comics/, pressed: true })).toBeTruthy();
    expect(screen.queryByText('Choose a game')).toBeNull();
    expect(screen.queryByRole('form', { name: 'Room setup' })).toBeNull();
});

test('offers room search once six rooms are active and resets it when the list shrinks', () => {
    onSnapshot.mockImplementationOnce((ref, listen) => {
        publishRoom = listen;
        listen({ docs: [] });
        return jest.fn();
    });
    render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <AllRoomsList />
        </MemoryRouter>,
    );
    const list = within(screen.getByRole('region', { name: 'Active rooms' }));
    expect(list.getByRole('status').textContent).toBe('No Rooms');
    const docs = ['Pandas', 'Penguins', 'Cats', 'Dogs', 'Geese', 'Ducks'].map((roomName, index) =>
        snapshot({ ...room, roomName, createdAt: new Date() }, `room-${index}`),
    );
    act(() => publishRoom({ docs: docs.slice(0, 5) }));
    expect(list.queryByRole('searchbox')).toBeNull();
    act(() => publishRoom({ docs }));
    const search = list.getByRole('searchbox', { name: 'Search rooms' });
    fireEvent.change(search, { target: { value: ' CaT ' } });
    expect(list.getByRole('button', { name: 'Cats Teleprompter' })).toBeTruthy();
    expect(list.getAllByRole('button')).toHaveLength(1);
    fireEvent.change(search, { target: { value: 'raccoons' } });
    expect(list.getByRole('status').textContent).toBe('No matching rooms');
    act(() => publishRoom({ docs: docs.slice(0, 5) }));
    expect(list.getAllByRole('button')).toHaveLength(5);
    act(() => publishRoom({ docs }));
    expect(list.getByRole('searchbox').value).toBe('');
    expect(list.getAllByRole('button')).toHaveLength(6);
});

test('joins from Active rooms in one request and opens the lobby without a lookup', async () => {
    localStorage.clear();
    onSnapshot.mockImplementation((ref, listen) => {
        if (ref === 'db/rooms') {
            listen({ docs: [snapshot({ ...room, createdAt: new Date() }, 'test-room')] });
        }
        return jest.fn();
    });
    axios.post.mockRejectedValueOnce({ response: { data: { message: 'Wrong password' } } });
    axios.post.mockResolvedValueOnce({
        data: { success: true, roomId: 'test-room', playerId: 'alex', roomName: 'Pet', gameType: 'broadcast' },
    });
    render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
                <Route path="/" element={<AllRoomsList />} />
                <Route path="/join-room" element={<JoinRoomPage />} />
                <Route path="/waiting-room" element={<WaitingRoomPage />} />
            </Routes>
        </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Pet Teleprompter' }));
    expect(screen.getByRole('heading', { name: 'Join Pet' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Alex' } });
    fireEvent.change(screen.getByLabelText('Room password'), { target: { value: 'incorrect' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join Room' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong password');
    expect(localStorage.getItem('playerId')).toBeNull();

    fireEvent.change(screen.getByLabelText('Room password'), { target: { value: 'a + b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join Room' }));
    const lobby = await screen.findByRole('region', { name: 'Pet Waiting Room' });
    await within(lobby).findByText('Beka');
    expect(axios.post).toHaveBeenCalledTimes(2);
    const [url, body, options] = axios.post.mock.calls[1];
    expect(url).toMatch(/\/joinRoom$/);
    expect(Object.fromEntries(body)).toEqual({ roomId: 'test-room', playerName: 'Alex', password: 'a + b' });
    expect(options.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(localStorage.getItem('playerId')).toBe('alex');
    expect(localStorage.getItem('gameType')).toBe('broadcast');
    expect(getDoc).not.toHaveBeenCalled();
    expect(getRoomIdFromPlayerId).not.toHaveBeenCalled();
    expect(subscribeToRoomPlayers).toHaveBeenCalledWith('test-room', expect.any(Function), expect.any(Function));
});

test('keeps players in the lobby until a single enabled Start Game click closes the room', async () => {
    renderFlow('/waiting-room');
    const namedRoom = await screen.findByRole('region', { name: 'Pet Waiting Room' });
    expect(within(namedRoom).getByRole('heading', { level: 1, name: 'Pet Waiting Room' })).toBeTruthy();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    const ready = within(namedRoom).getByRole('checkbox', { name: "I'm ready" });
    expect(ready.checked).toBe(false);
    expect(screen.getByRole('button', { name: 'Waiting for 2 players to get ready' }).disabled).toBe(true);

    await act(async () => publishPlayers(players.slice(0, 1)));
    expect(screen.getByRole('button', { name: 'Need 2 more players' }).disabled).toBe(true);

    await act(async () => publishPlayers(players.slice(0, 2)));
    expect(screen.getByRole('button', { name: 'Need 1 more player' }).disabled).toBe(true);

    await act(async () => publishPlayers([...players.slice(0, 2), { ...players[2], isReady: true }]));
    expect(screen.getByRole('button', { name: 'Waiting for 1 player to get ready' }).disabled).toBe(true);

    fireEvent.click(ready);
    expect(updateDoc).toHaveBeenCalledWith('players/alex', { isReady: true });

    const readyPlayers = players.map(player => ({ ...player, isReady: true }));
    await act(async () => publishPlayers(readyPlayers));
    const start = screen.getByRole('button', { name: 'Start Game' });
    expect(start.disabled).toBe(false);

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

test('shares a saved Teleprompter, returns home when done, and opens the replay for guests', async () => {
    jest.useFakeTimers();
    const originalResizeObserver = global.ResizeObserver;
    global.ResizeObserver = class {
        observe() {}
        disconnect() {}
    };
    try {
        const roomId = 'test-room';
        let broadcast = { ...room, createdAt: new Date(), segmentIds: ['news'] };
        let publishList;
        let publishPlayback;
        const publish = () => {
            const roomSnapshot = snapshot(broadcast, roomId);
            publishPlayback?.(roomSnapshot);
            publishList?.({ docs: [roomSnapshot] });
        };
        onSnapshot.mockImplementation((ref, options, onRoom) => {
            if (ref === 'db/rooms') publishList = options;
            else publishPlayback = onRoom;
            publish();
            return jest.fn();
        });
        getDocs.mockResolvedValue({ docs: [snapshot({ ...players[0], role: 'host' }, 'alex')] });
        getDocFromServer.mockResolvedValue(snapshot({ time: { toMillis: () => 10000 } }));
        const lines = [
            { speaker: 'host', content: 'Welcome.' },
            { speaker: 'Sam', content: 'Good night.' },
        ];
        axios.get.mockResolvedValue({ data: [{ id: 'news', lines }] });
        const saveResult = jest.fn();
        runTransaction.mockImplementation((db, update) => update({
            get: () => snapshot(broadcast, roomId),
            set: saveResult,
            update: (ref, changes) => {
                broadcast = { ...broadcast, ...changes };
                publish();
            },
        }));

        let view;
        await act(async () => {
            view = render(
                <MemoryRouter initialEntries={['/teleprompter']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <Routes>
                        <Route path="/teleprompter" element={<><AllRoomsList /><Teleprompter /></>} />
                        <Route path="/" element={<HomePage />} />
                    </Routes>
                </MemoryRouter>,
            );
        });
        const list = screen.getByRole('region', { name: 'Active rooms' });
        expect(within(list).getByRole('button', { name: 'Pet Teleprompter' })).toBeTruthy();
        const sharePath = new URL(screen.getByRole('textbox', { name: 'Share teleprompter' }).value).pathname;
        expect(sharePath).toBe('/teleprompter/replay/' + resultId);
        expect(saveResult).toHaveBeenCalledTimes(1);
        const archived = saveResult.mock.calls[0][1];
        expect(archived).toEqual({
            title: 'Pet',
            lines: [{ speaker: 'Alex', content: 'Welcome.' }, lines[1]],
            createdAt: 'server timestamp',
        });
        act(() => {
            broadcast = { ...broadcast, isJoinable: false };
            publish();
        });
        expect(within(list).getByText('In progress')).toBeTruthy();

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })));
        await act(async () => jest.advanceTimersByTime(1279));
        expect(within(list).getByText('Pet')).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Back to Home' })).toBeNull();
        await act(async () => jest.advanceTimersByTime(1));
        expect(broadcast.teleprompterCompleted).toBe(true);
        expect(within(list).getByText('No Rooms')).toBeTruthy();

        fireEvent.click(screen.getByRole('link', { name: 'Back to Home' }));
        const history = screen.getByRole('region', { name: 'Past sessions' });
        expect(within(history).getByRole('link', { name: /Pet Teleprompter · Alex · host/ }).getAttribute('href')).toBe(sharePath);

        view.unmount();
        localStorage.clear();
        getRoomIdFromPlayerId.mockClear();
        getDocFromServer.mockResolvedValue(snapshot(archived, resultId));
        await act(async () => {
            render(
                <MemoryRouter initialEntries={[sharePath]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <Routes>
                        <Route path="/teleprompter/replay/:resultId" element={<Teleprompter />} />
                    </Routes>
                </MemoryRouter>,
            );
        });
        expect(screen.getByRole('region', { name: 'Teleprompter script' }).textContent).toContain('Alex: Welcome.');
        expect(getRoomIdFromPlayerId).not.toHaveBeenCalled();
        expect(readPastSessions()).toEqual([]);
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })));
        await act(async () => jest.advanceTimersByTime(1280));
        expect(screen.getByRole('link', { name: 'Back to Home' }).getAttribute('href')).toBe('/');
    } finally {
        global.ResizeObserver = originalResizeObserver;
        jest.useRealTimers();
    }
});

test('answers the Mom prompt by selecting any player and unlocks follow-ups with their name', async () => {
    const round = { ...room, segmentIds: ['mom'], scriptSegments: [{ id: 'mom', prompts: [
        { id: 'whose-mom', type: 'player', description: 'Whose mom is calling?' },
        { id: 'reaction', description: "Write a line for {!whose-mom}'s mom." },
    ] }] };
    await act(async () => renderFlow('/prompt-answering'));
    act(() => {
        publishRoom(snapshot(round));
        publishPlayers([{ ...players[0], prompts: ['whose-mom', 'reaction'] }, ...players.slice(1)]);
    });
    const select = screen.getByRole('combobox', { name: 'Whose mom is calling?' });
    expect(within(select).getAllByRole('option').map(option => option.textContent))
        .toEqual(['Choose a player', 'Alex', 'Beka', 'Sam']);
    expect(screen.queryByRole('textbox')).toBeNull();
    const submit = screen.getByRole('button', { name: 'Submit answer' });
    expect(submit.disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'sam' } });
    const transaction = { get: () => snapshot(round), update: jest.fn() };
    runTransaction.mockImplementation((db, write) => write(transaction));
    await act(async () => fireEvent.click(submit));
    expect(FieldPath).toHaveBeenCalledWith('responses', 'whose-mom');
    expect(transaction.update).toHaveBeenCalledWith('rooms/test-room', expect.any(FieldPath), 'sam');
    act(() => publishRoom(snapshot({ ...round, responses: { 'whose-mom': 'sam' } })));
    expect(screen.getByRole('textbox', { name: "Write a line for Sam's mom." })).toBeTruthy();
});

test('shows the pencil until each player submits all assigned prompts', async () => {
    const round = { ...room, segmentIds: ['news'] };
    axios.get.mockResolvedValue({ data: [{ id: 'news', prompts: [
        { id: 'event', description: 'Name an event.' },
        { id: 'place', description: 'Name a place.' },
        { id: 'reaction', description: 'Describe the reaction to {!event}.' },
    ] }] });
    await act(async () => renderFlow('/prompt-answering'));
    act(() => {
        publishRoom(snapshot(round));
        publishPlayers([
            { ...players[0], prompts: ['event', 'place'] },
            { ...players[1], prompts: ['reaction'] },
            players[2],
        ]);
    });

    const eventPrompt = await screen.findByRole('textbox', { name: 'Name an event.' });
    const list = screen.getByRole('region', { name: 'Players and roles' });
    const [alex, beka, sam] = within(list).getAllByRole('listitem');
    const pencil = player => within(player).queryByText('Has unsubmitted prompts');
    expect(pencil(alex)).toBeTruthy();
    expect(pencil(beka)).toBeTruthy();
    expect(pencil(sam)).toBeNull();

    const transaction = { get: () => snapshot(round), update: jest.fn() };
    runTransaction.mockImplementation((db, submit) => submit(transaction));
    fireEvent.change(eventPrompt, { target: { value: 'A parade' } });
    fireEvent.blur(eventPrompt);
    expect(pencil(alex)).toBeTruthy();

    const submitEvent = within(eventPrompt.form).getByRole('button', { name: 'Submit answer' });
    await act(async () => fireEvent.click(submitEvent));
    expect(FieldPath).toHaveBeenCalledWith('responses', 'event');
    expect(transaction.update).toHaveBeenCalledWith('rooms/test-room', expect.any(FieldPath), 'A parade');
    expect(pencil(alex)).toBeTruthy();

    act(() => publishRoom(snapshot({ ...round, responses: { event: 'A parade' } })));
    expect(pencil(alex)).toBeTruthy();
    act(() => publishRoom(snapshot({ ...round, responses: { event: 'A parade', place: 'The park' } })));
    expect(pencil(alex)).toBeNull();
    expect(pencil(beka)).toBeTruthy();
});
