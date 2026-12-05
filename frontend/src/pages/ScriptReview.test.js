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
