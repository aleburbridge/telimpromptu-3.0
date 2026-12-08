const assert = require("node:assert/strict");
const { test } = require("node:test");
const { currentSegments, segments } = require("../lib/segments");
const { selectSegments } = require("../lib/segment-selection");
const { awardsGuestRoles, castAwardsShow } = require("../lib/awards-show");

const isMomScene = ({ lines }) => lines.some(({ speaker }) => speaker === "mother");

test("adds about half as many words to expanded segments and keeps older room IDs", () => {
  const count = ({ lines }) =>
    lines.reduce((total, { content }) => total + content.trim().split(/\s+/).length, 0);

  const activeById = new Map(currentSegments.map(segment => [segment.id, segment]));
  for (const original of segments) {
    if (activeById.has(original.id)) continue;
    const updated = activeById.get(original.id + "-v2");
    assert.ok(updated, original.id);
    assert.ok(Math.abs(count(updated) - 1.5 * count(original)) <= 1, updated.id);
  }
});

test("casts one Mom scene at most, with a single player-choice prompt", t => {
  const random = t.mock.method(Math, "random", () => 0);
  const anchors = ["host", "cohost"];

  for (const draw of [0, 0.5, 0.99]) {
    random.mock.mockImplementation(() => draw);
    for (const topic of ["crime", "sports", "politics", "other"]) {
      const script = selectSegments(topic, [...anchors, "mother", "mother", "guestexpert"]);
      assert.equal(script[0].tag, "introduction");
      assert.equal(script.at(-1).tag, "closing");
      assert.equal(script.filter(isMomScene).length, 1);
      assert.equal(isMomScene(script.at(-1)), draw === 0.99);
      assert.deepEqual(
        script.flatMap(({ prompts }) => prompts).filter(prompt => prompt.type === "player"),
        [{ id: "whose-mom", description: "Whose mom is calling?", type: "player" }],
      );
      assert.ok(script.some(({ lines }) => lines.some(({ speaker }) => speaker === "guestexpert")));
      assert.ok(!selectSegments(topic, [...anchors, "guestexpert"]).some(isMomScene));
    }
  }
});

test("puts a weather story on air for either weather guest", () => {
  const anchors = ["host", "cohost"];
  const scenes = [
    ["meteorologist", "weather-forecast"],
    ["stormchaser", "weather-storm-chase"],
  ];
  for (const [role, id] of scenes) {
    const weather = selectSegments("Weather", [...anchors, role]);
    assert.deepEqual(weather.slice(1, -1).map(segment => segment.id), [id]);
    assert.ok(!selectSegments("Sports", [...anchors, role]).some(segment => segment.id === id));
  }
  const weather = selectSegments("Weather", [...anchors, ...scenes.map(([role]) => role)]);
  assert.deepEqual(weather.slice(1, -1).map(segment => segment.id), scenes.map(([, id]) => id));
});

test("casts every awards show placement and gives all players a turn for three to eight players", () => {
  const cast = ["host", "cohost", ...awardsGuestRoles];
  const podium = ["bronze", "silver", "gold"];
  for (let size = 3; size <= cast.length; size++) {
    const roles = cast.slice(0, size);
    const script = castAwardsShow(selectSegments("Awards Show", roles), roles);
    assert.deepEqual(script.map(({ id }) => id), [
      "awards-opening", "awards-third-place", "awards-second-place", "awards-first-place", "awards-closing",
    ]);
    assert.deepEqual(new Set(script.flatMap(({ lines }) => lines.map(({ speaker }) => speaker.toLowerCase()))), new Set(roles));
    for (const [index, segment] of script.slice(1, -1).entries()) {
      const finisher = segment.lines.find(({ content }) => content.startsWith("[As the "));
      assert.equal(finisher?.speaker, podium[index % Math.min(size - 2, podium.length)]);
    }
  }
  assert.ok(!selectSegments("Other", cast).some(({ id }) => id.startsWith("awards-")));
});
