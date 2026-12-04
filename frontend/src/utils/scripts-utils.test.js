import { fillPromptPlaceholders, getPromptOwners, renderTeleprompterDialogue } from "./scripts-utils";

jest.mock("../config/firebase", () => ({}));
jest.mock("../config/axios", () => ({}));
jest.mock("./room-utils", () => ({}));

test("only one player owns a duplicate prompt in an older room", () => {
  const players = [
    { id: "b", prompts: ["shared", "b-only"] },
    { id: "a", prompts: ["a-only", "shared", "shared"] },
    { id: "c" },
  ];
  const expected = new Map([["shared", "a"], ["a-only", "a"], ["b-only", "b"]]);

  expect(getPromptOwners(players)).toEqual(expected);
  expect(getPromptOwners([...players].reverse())).toEqual(expected);
});

test("keeps one ending when a player supplies punctuation next to a scripted mark", () => {
  const lines = [
    { content: "{!reaction}! Hang on." },
    { content: "{!question}?" },
    { content: "Tonight's story: {#headline}." },
    { content: "After all, {!statistic}." },
    { content: "I heard {!quote}." },
  ];
  const room = {
    headline: "Did someone move the stadium?",
    responses: {
      reaction: "Kachow!",
      question: "Did the bench move.",
      statistic: "that happened once before",
      quote: "mom say “Hush!”",
    },
  };

  expect(fillPromptPlaceholders(lines, room, []).map(line => line.content)).toEqual([
    "Kachow! Hang on.",
    "Did the bench move?",
    "Tonight's story: Did someone move the stadium?",
    "After all, that happened once before.",
    "I heard mom say “Hush!”",
  ]);
});

test("uses the same punctuation in follow-up prompts and leaves answer tokens intact", () => {
  const prompts = [
    { description: "The anchor asks “{!question}?”\n\nAnswer in one sentence." },
    { description: "{!example} and {!example}. {!unanswered}?" },
  ];
  const room = { responses: { question: "Was it Tuesday?", example: "literal $& or {@host}" } };
  expect(fillPromptPlaceholders(prompts, room, []).map(prompt => prompt.description)).toEqual([
    "The anchor asks “Was it Tuesday?”\n\nAnswer in one sentence.",
    "literal $& or {@host} and literal $& or {@host}. {!unanswered}?",
  ]);
});

test("the selected player greets their own mom and the other speakers keep their lines", () => {
  const players = [
    { id: "a", role: "host", playerName: "Alex" },
    { id: "b", role: "mother", playerName: "Beka" },
    { id: "c", role: "guest", playerName: "Alex" },
  ];
  const segments = [{ lines: [
    { speaker: "mother", content: "Hello, {!whose-mom}." },
    { speaker: "Host", content: "Welcome to the show." },
    { speaker: "mother", content: "Are you on the air?" },
    { speaker: "mother-child", content: "Everybody can hear you." },
  ] }];

  expect(renderTeleprompterDialogue(segments, { responses: { "whose-mom": "c" } }, players)).toEqual([
    { speaker: "Beka", content: "Hello, Alex." },
    { speaker: "Alex", content: "Welcome to the show." },
    { speaker: "Beka", content: "Are you on the air?" },
    { speaker: "Alex", content: "Hi, Mom! Everybody can hear you." },
  ]);
  const hostLines = renderTeleprompterDialogue(segments, { responses: { "whose-mom": "a" } }, players);
  expect(hostLines[1].content).toBe("Hi, Mom! Welcome to the show.");
  expect(hostLines[3].content).toBe("Everybody can hear you.");
});

test("review marks only the interpolated answers and preserves live dialogue", () => {
  const room = {
    headline: "Breaking news",
    responses: { "whose-mom": "host", question: "Was that your jacket." },
  };
  const players = [{ id: "host", role: "host", playerName: "Morgan" }];
  const segments = [{ lines: [
    { speaker: "mother", content: "Hello, {!whose-mom}." },
    { speaker: "mother-child", content: "[Whisper.] {@host} reports {#headline}. {!question}?" },
  ] }];
  const live = renderTeleprompterDialogue(segments, room, players);
  const review = renderTeleprompterDialogue(segments, room, players, { includePromptResponses: true });

  expect(review.map(({ parts, ...line }) => {
    expect(parts.map(({ text }) => text).join("")).toBe(line.content);
    return line;
  })).toEqual(live);
  expect(review.flatMap(({ parts }) => parts.filter(part => part.isResponse).map(part => part.text)))
    .toEqual(["Morgan", "Was that your jacket"]);
});
