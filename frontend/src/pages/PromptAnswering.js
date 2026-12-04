import React, { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { roomsCollectionRef } from "../config/firebase";
import PlayersAndRoles from "../components/PlayersAndRoles";
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from "../utils/player-utils";
import { fillPromptPlaceholders, getPromptOwners, getSegments, hasPromptAnswer, savePromptAnswer } from "../utils/scripts-utils";

export default function PromptAnswering() {
  const [playerId] = useState(() => localStorage.getItem("playerId"));
  const [roomId, setRoomId] = useState("");
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState(null);
  const [segments, setSegments] = useState(null);
  const [loadError, setLoadError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    async function loadRound() {
      try {
        const [id, catalog] = await Promise.all([
          playerId && getRoomIdFromPlayerId(playerId),
          getSegments(),
        ]);
        if (!id || !catalog.length) throw new Error("Room or script not found");
        if (active) {
          setRoomId(id);
          setSegments(catalog);
        }
      } catch (error) {
        console.error("Could not open the round:", error);
        if (active) setLoadError("Could not load the round. Refresh to try again.");
      }
    }
    loadRound();
    return () => { active = false; };
  }, [playerId]);

  useEffect(() => {
    if (!roomId) return;

    function handleError(error) {
      console.error("Could not listen to the round:", error);
      setLoadError("Could not stay connected to the round. Refresh to try again.");
    }

    const stopRoom = onSnapshot(
      doc(roomsCollectionRef, roomId),
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.hasPendingWrites) return;
        if (snapshot.exists()) setRoom(snapshot.data());
        else if (!snapshot.metadata.fromCache) setLoadError("This room is no longer available.");
      },
      handleError,
    );
    const stopPlayers = subscribeToRoomPlayers(roomId, setPlayers, handleError);
    return () => {
      stopRoom();
      stopPlayers();
    };
  }, [roomId]);

  const selectedSegments = room?.segmentIds?.map(id => segments?.find(segment => segment.id === id));
  const hasScript = Boolean(selectedSegments?.length && selectedSegments.every(Boolean));
  const scriptPrompts = hasScript
    ? selectedSegments.flatMap(segment => segment.prompts.flatMap(prompt => prompt.subPrompts ?? [prompt]))
    : [];
  const promptsById = new Map(scriptPrompts.map(prompt => [prompt.id, prompt]));
  const hasAnswer = id => hasPromptAnswer(room?.responses, id);
  const player = players?.find(player => player.id === playerId);
  const owners = getPromptOwners(players ?? []);
  const unansweredPrompts = [...promptsById.values()].filter(({ id }) => !hasAnswer(id));
  const pendingPlayerIds = new Set(unansweredPrompts.map(({ id }) => owners.get(id)).filter(Boolean));
  const pendingPrompts = unansweredPrompts.filter(({ id }) => owners.get(id) === playerId);
  const availablePrompts = pendingPrompts.filter(prompt =>
    [...prompt.description.matchAll(/\{!([\w-]+)\}/g)].every(([, id]) => hasAnswer(id)),
  );
  const readyToRead = promptsById.size > 0 && unansweredPrompts.length === 0;

  useEffect(() => {
    if (!loadError && readyToRead) navigate("/teleprompter");
  }, [loadError, readyToRead, navigate]);

  let status = loadError;
  if (!status && selectedSegments?.length && !hasScript) {
    status = "Could not find part of the script. Refresh to try again.";
  }
  if (!status && (!hasScript || !player || !owners.size)) {
    status = "Getting your prompts ready…";
  }
  if (!status && availablePrompts.length === 0) {
    status = pendingPrompts.length
      ? "More prompts will appear after other answers come in."
      : "Your answers are in. Waiting for the rest of the room…";
  }

  return (
    <div className="page-frame space-y-6">
      <header className="space-y-2">
        <p className="section-label">The headline</p>
        <h1 className="page-title">{room?.headline || "Teleprompter prompts"}</h1>
      </header>
      <div className="grid gap-4">
        {status ? (
          <p className="panel text-muted" role="status">{status}</p>
        ) : (
          fillPromptPlaceholders(availablePrompts, room, players).map(prompt => (
            <PromptCard key={prompt.id} prompt={prompt} roomId={roomId} players={players} />
          ))
        )}
      </div>
      <PlayersAndRoles players={players} pendingPlayerIds={pendingPlayerIds} />
    </div>
  );
}

function PromptCard({ prompt, roomId, players }) {
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isPlayerChoice = prompt.type === "player";
  const answer = isPlayerChoice ? players.find(player => player.id === draft)?.id : draft.trim();

  async function submit(event) {
    event.preventDefault();
    if (!answer || saving) return;
    setError("");
    setSaving(true);
    try {
      await savePromptAnswer(doc(roomsCollectionRef, roomId), prompt.id, answer);
    } catch (error) {
      console.error("Could not submit answer:", error);
      setError("Could not save your answer. Try again.");
      setSaving(false);
    }
  }

  return (
    <form className="panel space-y-4" onSubmit={submit}>
      <label className="field">
        <span className="field-label whitespace-pre-line">{prompt.description}</span>
        {isPlayerChoice ? (
          <select className="input" value={draft} onChange={event => setDraft(event.target.value)} disabled={saving}>
            <option value="">Choose a player</option>
            {players.map(({ id, playerName }) => <option key={id} value={id}>{playerName || "Unnamed Player"}</option>)}
          </select>
        ) : (
          <textarea
            className="input"
            value={draft}
            onChange={event => setDraft(event.target.value)}
            readOnly={saving}
          />
        )}
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={!answer || saving}>
        {saving ? "Saving…" : "Submit answer"}
      </button>
    </form>
  );
}
