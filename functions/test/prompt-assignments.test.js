const assert = require("node:assert/strict");
const { test } = require("node:test");
const { assignPrompts } = require("../lib/prompt-assignments");

const players = [
  { id: "a", role: "host" },
  { id: "b", role: "cohost" },
  { id: "c", role: "reporter" },
];

test("assigns shared prompt IDs once across stand-alone prompts and groups", () => {
  const lines = [{ speaker: "Host", content: "{!name} is known for {!hobby}." }];
  const prompts = [
    { groupId: "bio", subPrompts: [{ id: "name" }, { id: "hobby" }, { id: "name" }] },
    { id: "name" },
    { groupId: "interview", subPrompts: [{ id: "hobby" }, { id: "question" }] },
  ];

  const assignments = assignPrompts(lines, prompts, players);
  assert.deepEqual([...assignments.values()].flat().sort(), ["hobby", "name", "question"]);
  const [owner, bio] = [...assignments].find(([, ids]) => ids.includes("name"));
  assert.ok(bio.includes("hobby"));
  assert.ok(owner !== "a");
});

test("gives a follow-up to a different eligible writer even if they have more prompts", (t) => {
  t.mock.method(Math, "random", () => 0);
  const lines = [
    { speaker: "Host", content: "{!aside-1} {!aside-2}" },
    { speaker: "Cohost", content: "{!setup}" },
    { speaker: "Reporter", content: "{!setup} {!aside-1} {!aside-2} {!follow-up}" },
  ];
  const prompts = [
    { groupId: "asides", subPrompts: [{ id: "aside-1" }, { id: "aside-2" }] },
    { id: "setup" },
    { groupId: "follow-ups", subPrompts: [
      { id: "follow-up", description: "Build on {!setup}." },
      { id: "sign-off" },
    ] },
  ];

  const assignments = assignPrompts(lines, prompts, players);
  assert.deepEqual(assignments.get("a"), ["setup"]);
  assert.deepEqual(assignments.get("b"), ["aside-1", "aside-2", "follow-up", "sign-off"]);
});

test("considers dependencies when the follow-up appears before its setup", (t) => {
  t.mock.method(Math, "random", () => 0);
  const prompts = [
    { id: "follow-up", description: "Build on {!setup}." },
    { id: "extra" },
    { id: "setup" },
  ];
  const lines = [{ speaker: "Host", content: "{!extra}" }];
  const assignments = assignPrompts(lines, prompts, players.slice(0, 2));

  assert.deepEqual(assignments.get("a"), ["follow-up"]);
  assert.deepEqual(assignments.get("b"), ["extra", "setup"]);
});

test("prefers a different writer for a previous update shown in a context block", (t) => {
  t.mock.method(Math, "random", () => 0);
  const assignments = assignPrompts([], [
    { id: "aside" },
    { id: "setup" },
    { id: "follow-up", context: [{ label: "Latest update", promptId: "setup" }] },
  ], players.slice(0, 2));
  assert.deepEqual(assignments.get("a"), ["aside", "follow-up"]);
  assert.deepEqual(assignments.get("b"), ["setup"]);
});

test("allows one writer to handle both prompts when both other players read them", () => {
  const lines = [
    { speaker: "Host", content: "{!setup} {!follow-up}" },
    { speaker: "Cohost", content: "{!setup} {!follow-up}" },
  ];
  const prompts = [
    { id: "setup" },
    { id: "follow-up", description: "Build on {!setup}." },
  ];

  assert.deepEqual(assignPrompts(lines, prompts, players).get("c"), ["setup", "follow-up"]);
});
