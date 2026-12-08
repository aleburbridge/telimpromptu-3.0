import { fireEvent, render, screen, within } from "@testing-library/react";
import { webcrypto } from "crypto";
import axios from "../config/axios";
import ScriptReview from "./ScriptReview";

jest.mock("../config/axios", () => ({ get: jest.fn() }));
jest.mock("../config/firebase", () => ({}));
jest.mock("../utils/room-utils", () => ({}));

test("clicking white dialogue opens its inline editor and saves the script template", async () => {
  const original = "Good evening. {@host} says {!answer}";
  const revised = "Good evening! {@host} says {!answer}";
  const intro = {
    id: "intro",
    name: "News opening",
    lines: [
      { speaker: "Host", content: original },
      { speaker: "Host", content: "{!answer}" },
    ],
    prompts: [{ id: "answer", description: "What's the news?" }],
    speakers: ["Host"],
  };
  const closing = {
    id: "closing",
    name: "News closing",
    lines: [{ speaker: "Host", content: "Good night." }],
    prompts: [],
    speakers: ["Host"],
  };
  const review = {
    topic: "other",
    players: [{ id: "host", role: "host", playerName: "Morgan" }],
    responses: { answer: "A sample reply." },
    segments: [intro, closing],
    options: { introductions: [intro], stories: [], nextStory: [], closings: [closing] },
  };
  axios.get.mockResolvedValue({ data: review });
  const previousFetch = global.fetch;
  global.fetch = jest.fn(async (url, { method }) => {
    if (method === "POST") intro.lines[0].content = revised;
    return { ok: true };
  });

  try {
    render(<ScriptReview />);
    await screen.findByRole("combobox", { name: "Opening", exact: true });
    const preview = within(screen.getByRole("region", { name: "Scrollable teleprompter script" }));
    expect(preview.queryByRole("button", { name: "Good evening.", exact: true })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Unlock editing", exact: true }));
    fireEvent.change(screen.getByLabelText("Script editor key"), { target: { value: "test-key" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock", exact: true }));
    const segmentTitle = await preview.findByRole("button", { name: intro.name, exact: true });
    expect(preview.queryByText("Edit segment name", { exact: true })).toBeNull();
    fireEvent.click(segmentTitle);
    expect(preview.getByRole("textbox", { name: "Segment name", exact: true }).value).toBe(intro.name);
    fireEvent.click(preview.getByRole("button", { name: "Cancel", exact: true }));

    const dialogue = await preview.findByRole("button", { name: "Good evening.", exact: true });
    expect(preview.queryByText("Edit line", { exact: true })).toBeNull();
    fireEvent.click(preview.getByRole("button", { name: "Edit script line", exact: true }));
    expect(preview.getByRole("textbox", { name: "Script line", exact: true }).value).toBe("{!answer}");
    fireEvent.click(preview.getByRole("button", { name: "Cancel", exact: true }));
    fireEvent.click(dialogue);

    const input = preview.getByRole("textbox", { name: "Script line", exact: true });
    expect(input.value).toBe(original);
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: revised } });
    fireEvent.click(preview.getByRole("button", { name: "Save", exact: true }));

    await preview.findByRole("button", { name: "Good evening!", exact: true });
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({
      topic: "other",
      segmentIds: ["intro", "closing"],
      edits: [{ field: "line", segmentId: "intro", key: "0", before: original, value: revised }],
    });
  } finally {
    global.fetch = previousFetch;
  }
});

test("saves added, removed, and renamed parts of an unlocked segment", async () => {
  const intro = {
    id: "intro", name: "News opening", speakers: ["Host"], partsRevision: "opening-revision",
    lines: [{ speaker: "Host", content: "Good evening." }, { speaker: "Host", content: "{!old}" }],
    prompts: [{ id: "old", description: "Share the news." }, { id: "detail", description: "Add a detail." }],
  };
  const closing = { id: "closing", name: "News closing", lines: [], prompts: [] };
  const responses = { old: "Old answer", detail: "A detail" };
  axios.get.mockResolvedValue({ data: {
    topic: "other", players: [{ id: "host", role: "host", playerName: "Morgan" }], responses,
    segments: [intro, closing], options: { introductions: [intro], stories: [], nextStory: [], closings: [closing] },
  } });
  const previousFetch = global.fetch;
  const previousCrypto = global.crypto;
  global.crypto = webcrypto;
  global.fetch = jest.fn(async (url, { method, body }) => {
    if (method === "POST") {
      const [editParts] = JSON.parse(body).edits;
      Object.assign(intro, editParts.value);
      responses[intro.prompts.at(-1).id] = "Sample answer";
    }
    return { ok: true };
  });

  try {
    render(<ScriptReview />);
    await screen.findByRole("heading", { name: "Opening News opening" });
    expect(screen.queryByRole("button", { name: "Edit parts for News opening" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Unlock editing" }));
    fireEvent.change(screen.getByLabelText("Script editor key"), { target: { value: "test-key" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock", exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit parts for News opening" }));

    const form = within(screen.getByRole("form", { name: "Edit parts for News opening" }));
    fireEvent.change(within(form.getByRole("group", { name: "Line 1" })).getByLabelText("Name (optional)"), {
      target: { value: "Greeting" },
    });
    fireEvent.change(within(form.getByRole("group", { name: "Prompt 2" })).getByLabelText("Name (optional)"), {
      target: { value: "Extra detail" },
    });
    fireEvent.click(within(form.getByRole("group", { name: "Line 2" })).getByRole("button", { name: "Delete line" }));
    fireEvent.click(within(form.getByRole("group", { name: "Prompt 1" })).getByRole("button", { name: "Delete prompt" }));
    fireEvent.click(form.getByRole("button", { name: "Add prompt" }));
    const prompt = within(form.getByRole("group", { name: "Prompt 2" }));
    const token = prompt.getByText(/^\{!intro-part-/).textContent;
    fireEvent.change(prompt.getByLabelText("Prompt for players"), { target: { value: "What just happened?" } });
    fireEvent.click(form.getByRole("button", { name: "Add line" }));
    fireEvent.change(within(form.getByRole("group", { name: "Line 2" })).getByLabelText("Dialogue"), {
      target: { value: `Breaking news: ${token}` },
    });
    fireEvent.click(form.getByRole("button", { name: "Save changes" }));

    await screen.findByRole("button", { name: "Sample answer" });
    expect(screen.queryByText("Old answer")).toBeNull();
    expect(JSON.parse(global.fetch.mock.calls[1][1].body).edits).toEqual([
      { field: "parts", segmentId: "intro", before: "opening-revision", value: {
        lines: [{ speaker: "Host", content: "Good evening.", name: "Greeting" }, { speaker: "Host", content: `Breaking news: ${token}` }],
        prompts: [{ id: "detail", description: "Add a detail.", name: "Extra detail" },
          { id: token.slice(2, -1), description: "What just happened?" }],
      } },
    ]);
  } finally {
    global.fetch = previousFetch;
    global.crypto = previousCrypto;
  }
});

test("completes names and usable prompt placeholders in the hint editor", async () => {
  const setup = { id: "setup", description: "Give the opening fact." };
  const previous = { id: "previous-update", description: "Give an update." };
  const target = {
    id: "target", description: "Write the closing line.",
    context: [{ label: "Opening fact", promptId: setup.id }, { label: "Latest update", promptId: previous.id }],
  };
  const opening = { id: "intro", name: "Opening", lines: [], prompts: [setup] };
  const story = { id: "story", name: "Story", lines: [], prompts: [previous], continuity: { updateId: previous.id } };
  const closing = {
    id: "closing", name: "Closing", speakers: ["Host", "Cohost"],
    lines: [{ speaker: "Host", content: "{!target}" }],
    prompts: [
      target,
      { id: "local-detail", description: "A local detail." },
      { id: "reaction", description: "React to {!target}." },
      { id: "follow-up", description: "Follow up.", context: [{ label: "Reaction", promptId: "reaction" }] },
    ],
  };
  const review = {
    topic: "other",
    players: [
      { id: "host", role: "host", playerName: "Morgan", lastName: "Chen" },
      { id: "cohost", role: "cohost", playerName: "Riley" },
      { id: "reporter", role: "reporter", playerName: "Ellis" },
    ],
    responses: { target: "That's the latest.", setup: "The bell is missing.", "previous-update": "There's a clue." },
    segments: [opening, story, closing],
    options: { introductions: [opening], stories: [[story]], nextStory: [], closings: [closing] },
  };
  axios.get.mockResolvedValue({ data: review });
  const previousFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true }));

  try {
    render(<ScriptReview />);
    await screen.findByRole("button", { name: "That's the latest." });
    fireEvent.click(screen.getByRole("button", { name: "Unlock editing" }));
    fireEvent.change(screen.getByLabelText("Script editor key"), { target: { value: "test-key" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock", exact: true }));
    await screen.findByText("Editing enabled");

    const dialog = document.getElementById("script-review-prompt");
    dialog.showModal = () => dialog.setAttribute("open", "");
    dialog.close = jest.fn();
    fireEvent.click(screen.getByRole("button", { name: "That's the latest." }));

    const hint = screen.getByRole("textbox", { name: "Prompt hint" });
    const type = (value, caret = value.length) => fireEvent.change(hint, {
      target: { value, selectionStart: caret, selectionEnd: caret },
    });
    const list = () => within(screen.getByRole("listbox", { name: "Placeholders" }));
    type("Ask {");
    expect(list().getByRole("option", { name: /\{@host\}/ })).toBeTruthy();
    expect(list().getByRole("option", { name: /\{!setup\}/ })).toBeTruthy();

    type("Ask {@");
    expect(list().getByRole("option", { name: /\{@cohost\}/ })).toBeTruthy();
    expect(list().queryByRole("option", { name: /reporter|\{!setup\}/ })).toBeNull();
    fireEvent.keyDown(hint, { key: "ArrowDown" });
    expect(list().getByRole("option", { selected: true }).textContent).toBe("{@host-lastname}Chen");
    fireEvent.keyDown(hint, { key: "Enter" });
    expect(hint.value).toBe("Ask {@host-lastname}");
    expect(document.activeElement).toBe(hint);
    expect(hint.selectionStart).toBe(hint.value.length);

    type("Ask {@host-lastname} about {#");
    expect(list().getByRole("option", { name: /\{!local-detail\}/ })).toBeTruthy();
    expect(list().getByRole("option", { name: /\{#headline\}/ })).toBeTruthy();
    expect(list().queryByRole("option", { name: /\{[!@](target|reaction|follow-up|previous-update|host)\}/ })).toBeNull();
    expect(fireEvent.keyDown(hint, { key: "Escape" })).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();

    const before = "Ask {@host-lastname} about {#set";
    type(`${before}up} on air.`, before.length);
    fireEvent.click(list().getByRole("option", { name: /\{!setup\}/ }));
    const value = "Ask {@host-lastname} about {!setup} on air.";
    expect(hint.value).toBe(value);
    expect(hint.selectionStart).toBe(value.indexOf(" on air"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await screen.findByText("Saved for future broadcasts");
    expect(JSON.parse(global.fetch.mock.calls[1][1].body).edits).toEqual([
      { field: "hint", key: target.id, segmentId: closing.id, before: target.description, value },
    ]);
  } finally {
    global.fetch = previousFetch;
  }
});

test("creates and restores a segment draft without the editor key or a working review API", async () => {
  axios.get.mockRejectedValue(new Error("Offline"));
  localStorage.clear();
  const { unmount } = render(<ScriptReview />);
  await screen.findByText("Could not load the script review");
  fireEvent.click(screen.getByRole("button", { name: "Create a segment" }));
  fireEvent.change(screen.getByLabelText("Segment name"), { target: { value: "The Umbrella Report" } });
  fireEvent.change(screen.getByLabelText("Segment type"), { target: { value: "closing" } });
  const example = "I’m {@name}, and tonight we’re covering {#topic}.";
  expect(screen.getByLabelText("Segment topic").value).toBe("other");
  expect(screen.getByText(example)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Segment topic"), { target: { value: "weather" } });
  fireEvent.change(screen.getByLabelText("Speaker"), { target: { value: "Jamie" } });
  fireEvent.change(screen.getByLabelText("Dialogue"), { target: { value: `${example} Take {!answer-1} with you.` } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  expect(screen.getByText(/Unknown placeholder/)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Add prompt" }));
  fireEvent.change(screen.getByLabelText("Prompt for players"), { target: { value: "What should viewers bring?" } });
  fireEvent.change(screen.getByLabelText("Sample answer (optional)"), { target: { value: "a titanium umbrella" } });
  fireEvent.click(screen.getByRole("button", { name: "Add line" }));
  const secondLine = within(screen.getByRole("group", { name: "Line 2" }));
  fireEvent.change(secondLine.getByLabelText("Speaker"), { target: { value: "Meteorologist" } });
  fireEvent.change(secondLine.getByLabelText("Dialogue"), { target: { value: "Good night!" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

  const draftOption = screen.getByRole("option", { name: "The Umbrella Report" });
  expect(draftOption.selected).toBe(true);
  expect(screen.getByRole("heading", { name: "Closing The Umbrella Report" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "a titanium umbrella" })).toBeTruthy();
  expect(screen.getByText("Meteorologist:")).toBeTruthy();
  expect(screen.getByText(/I’m Jamie, and tonight we’re covering Weather\./)).toBeTruthy();

  const draftId = draftOption.value;
  unmount();
  render(<ScriptReview />);
  await screen.findByText("Could not load the script review");
  fireEvent.change(screen.getByLabelText("Segment drafts"), { target: { value: draftId } });
  fireEvent.click(screen.getByRole("button", { name: "Edit draft" }));
  expect(screen.getByLabelText("Segment topic").value).toBe("weather");
  fireEvent.change(screen.getByLabelText("Segment topic"), { target: { value: "any" } });
  fireEvent.change(screen.getByLabelText("Segment name"), { target: { value: "Revised Umbrella Report" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  expect(screen.getByRole("option", { name: "Revised Umbrella Report" }).value).toBe(draftId);
  expect(screen.queryByRole("option", { name: "The Umbrella Report" })).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Topic", exact: true }), { target: { value: "politics" } });
  await screen.findByText("Could not load the script review");
  fireEvent.change(screen.getByLabelText("Segment drafts"), { target: { value: draftId } });
  expect(screen.getByText(/I’m Jamie, and tonight we’re covering Politics\./)).toBeTruthy();
  localStorage.clear();
});
