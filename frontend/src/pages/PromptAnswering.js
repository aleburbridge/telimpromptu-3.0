import React, { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { roomsCollectionRef } from "../config/firebase";
import PlayersAndRoles from "../components/PlayersAndRoles";
import PromptField from "../components/PromptField";
import SharedDrawingCanvas from "../components/SharedDrawingCanvas";
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from "../utils/player-utils";
import {
  fillPromptPlaceholders, getPromptOwners, getRoomScriptSegments, getScriptPromptsById,
  getSegments, hasPromptAnswer, savePromptAnswer,
} from "../utils/scripts-utils";

export default function PromptAnswering({ preview }) {
  const [playerId] = useState(() => preview?.playerId ?? localStorage.getItem("playerId"));
  const [roomId, setRoomId] = useState("");
  const [room, setRoom] = useState(preview?.room ?? null);
  const [players, setPlayers] = useState(preview?.players ?? null);
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (preview) return;
    let active = true;
    async function loadRound() {
      try {
        const id = playerId && await getRoomIdFromPlayerId(playerId);
        if (!id) throw new Error("Room not found");
        if (active) setRoomId(id);
      } catch (error) {
        console.error("Could not open the round:", error);
        if (active) setLoadError("Could not load the round. Refresh to try again");
      }
    }
    loadRound();
    return () => { active = false; };
  }, [preview, playerId]);

  useEffect(() => {
    if (!roomId) return;

    function handleError(error) {
      console.error("Could not listen to the round:", error);
      setLoadError("Could not stay connected to the round. Refresh to try again");
    }

    const stopRoom = onSnapshot(
      doc(roomsCollectionRef, roomId),
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.hasPendingWrites) return;
        if (snapshot.exists()) setRoom(snapshot.data());
        else if (!snapshot.metadata.fromCache) setLoadError("This room is no longer available");
      },
      handleError,
    );
    const stopPlayers = subscribeToRoomPlayers(roomId, setPlayers, handleError);
    return () => {
      stopRoom();
      stopPlayers();
    };
  }, [roomId]);

  const needsLegacyCatalog = Boolean(room?.segmentIds?.length && !getRoomScriptSegments(room));
  useEffect(() => {
    if (!needsLegacyCatalog || catalog) return;
    let active = true;
    getSegments().then(segments => {
      if (active) setCatalog(new Map(segments.map(segment => [segment.id, segment])));
    }).catch(error => {
      console.error("Could not load the legacy script:", error);
      if (active) setLoadError("Could not load the round. Refresh to try again");
    });
    return () => { active = false; };
  }, [needsLegacyCatalog, catalog]);

  const selectedSegments = getRoomScriptSegments(room, catalog);
  const promptsById = getScriptPromptsById(selectedSegments ?? []);
  const hasAnswer = id => hasPromptAnswer(room?.responses, id);
  const player = players?.find(player => player.id === playerId);
  const owners = getPromptOwners(players ?? []);
  const unansweredPrompts = [...promptsById.values()].filter(({ id }) => !hasAnswer(id));
  const pendingPlayerIds = new Set(unansweredPrompts.map(({ id }) => owners.get(id)).filter(Boolean));
  const pendingPrompts = unansweredPrompts.filter(({ id }) => owners.get(id) === playerId);
  const availablePrompts = pendingPrompts.filter(prompt =>
    [...prompt.description.matchAll(/\{!([\w-]+)\}/g)].every(([, id]) => hasAnswer(id)),
  );
  const waitingForAnswers = player && !loadError && availablePrompts.length === 0 &&
    [...pendingPlayerIds].some(id => id !== playerId);
  const readyToRead = promptsById.size > 0 && unansweredPrompts.length === 0;

  useEffect(() => {
    if (!preview && !loadError && readyToRead) navigate("/teleprompter");
  }, [loadError, readyToRead, navigate, preview]);

  function answerPrompt(id, answer) {
    if (!preview) return savePromptAnswer(doc(roomsCollectionRef, roomId), id, answer);
    const responses = { ...room.responses, [id]: answer };
    setRoom({ ...room, responses });
    if ([...promptsById.keys()].every(promptId => hasPromptAnswer(responses, promptId))) preview.onComplete();
  }

  let status = loadError;
  if (!status && needsLegacyCatalog && catalog && !selectedSegments) {
    status = "Could not find part of the script. Refresh to try again";
  }
  if (!status && (!selectedSegments || !player || !owners.size)) {
    status = "Getting your prompts ready…";
  }
  if (!status && availablePrompts.length === 0) {
    status = pendingPrompts.length
      ? "More prompts will appear after other answers come in"
      : "Your answers are in. Waiting for the rest of the room…";
  }

  return (
    <div className="page-frame space-y-6">
      <h1 className="page-title">{room?.headline || "Teleprompter prompts"}</h1>
      <div className="grid gap-4">
        {status ? (
          <p className="panel text-muted" role="status">{status}</p>
        ) : (
          fillPromptPlaceholders(availablePrompts, room, players).map(prompt => (
            <PromptCard key={prompt.id} prompt={prompt} players={players} onSubmit={answerPrompt} />
          ))
        )}
      </div>
      <PlayersAndRoles players={players} pendingPlayerIds={pendingPlayerIds} />
      {waitingForAnswers && <SharedDrawingCanvas roomId={roomId} preview={preview} />}
    </div>
  );
}

function PromptCard({ prompt, players, onSubmit }) {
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
      await onSubmit(prompt.id, answer);
    } catch (error) {
      console.error("Could not submit answer:", error);
      setError("Could not save your answer. Try again");
      setSaving(false);
    }
  }

  return (
    <form className="panel space-y-4" onSubmit={submit}>
      <PromptField prompt={prompt} players={players} value={draft} onChange={setDraft} readOnly={saving} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={!answer || saving}>
        {saving ? "Saving…" : "Submit answer"}
      </button>
    </form>
  );
}
