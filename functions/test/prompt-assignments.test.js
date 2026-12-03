const assert = require("node:assert/strict");
const { test } = require("node:test");
const { assignPrompts } = require("../lib/prompt-assignments");

test("assigns shared prompt IDs once across stand-alone prompts and groups", () => {
  const players = [
    { id: "a", role: "host" },
    { id: "b", role: "cohost" },
    { id: "c", role: "reporter" },
  ];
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
