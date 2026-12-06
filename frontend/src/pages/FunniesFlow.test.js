import React from "react";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { arrayRemove, arrayUnion, collection, doc, getDoc, getDocFromServer, onSnapshot, runTransaction, updateDoc } from "firebase/firestore";
import { getListOfPlayersFromRoomId, getPlayerNameFromPlayerId, getRoomIdFromPlayerId, subscribeToRoomPlayers } from "../utils/player-utils";
import { selectSuppliedComics } from "../utils/funnies-comic-pool";
import { buildVoteKey, encodeResponsesMap } from "../utils/funnies-utils";
import { readPastSessions } from "../utils/past-sessions";
import FunniesCaptionPage from "./FunniesCaptionPage";
import FunniesDrawingPage from "./FunniesDrawingPage";
import FunniesShowcasePage from "./FunniesShowcasePage";
import FunniesWinnersPage from "./FunniesWinnersPage";
import WaitingRoomPage from "./WaitingRoomPage";

jest.mock("../components/DrawingCanvas", () => require("react").forwardRef(() => null));
jest.mock("../components/SharedDrawingCanvas", () => ({ roomId, readOnly }) => (
  <div aria-label="Shared drawing canvas" data-room-id={roomId} data-read-only={readOnly} />
));
jest.mock("../config/firebase", () => ({
  IS_FIREBASE_CONFIGURED: true,
  playerCollectionRef: "players",
  roomsCollectionRef: "rooms",
}));
jest.mock("../config/axios", () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock("firebase/firestore", () => ({
  arrayRemove: jest.fn(),
  arrayUnion: jest.fn(),
  collection: jest.fn(),
  doc: jest.fn(),
  getDoc: jest.fn(),
  getDocFromServer: jest.fn(),
  onSnapshot: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(),
  updateDoc: jest.fn(),
}));
jest.mock("../utils/player-utils", () => ({
  getListOfPlayersFromRoomId: jest.fn(),
  getPlayerNameFromPlayerId: jest.fn(),
  getRoomIdFromPlayerId: jest.fn(),
  subscribeToRoomPlayers: jest.fn(),
}));

const images = [
  "/comicstrips/1.png",
  "/comicstrips/2.png",
  "/comicstrips/3.png",
  "/comicstrips/caran-the-uniform-inspection.webp",
];
const players = [
  { id: "alex", playerName: "Alex" },
  { id: "bea", playerName: "Bea" },
];
const beaAnswers = Object.fromEntries(images.map((image, index) => [image, `Bea ${index + 1}`]));
const alexAnswers = Object.fromEntries(images.map((image, index) => [image, `Alex ${index + 1}`]));

let room;
let listeners;
let results;
function snapshot() {
  const data = JSON.parse(JSON.stringify(room));
  if (room?.comicDrawing) data.comicDrawing.startedAt = room.comicDrawing.startedAt;
  return { exists: () => Boolean(data), data: () => data, metadata: {} };
}

function renderPlayer(playerId, path) {
  if (playerId) localStorage.setItem("playerId", playerId);
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/waiting-room" element={<WaitingRoomPage />} />
        <Route path="/funnies-draw" element={<FunniesDrawingPage />} />
        <Route path="/funnies-caption" element={<FunniesCaptionPage />} />
        <Route path="/funnies-showcase" element={<FunniesShowcasePage />} />
        <Route path="/funnies-winners/:resultId?" element={<FunniesWinnersPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function publishRoom() {
  await act(async () => {
    listeners.forEach((listener) => listener(snapshot()));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, "scrollTo").mockImplementation(() => {});
  room = {
    gameType: "funnies",
    players: players.map(({ id }) => id),
    funnies: {
      images,
      orders: { alex: images, bea: images },
      responses: encodeResponsesMap({ bea: beaAnswers }),
      completedPlayers: ["bea"],
      votes: {},
    },
  };
  listeners = new Set();
  results = new Map();
  collection.mockImplementation((db, name) => name);
  let nextResultId = 0;
  doc.mockImplementation((dbOrCollection, collectionOrId, docId) => {
    if (typeof dbOrCollection === "string" && dbOrCollection !== "funniesResults") {
      return { id: collectionOrId, collection: dbOrCollection };
    }
    if (dbOrCollection === "funniesResults") {
      const id = collectionOrId ?? String(++nextResultId).padStart(6, "0").padEnd(20, "0");
      return { id, collection: dbOrCollection };
    }
    return { id: docId, collection: collectionOrId };
  });
  getDoc.mockResolvedValue({ data: () => undefined });
  getDocFromServer.mockImplementation(async ({ id }) => ({ data: () => results.get(id) }));
  arrayRemove.mockImplementation((value) => ({ remove: value }));
  arrayUnion.mockImplementation((value) => ({ append: value }));
  getRoomIdFromPlayerId.mockResolvedValue("room");
  getListOfPlayersFromRoomId.mockResolvedValue(players);
  subscribeToRoomPlayers.mockImplementation((roomId, onPlayers) => {
    onPlayers(players);
    return () => {};
  });
  onSnapshot.mockImplementation((ref, options, onRoom) => {
    const listen = typeof options === "function" ? options : onRoom;
    listeners.add(listen);
    listen(snapshot());
    return () => listeners.delete(listen);
  });
  runTransaction.mockImplementation((db, execute) => execute({
    get: async (ref) => ref.collection === "funniesResults"
      ? { exists: () => results.has(ref.id) }
      : snapshot(),
    set: (ref, data) => results.set(ref.id, data),
    update: (ref, changes) => {
      Object.entries(changes).forEach(([path, value]) => {
        const keys = path.split(".");
        const field = keys.pop();
        const parent = keys.reduce((node, key) => node[key], room);
        if (value?.append) parent[field] = [...new Set([...parent[field], value.append])];
        else if (value?.remove) parent[field] = parent[field].filter((entry) => entry !== value.remove);
        else parent[field] = value;
      });
    },
  }));
});

afterEach(() => {
  window.scrollTo.mockRestore();
  localStorage.clear();
  sessionStorage.clear();
});

test("keeps both comic sources visible for the host and shows guests the selected source", async () => {
  room.hostPlayerId = "alex";
  const host = renderPlayer("alex", "/waiting-room");
  const hostView = within(host.container);
  const selector = within(await hostView.findByRole("radiogroup", { name: "Comic source" }));
  expect(hostView.queryByLabelText("Shared drawing canvas")).toBeNull();
  fireEvent.click(hostView.getByRole("button", { name: "Show canvas" }));
  expect(hostView.getByLabelText("Shared drawing canvas").dataset.roomId).toBe("room");
  expect(hostView.queryByText("Comics to caption")).toBeNull();
  const provided = selector.getByRole("radio", { name: "Use provided comics", checked: true });
  const drawn = selector.getByRole("radio", { name: "Player-drawn comics", checked: false });

  fireEvent.click(drawn);
  await waitFor(() => expect(room.comicSource).toBe("drawn"));
  await publishRoom();
  expect(drawn.checked).toBe(true);
  expect(provided.checked).toBe(false);

  host.unmount();
  const guest = within(renderPlayer("bea", "/waiting-room").container);
  expect(await guest.findByText("Player-drawn comics")).toBeTruthy();
  expect(guest.queryByRole("radio")).toBeNull();
});

test("keeps drafts while revisiting comics and submits every caption together", async () => {
  const firstView = renderPlayer("alex", "/funnies-caption");
  const first = within(firstView.container);
  const draft = await first.findByRole("textbox");
  expect(first.queryByLabelText("Shared drawing canvas")).toBeNull();
  const roster = within(first.getByRole("region", { name: "Players" }));
  expect(within((await roster.findByText("Alex")).closest("li")).getByText("Has unsubmitted captions")).toBeTruthy();
  expect(within(roster.getByText("Bea").closest("li")).queryByText("Has unsubmitted captions")).toBeNull();
  expect(first.getByRole("button", { name: "Need 4 more captions" }).disabled).toBe(true);
  fireEvent.click(first.getByRole("button", { name: "Next Comic" }));
  expect(first.getByText("Caption 2 of 4")).toBeTruthy();
  fireEvent.change(draft, { target: { value: "Second draft" } });
  fireEvent.click(first.getByRole("button", { name: "Previous Comic" }));
  fireEvent.change(draft, { target: { value: "First draft" } });
  fireEvent.click(first.getByRole("button", { name: "Next Comic" }));
  expect(draft.value).toBe("Second draft");
  expect(first.getByRole("button", { name: "Need 2 more captions" }).disabled).toBe(true);
  expect(room.funnies.responses.alex).toBeUndefined();

  firstView.unmount();
  const view = within(renderPlayer("alex", "/funnies-caption").container);
  const textbox = await view.findByRole("textbox");
  const next = view.getByRole("button", { name: "Next Comic" });
  expect(textbox.value).toBe("First draft");
  fireEvent.change(textbox, { target: { value: "  First revision  " } });
  fireEvent.click(next);
  expect(textbox.value).toBe("Second draft");
  fireEvent.click(next);
  fireEvent.change(textbox, { target: { value: "Third draft" } });
  fireEvent.click(next);
  fireEvent.change(textbox, { target: { value: "   " } });
  expect(view.getByRole("button", { name: "Need 1 more caption" }).disabled).toBe(true);
  fireEvent.change(textbox, { target: { value: "Fourth draft" } });
  const submitAnswers = view.getByRole("button", { name: "Submit Answers" });
  expect(submitAnswers.disabled).toBe(false);
  expect(room.funnies.completedPlayers).toEqual(["bea"]);

  fireEvent.click(submitAnswers);
  await waitFor(() => expect(room.funnies.completedPlayers).toEqual(["bea", "alex"]));
  expect(arrayUnion).toHaveBeenCalledWith("alex");
  expect(room.funnies.responses.alex).toEqual(encodeResponsesMap({
    alex: {
      [images[0]]: "First revision",
      [images[1]]: "Second draft",
      [images[2]]: "Third draft",
      [images[3]]: "Fourth draft",
    },
  }).alex);
  await publishRoom();
  expect(await view.findByRole("heading", { name: "Caption showcase" })).toBeTruthy();
  expect(view.queryByLabelText("Shared drawing canvas")).toBeNull();
});

test("shows who is still writing after a player submits their captions", async () => {
  const thirdPlayer = { id: "cam", playerName: "Cam" };
  room.players.push(thirdPlayer.id);
  subscribeToRoomPlayers.mockImplementationOnce((roomId, onPlayers) => {
    onPlayers([...players, thirdPlayer, { id: "former", playerName: "Former player" }]);
    return () => {};
  });

  const view = within(renderPlayer("bea", "/funnies-caption").container);
  expect(await view.findByText("Your captions are in. Waiting for the other players…")).toBeTruthy();
  expect(view.getByLabelText("Shared drawing canvas")).toBeTruthy();
  const roster = within(await view.findByRole("region", { name: "Players" }));
  await roster.findByText("Alex");
  const playerRow = (name) => within(roster.getByText(name).closest("li"));
  const pendingLabel = "Has unsubmitted captions";
  expect(playerRow("Alex").getByText(pendingLabel)).toBeTruthy();
  expect(playerRow("Cam").getByText(pendingLabel)).toBeTruthy();
  expect(playerRow("Bea").queryByText(pendingLabel)).toBeNull();
  expect(roster.queryByText("Former player")).toBeNull();

  room.funnies.completedPlayers.push("alex");
  await publishRoom();
  expect(playerRow("Alex").queryByText(pendingLabel)).toBeNull();
  expect(playerRow("Cam").getByText(pendingLabel)).toBeTruthy();
  expect(view.getByText("2 of 3 players finished")).toBeTruthy();
});

test("unreadies on request and keeps the captions editable after a reload", async () => {
  const page = renderPlayer("bea", "/funnies-caption");
  const view = within(page.container);
  fireEvent.click(await view.findByRole("button", { name: "Unready" }));
  const submit = await view.findByRole("button", { name: "Submit Answers" });
  expect(submit.disabled).toBe(false);
  expect(room.funnies.completedPlayers).toEqual([]);

  const textbox = view.getByRole("textbox");
  expect(textbox.value).toBe("Bea 1");
  fireEvent.change(textbox, { target: { value: "" } });
  expect(view.getByRole("button", { name: "Need 1 more caption" }).disabled).toBe(true);
  page.unmount();

  const reloaded = within(renderPlayer("bea", "/funnies-caption").container);
  const reloadedTextbox = await reloaded.findByRole("textbox");
  expect(reloadedTextbox.value).toBe("");
  fireEvent.change(reloadedTextbox, { target: { value: "  New punchline  " } });
  fireEvent.click(reloaded.getByRole("button", { name: "Submit Answers" }));
  await reloaded.findByRole("button", { name: "Unready" });
  expect(room.funnies.completedPlayers).toEqual(["bea"]);
  expect(room.funnies.responses.bea).toEqual(encodeResponsesMap({
    bea: { ...beaAnswers, [images[0]]: "New punchline" },
  }).bea);
});

test("editing a submitted caption makes other players wait for resubmission", async () => {
  room.players.push("cam");
  room.funnies.completedPlayers.push("alex");
  room.funnies.responses = encodeResponsesMap({ alex: alexAnswers, bea: beaAnswers, cam: alexAnswers });

  const alex = within(renderPlayer("alex", "/funnies-caption").container);
  await alex.findByRole("button", { name: "Unready" });
  const bea = within(renderPlayer("bea", "/funnies-caption").container);
  const textbox = await bea.findByRole("textbox");
  const editedCaption = 'She said, "Different answer."';
  fireEvent.change(textbox, { target: { value: editedCaption } });
  const submit = await bea.findByRole("button", { name: "Submit Answers" });
  expect(textbox.value).toBe(editedCaption);
  expect(room.funnies.completedPlayers).toEqual(["alex"]);
  expect(room.funnies.responses.bea).toEqual(encodeResponsesMap({ bea: beaAnswers }).bea);
  await publishRoom();
  expect(alex.getByText("1 of 3 players finished")).toBeTruthy();
  const beaRow = within(alex.getByText("Bea").closest("li"));
  expect(beaRow.getByText("Has unsubmitted captions")).toBeTruthy();

  room.funnies.completedPlayers.push("cam");
  await publishRoom();
  expect(alex.getByText("2 of 3 players finished")).toBeTruthy();
  fireEvent.click(submit);
  await waitFor(() => expect(room.funnies.completedPlayers).toEqual(["alex", "cam", "bea"]));
  await publishRoom();
  fireEvent.click(await alex.findByRole("button", { name: "Reveal Next Caption" }));
  await waitFor(() => expect(room.funnies.presentation.revealedCount).toBe(2));
  await publishRoom();
  expect(alex.getByText(editedCaption)).toBeTruthy();
});

test("keeps captions submitted if everyone became ready before the unready request", async () => {
  const view = within(renderPlayer("bea", "/funnies-caption").container);
  const unready = await view.findByRole("button", { name: "Unready" });
  room.funnies.completedPlayers.push("alex");
  fireEvent.click(unready);
  expect(await view.findByText("Comic 1 of 4")).toBeTruthy();
  expect(room.funnies.completedPlayers).toEqual(["bea", "alex"]);
  expect(arrayRemove).not.toHaveBeenCalled();
});

test("shows who is still drawing while players are working and after they submit", async () => {
  const thirdPlayer = { id: "cam", playerName: "Cam" };
  const startedAt = Date.now();
  room.players.push(thirdPlayer.id);
  room.isJoinable = false;
  room.comicSource = "drawn";
  delete room.funnies;
  room.comicDrawing = {
    startedAt: { toMillis: () => startedAt },
    finishedPlayers: ["bea"],
  };
  subscribeToRoomPlayers.mockImplementation((roomId, onPlayers) => {
    onPlayers([...players, thirdPlayer, { id: "former", playerName: "Former player" }]);
    return () => {};
  });

  const view = within(renderPlayer("alex", "/funnies-draw").container);
  await view.findByRole("heading", { name: "Draw a comic" });
  const roster = within(view.getByRole("region", { name: "Players" }));
  const playerRow = (name) => within(roster.getByText(name).closest("li"));
  expect(playerRow("Alex").getByText("Still drawing")).toBeTruthy();
  expect(playerRow("Cam").getByText("Still drawing")).toBeTruthy();
  expect(playerRow("Bea").queryByText("Still drawing")).toBeNull();
  expect(roster.queryByText("Former player")).toBeNull();

  room.comicDrawing.finishedPlayers.push("alex");
  await publishRoom();

  expect(view.getByText("Drawing submitted. Waiting for the other players…")).toBeTruthy();
  expect(playerRow("Alex").queryByText("Still drawing")).toBeNull();
  expect(playerRow("Cam").getByText("Still drawing")).toBeTruthy();
});

test("waits for every player to vote before advancing the showcase or opening winners", async () => {
  room.funnies.responses = encodeResponsesMap({ alex: alexAnswers, bea: beaAnswers });
  room.funnies.completedPlayers = ["alex", "bea"];

  const alex = within(renderPlayer("alex", "/funnies-showcase").container);
  await alex.findByText("Comic 1 of 4");
  const bea = within(renderPlayer("bea", "/funnies-showcase").container);
  await bea.findByText("Comic 1 of 4");
  const roster = within(bea.getByRole("region", { name: "Players" }));
  const playerRow = (name) => within(roster.getByText(name).closest("li"));
  expect(playerRow("Alex").getByText("Still needs to vote")).toBeTruthy();
  expect(playerRow("Bea").getByText("Still needs to vote")).toBeTruthy();

  expect(bea.queryByText("Bea 1")).toBeNull();
  expect(bea.getByRole("button", { name: "Need 2 more votes" }).disabled).toBe(true);
  fireEvent.click(alex.getByRole("button", { name: "Reveal Next Caption" }));
  await waitFor(() => expect(room.funnies.presentation.revealedCount).toBe(2));
  await publishRoom();
  for (const caption of [alexAnswers[images[0]], beaAnswers[images[0]]]) {
    const card = within(bea.getByText(caption).closest("article"));
    expect(card.queryByText(/^(Alex|Bea)$/)).toBeNull();
  }

  fireEvent.click(alex.getAllByRole("button", { name: "Vote" })[1]);
  await waitFor(() => expect(room.funnies.votes[buildVoteKey(images[0], "alex")]).toBeTruthy());
  await publishRoom();
  expect(alex.getByRole("button", { name: "Need 1 more vote" }).disabled).toBe(true);
  expect(bea.getByRole("button", { name: "Need 1 more vote" }).disabled).toBe(true);
  expect(window.scrollTo).toHaveBeenCalledTimes(2);
  expect(playerRow("Alex").queryByText("Still needs to vote")).toBeNull();
  expect(playerRow("Bea").getByText("Still needs to vote")).toBeTruthy();

  const beaVoteKey = buildVoteKey(images[0], "bea");
  expect(room.funnies.votes[beaVoteKey]).toBeUndefined();
  fireEvent.click(bea.getAllByRole("button", { name: "Vote" })[0]);
  await waitFor(() => expect(room.funnies.votes[beaVoteKey]).toBeTruthy());
  await publishRoom();
  expect(alex.getByRole("button", { name: "Next Comic" }).disabled).toBe(false);
  expect(bea.getByRole("button", { name: "Next Comic" }).disabled).toBe(false);
  expect(roster.queryByText("Still needs to vote")).toBeNull();

  const beaVote = room.funnies.votes[beaVoteKey];
  delete room.funnies.votes[beaVoteKey];
  await act(async () => fireEvent.click(alex.getByRole("button", { name: "Next Comic" })));
  expect(room.funnies.presentation.imageIndex).toBe(0);
  room.funnies.votes[beaVoteKey] = beaVote;

  fireEvent.click(alex.getByRole("button", { name: "Next Comic" }));
  await waitFor(() => expect(room.funnies.presentation.imageIndex).toBe(1));
  await act(async () => fireEvent.click(bea.getByRole("button", { name: "Next Comic" })));
  expect(room.funnies.presentation.imageIndex).toBe(1);
  await publishRoom();
  expect(alex.getByText("Comic 2 of 4")).toBeTruthy();
  expect(bea.getByText("Comic 2 of 4")).toBeTruthy();
  expect(window.scrollTo).toHaveBeenCalledTimes(4);
  expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0);
  expect(bea.queryByText("Bea 2")).toBeNull();
  expect(playerRow("Alex").getByText("Still needs to vote")).toBeTruthy();
  expect(playerRow("Bea").getByText("Still needs to vote")).toBeTruthy();
  expect(bea.getByRole("button", { name: "Need 2 more votes" }).disabled).toBe(true);

  room.funnies.presentation = { imageIndex: 3, revealedCount: 1 };
  room.funnies.votes[buildVoteKey(images[3], "alex")] = {
    imageId: images[3],
    captionOwnerId: "alex",
    voterId: "alex",
  };
  await publishRoom();
  expect(alex.getByRole("button", { name: "Need 1 more vote" }).disabled).toBe(true);
  expect(bea.getByRole("button", { name: "Need 1 more vote" }).disabled).toBe(true);
  expect(results.size).toBe(0);

  fireEvent.click(bea.getAllByRole("button", { name: "Vote" })[0]);
  await waitFor(() => expect(room.funnies.votes[buildVoteKey(images[3], "bea")]).toBeTruthy());
  await publishRoom();
  expect(bea.getByRole("button", { name: "Reveal all captions to continue" }).disabled).toBe(true);
  fireEvent.click(bea.getByRole("button", { name: "Reveal Next Caption" }));
  await waitFor(() => expect(room.funnies.presentation.revealedCount).toBe(2));
  await publishRoom();
  expect(bea.getByRole("button", { name: "See Winners" }).disabled).toBe(false);
  const lastCaption = within(bea.getByText(beaAnswers[images[3]]).closest("article"));
  expect(lastCaption.queryByText("Bea")).toBeNull();
  fireEvent.click(alex.getByRole("button", { name: "See Winners" }));
  await waitFor(() => expect(room.funnies.presentation.imageIndex).toBe(4));
  await act(async () => fireEvent.click(bea.getByRole("button", { name: "See Winners" })));
  expect(results.size).toBe(1);
  await publishRoom();
  const shareLink = (await alex.findByRole("link", { name: /funnies-winners/ })).href;
  const sharePath = new URL(shareLink).pathname;
  expect(room.funnies.resultsId).toMatch(/^[A-Za-z0-9]{6}$/);
  expect(sharePath).toBe(`/funnies-winners/${room.funnies.resultsId}`);
  expect((await bea.findByRole("link", { name: /funnies-winners/ })).href).toBe(shareLink);
  const finishedCanvas = await alex.findByLabelText("Shared drawing canvas");
  expect(finishedCanvas.dataset.roomId).toBe("room");
  expect(finishedCanvas.dataset.readOnly).toBe("true");
  expect(readPastSessions()).toEqual([{ gameType: "funnies", path: sharePath, title: "Funnies", playerName: "Alex" }]);

  room = null;
  localStorage.clear();
  getRoomIdFromPlayerId.mockClear();
  getListOfPlayersFromRoomId.mockClear();
  const guest = within(renderPlayer(null, sharePath).container);
  expect(await guest.findByText("Alex 4")).toBeTruthy();
  expect(guest.queryByLabelText("Shared drawing canvas")).toBeNull();
  const finalImage = guest.getByRole("img", { name: "Comic panel 4" });
  expect(finalImage.getAttribute("src")).toBe(images[3]);
  const finalPanel = within(finalImage.closest("article"));
  expect(finalPanel.getByText("Alex")).toBeTruthy();
  expect(finalPanel.getByText("2 votes")).toBeTruthy();
  const otherCaptions = finalPanel.getByText("Other captions");
  fireEvent.click(otherCaptions);
  const otherEntries = within(otherCaptions.closest("details"));
  expect(otherEntries.getByText("Bea")).toBeTruthy();
  expect(otherEntries.getByText("Bea 4")).toBeTruthy();
  expect(guest.queryByText("Winners")).toBeNull();
  expect(guest.queryByText(/'s drawing/)).toBeNull();
  expect(getRoomIdFromPlayerId).not.toHaveBeenCalled();
  expect(getListOfPlayersFromRoomId).not.toHaveBeenCalled();
  expect(readPastSessions()).toEqual([]);
});

test("archives a finished room from the old winners route and skips an occupied result ID", async () => {
  const existingResult = { panels: [{ imageId: images[0], captions: [] }] };
  results.set("000001", existingResult);
  room.funnies.presentation = { imageIndex: images.length, revealedCount: 1 };
  const player = within(renderPlayer("bea", "/funnies-winners").container);
  const shareLink = (await player.findByRole("link", { name: /funnies-winners/ })).href;
  expect(room.funnies.resultsId).toBe("000002");
  expect(new URL(shareLink).pathname).toBe("/funnies-winners/000002");
  expect(results.size).toBe(2);
  expect(results.get("000001")).toBe(existingResult);
  expect(player.getByText("Bea 1")).toBeTruthy();
  expect(readPastSessions()[0]).toEqual({
    gameType: "funnies", path: new URL(shareLink).pathname, title: "Funnies", playerName: "Bea",
  });
});

test("loads and copies existing twenty-character share links", async () => {
  const id = "MjacNr7qAkkhZFPhjKq9";
  const path = `/funnies-winners/${id}`;
  results.set(id, { panels: [{ imageId: images[0], captions: [] }] });
  const session = { gameType: "funnies", path, title: "Caption Comics", playerName: "Bea" };
  localStorage.setItem("pastSessions", JSON.stringify([session]));
  expect(readPastSessions()).toEqual([session]);

  const writeText = jest.fn().mockResolvedValue(undefined);
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    const guest = within(renderPlayer(null, path).container);
    const link = await guest.findByRole("link", { name: /funnies-winners/ });
    expect(link.href).toBe(new URL(path, window.location.origin).href);
    expect(guest.queryByRole("textbox")).toBeNull();
    fireEvent.click(guest.getByRole("button", { name: "Copy link" }));
    expect((await guest.findByRole("status")).textContent).toBe("Link copied");
    expect(writeText).toHaveBeenCalledWith(link.href);
  } finally {
    if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
    else delete navigator.clipboard;
  }
});

test("saves a drawing from the winners and brings it to that browser's next room", async () => {
  const savedImage = "drawing_oldRoom_bea";
  const otherImage = "drawing_oldRoom_alex";
  const drawing = { image: "data:image/png;base64,AA==" };
  results.set("000001", { panels: [
    { imageId: savedImage, captions: [], artistName: "Bea" },
    { imageId: otherImage, captions: [], artistName: "Alex" },
    { imageId: images[3], captions: [] },
  ] });
  getDocFromServer.mockImplementation(async ({ collection, id }) => ({
    data: () => collection === "funniesDrawings" ? drawing : results.get(id),
  }));

  const winners = renderPlayer("oldPlayerId", "/funnies-winners/000001");
  const view = within(winners.container);
  const buttons = await view.findAllByRole("button", { name: "Save to my comic pool" });
  expect(buttons).toHaveLength(2);
  fireEvent.click(buttons[0]);
  expect(view.getByRole("button", { name: "Saved to your comic pool" }).disabled).toBe(true);
  winners.unmount();
  const reopened = renderPlayer("oldPlayerId", "/funnies-winners/000001");
  await within(reopened.container).findByRole("button", { name: "Saved to your comic pool" });
  reopened.unmount();

  const guest = { id: "newPlayerId", roomId: "room", playerName: "Guest", isReady: false };
  const roster = [guest, ...players.map(player => ({ ...player, roomId: "room", isReady: true }))];
  const outsider = { id: "former", roomId: "otherRoom", isReady: true, comicPoolPicks: [otherImage] };
  room = { gameType: "funnies", isJoinable: true, players: [...roster, outsider].map(({ id }) => id) };
  subscribeToRoomPlayers.mockImplementation((roomId, onPlayers) => {
    onPlayers(roster);
    return () => {};
  });
  updateDoc.mockImplementationOnce(async (ref, changes) => Object.assign(guest, changes));
  const guestPage = renderPlayer(guest.id, "/waiting-room");
  fireEvent.click(await within(guestPage.container).findByRole("checkbox", { name: "I'm ready" }));
  expect(updateDoc).toHaveBeenCalledWith({ collection: "players", id: guest.id }, {
    isReady: true,
    comicPoolPicks: [savedImage],
  });
  guestPage.unmount();

  localStorage.clear();
  const roomUpdate = jest.fn((ref, changes) => Object.assign(room, changes));
  runTransaction.mockImplementation((db, execute) => execute({
    get: async ({ collection, id }) => ({
      id,
      data: () => {
        if (collection === "rooms") return room;
        if (collection === "funniesDrawings") return drawing;
        return [...roster, outsider].find(player => player.id === id);
      },
    }),
    update: roomUpdate,
  }));
  const random = jest.spyOn(Math, "random").mockReturnValue(0.01);
  try {
    const host = within(renderPlayer("alex", "/waiting-room").container);
    const start = await host.findByRole("button", { name: "Start Game" });
    await waitFor(() => expect(start.disabled).toBe(false));
    fireEvent.click(start);
    await waitFor(() => expect(roomUpdate).toHaveBeenCalled());
    expect(room.funnies.images).toHaveLength(4);
    expect(room.funnies.images.filter(id => id.startsWith("drawing_"))).toEqual([savedImage]);
  } finally {
    random.mockRestore();
  }
});

test.each([[0.9, 0], [0.6, 1], [0.15, 2], [0.01, 3]])(
  "selects unique available drawings for a roll of %s",
  async (roll, savedCount) => {
    const availableDrawings = ["drawing_room_a", "drawing_room_b", "drawing_room_c"];
    const transaction = { get: jest.fn(async ({ id }) => ({
      data: () => availableDrawings.includes(id) ? { image: "data:image/png;base64,AA==" } : undefined,
    })) };
    const random = jest.spyOn(Math, "random").mockReturnValueOnce(roll).mockReturnValue(0.99);
    try {
      const selected = await selectSuppliedComics(transaction, images, [
        { comicPoolPicks: ["drawing_missing", ...availableDrawings.slice(0, 2)] },
        { comicPoolPicks: [availableDrawings[0], availableDrawings[2], images[0]] },
      ]);
      expect(selected).toHaveLength(4);
      expect(new Set(selected).size).toBe(4);
      const selectedDrawings = selected.filter(id => !images.includes(id));
      expect(selectedDrawings).toHaveLength(savedCount);
      expect(availableDrawings).toEqual(expect.arrayContaining(selectedDrawings));
    } finally {
      random.mockRestore();
    }
  },
);

test("lets players caption their own drawing and archives every drawing in a larger room", async () => {
  const artistNames = { alex: "Alex", bea: "Bea", cam: "Cam", dev: "Dev", eve: "Eve" };
  const artists = Object.keys(artistNames);
  const drawings = artists.map((id) => `drawing_room_${id}`);
  const drawing = "data:image/png;base64,AA==";
  const olderDrawing = "data:image/jpeg;base64,AA==";
  room = {
    gameType: "funnies",
    comicSource: "drawn",
    isJoinable: false,
    players: artists,
    funnies: {
      images: drawings,
      orders: { alex: drawings },
      responses: {},
      completedPlayers: artists.slice(1),
    },
  };
  getDocFromServer.mockImplementation(async ({ collection, id }) => ({
    data: () => collection === "funniesDrawings"
      ? { image: id === drawings[4] ? olderDrawing : drawing }
      : results.get(id),
  }));
  getListOfPlayersFromRoomId.mockResolvedValue(
    Object.entries(artistNames).map(([id, playerName]) => ({ id, playerName })),
  );

  const page = renderPlayer("alex", "/funnies-caption");
  const view = within(page.container);
  const textbox = await view.findByRole("textbox");
  expect((await view.findByRole("img", { name: "Player-drawn comic" })).getAttribute("src")).toBe(drawing);
  for (const [index, imageId] of drawings.entries()) {
    expect(view.getByRole("heading", { name: `Caption ${index + 1} of 5` })).toBeTruthy();
    fireEvent.change(textbox, { target: { value: `Punchline for ${imageId}` } });
    if (index < drawings.length - 1) fireEvent.click(view.getByRole("button", { name: "Next Comic" }));
  }
  fireEvent.click(view.getByRole("button", { name: "Submit Answers" }));
  await waitFor(() => expect(room.funnies.completedPlayers).toContain("alex"));
  expect(room.funnies.responses.alex[drawings[0]]).toBe(`Punchline for ${drawings[0]}`);

  page.unmount();
  room.funnies.presentation = { imageIndex: drawings.length, revealedCount: 1 };
  const winners = within(renderPlayer("alex", "/funnies-winners").container);
  const fifthComic = await winners.findByRole("img", { name: "Comic panel 5" });
  expect(fifthComic.getAttribute("src")).toBe(olderDrawing);
  expect((await winners.findByRole("img", { name: "Comic panel 1" })).getAttribute("src")).toBe(drawing);
  expect(winners.getByText(`Punchline for ${drawings[4]}`)).toBeTruthy();
  expect(results.get(room.funnies.resultsId).panels.map(({ imageId, artistName }) => [imageId, artistName]))
    .toEqual(artists.map((id, index) => [drawings[index], artistNames[id]]));
  expect(within(fifthComic.closest("figure")).getByText("Eve's drawing")).toBeTruthy();
  expect(getPlayerNameFromPlayerId).not.toHaveBeenCalled();
});

test("labels drawings in older shared results using their player IDs", async () => {
  results.set("000001", { panels: [
    { imageId: "drawing_room_bea", captions: [] },
    { imageId: "drawing_room_former", captions: [] },
  ] });
  getDocFromServer.mockImplementation(async ({ collection, id }) => ({
    data: () => collection === "funniesDrawings" ? { image: "data:image/png;base64,AA==" } : results.get(id),
  }));
  getPlayerNameFromPlayerId.mockImplementation(async (id) => id === "bea" ? "Bea" : undefined);

  const guest = within(renderPlayer(null, "/funnies-winners/000001").container);
  expect(await guest.findByText("Bea's drawing")).toBeTruthy();
  expect(guest.getByText("Unknown player's drawing")).toBeTruthy();
});

test("shows saved captions when a supplied comic has been removed", async () => {
  results.set("000001", { panels: [{
    imageId: "/comicstrips/retired-example.webp",
    captions: [{ playerId: "bea", playerName: "Bea", caption: "Saved punchline", votes: 1 }],
  }] });

  const guest = within(renderPlayer(null, "/funnies-winners/000001").container);
  expect(await guest.findByText("This comic is no longer available")).toBeTruthy();
  expect(guest.getByText("Saved punchline")).toBeTruthy();
});
