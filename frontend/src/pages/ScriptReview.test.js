import { fireEvent, render, screen, within } from "@testing-library/react";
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
