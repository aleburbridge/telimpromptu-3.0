import axios from '../config/axios';
import { query, where, doc, getDoc, getDocs, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, roomsCollectionRef, playerCollectionRef } from '../config/firebase';
import { DRAWN_COMICS, GAME_TYPES, normalizeGameType } from '../constants/gameTypes';
import { readAvailableComicImages } from './funnies-catalog';
import { selectSuppliedComics } from './funnies-comic-pool';

export const MIN_PLAYERS = 3;
export class NoProvidedComicsError extends Error {}

export function canStartRoom(players, playerId) {
    return players.length >= MIN_PLAYERS
        && players.some(player => player.id === playerId)
        && players.every(player => player.isReady === true);
}

export function startRoom(roomId, playerId, visiblePlayers) {
    const roomRef = doc(roomsCollectionRef, roomId);
    return runTransaction(db, async transaction => {
        const room = (await transaction.get(roomRef)).data();
        if (!room) throw new Error('This room is no longer available.');
        if (room.isJoinable === false) return true;

        // The room roster lets the transaction check players who joined before the lobby listener caught up.
        const playerIds = new Set([...(room.players ?? []), ...visiblePlayers.map(player => player.id)]);
        const snapshots = await Promise.all([...playerIds].map(id => transaction.get(doc(playerCollectionRef, id))));
        const players = snapshots
            .filter(snapshot => snapshot.data()?.roomId === roomId)
            .map(snapshot => ({ ...snapshot.data(), id: snapshot.id }));

        if (!canStartRoom(players, playerId)) return false;
        const changes = { isJoinable: false };
        if (normalizeGameType(room.gameType) === GAME_TYPES.FUNNIES) {
            if (room.comicSource === DRAWN_COMICS) {
                changes.funnies = null;
                changes.comicDrawing = { startedAt: serverTimestamp(), savedPlayers: [], finishedPlayers: [] };
            } else if (!room.funnies?.images?.length) {
                const suppliedImages = await readAvailableComicImages(transaction);
                if (!suppliedImages.length) throw new NoProvidedComicsError('No provided comics are available.');
                const images = await selectSuppliedComics(transaction, suppliedImages, players);
                changes.funnies = { ...room.funnies, images };
            }
        }
        transaction.update(roomRef, changes);
        return true;
    });
}

export function setComicSource(roomId, playerId, comicSource) {
    const roomRef = doc(roomsCollectionRef, roomId);
    return runTransaction(db, async transaction => {
        const room = (await transaction.get(roomRef)).data();
        if (room?.gameType !== GAME_TYPES.FUNNIES || room.isJoinable === false || room.hostPlayerId !== playerId) return;
        transaction.update(roomRef, { comicSource });
    });
}

export async function getRoomIdFromRoomName(roomName) {
    const roomQuery = query(roomsCollectionRef, where('roomNameLower', '==', roomName));
    const querySnapshot = await getDocs(roomQuery);
    
    if (!querySnapshot.empty) {
        const roomDoc = querySnapshot.docs[0];
        return roomDoc.id;
    } else {
        return { success: false, message: `Could not find room with name ${roomName}` };
    }
}

//TODO: REPLACE W API CALL
export async function getRoomDataFromRoomId(roomId) {
    try {
        const docRef = doc(roomsCollectionRef, roomId);
        const docSnapshot = await getDoc(docRef);
        if (!docSnapshot.exists()) {
            console.error(`Room not found for id ${roomId}`);
            return null;
        }
        const data = docSnapshot.data();
        return {
            id: docSnapshot.id,
            ...data,
            gameType: normalizeGameType(data?.gameType),
        };
    } catch (error) {
        console.error('Error getting room data from room ID:', error);
        return null;
    }
}

//TODO: REPLACE W API CALL
export async function assignHostToRoom(roomId, playerId) {
    const roomDocRef = doc(roomsCollectionRef, roomId);
    try {
        await updateDoc(roomDocRef, {
            hostPlayerId: playerId
        });
        return { success: true, message: 'Host assigned successfully' };
    } catch (error) {
        console.error(`Could not assign host to room with id ${roomId}}`, error)
        return { success: false, message: 'Could not assign host' }
    }
}

// TODO: Change from passwords to access tokens. Share links to join with token in url
// something like const accessToken = uuidv4(); and const roomLink = `https:/telimpromptu.com/join?token=${accessToken}`;
// then use a useEffect hook to get the url params and authenticate
//TODO: REPLACE W API CALL
export async function isRoomPasswordCorrect(roomId, password) {
    try {
        const data = await getRoomDataFromRoomId(roomId);
        if (!data) {
            return false;
        }
        return data.password === password;
    } catch (error) {
        console.error(`Could not check password for room with id ${roomId}}`, error)
        return false;
    }
}

export async function isRoomNameAvailable(roomName) {
    try {
        const response = await axios.get(`https://us-central1-telimpromptu-backend.cloudfunctions.net/isRoomNameAvailable`, {
            params: { roomName }
        });
        return response.data.available;
    } catch (error) {
        console.error(`Could not check availability of room name ${roomName}`, error);
        return false;
    }
}

//TODO: REPLACE W API CALL
export async function getRoomNameById(roomId) {
    try {
        const data = await getRoomDataFromRoomId(roomId);
        return data ? data.roomName : null;
    } catch (error) {
        console.error(`Could not get room name from room id ${roomId}}`, error)
    }
}

//TODO: REPLACE W API CALL
export async function isRoomJoinable(roomId) {
    try {
        const data = await getRoomDataFromRoomId(roomId);
        return data ? data.isJoinable : false;
    } catch (error) {
        console.error(`Could not get room join status from room id ${roomId}}`, error)
    }
}

//TODO: REPLACE W API CALL
export async function setIsRoomJoinable(roomId, bool) {
    const roomDocRef = doc(roomsCollectionRef, roomId);
    await updateDoc(roomDocRef, { isJoinable: bool });
}

//TODO: REPLACE W API CALL
export async function setRoomHeadline(roomId, headline) {
    const roomDocRef = doc(roomsCollectionRef, roomId);
    await updateDoc(roomDocRef, { headline: headline });
}

//TODO: REPLACE W API CALL
export async function getPlayersInRoom(roomId) {
    try {
        const roomPlayersQuery = query(playerCollectionRef, where('roomId', '==', roomId));
        const querySnapshot = await getDocs(roomPlayersQuery);
        const players = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        return players;
    } catch (error) {
        console.error(`Error getting players from room ID ${roomId}:`, error);
        return {}
    }
}
