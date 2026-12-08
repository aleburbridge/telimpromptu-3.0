const assert = require("node:assert/strict");
const { test } = require("node:test");
const { currentSegments, segments } = require("../lib/segments");
const { linkStoryUpdates, selectSegments } = require("../lib/segment-selection");
const { awardsGuestRoles, castAwardsShow } = require("../lib/awards-show");

const isMomScene = ({ lines }) => lines.some(({ speaker }) => speaker === "mother");
const momStoryId = "crime-mother-v3";
const momCallbackId = "closing-mom-callback-v3";

test("serves older room scripts by ID and uses new IDs for every rewritten segment", () => {
  const byId = new Map(segments.map(segment => [segment.id, segment]));
  assert.equal(byId.size, segments.length);
  const activeIds = new Set(currentSegments.map(({ id }) => id));
  for (const { id } of currentSegments) {
    assert.match(id, /-v3$/);
    if (id === momCallbackId) continue;
    const originalId = id.replace(/-v3$/, "");
    assert.ok(byId.has(originalId), originalId);
    assert.ok(!activeIds.has(originalId), originalId);
    if (originalId !== "intro-host-opinion" && !/^(weather|awards)-/.test(originalId)) {
      assert.ok(byId.has(originalId + "-v2"), originalId);
    }
  }
  assert.match(byId.get("awards-opening").lines[1].content, /envelopes/);
});

test("each interview and closing sees the last guest update in the actual running order", () => {
  const selected = selectSegments("Weather", ["host", "cohost", "stormchaser", "meteorologist"]);
  const linked = linkStoryUpdates(selected);
  const latest = ({ continuity, prompts }) => prompts.find(({ id }) => id === continuity.followUpId)
    .context.filter(({ label }) => label === "Latest update").map(({ promptId }) => promptId);

  assert.deepEqual(linked.slice(1).map(latest), [[], ["weather-storm-chase-update"], ["weather-forecast-update"]]);
  const closingHistory = linked.at(-1).prompts.find(({ context }) => context).context.filter(({ earlier }) => earlier);
  assert.deepEqual(closingHistory, [{ label: "Live from the Storm Chase", promptId: "weather-storm-chase-update", earlier: true }]);
  assert.deepEqual(linkStoryUpdates([selected[0], selected[2], selected[3]]).slice(1).map(latest),
    [[], ["weather-forecast-update"]]);
  assert.deepEqual(latest(linkStoryUpdates([selected[0], selected[3]])[1]), []);
  assert.deepEqual(selected.slice(1).map(latest), [[], [], []]);
  assert.equal(linked[2].prompts[0].context.length, 1, "interview questions can be drafted in parallel");
});

test("casts Mom twice only for the callback and asks whose mom is calling once", t => {
  const random = t.mock.method(Math, "random", () => 0);
  const anchors = ["host", "cohost"];

  for (const draw of [0, 0.3, 0.6, 0.99]) {
    random.mock.mockImplementation(() => draw);
    for (const topic of ["crime", "sports", "politics", "other"]) {
      const script = selectSegments(topic, [...anchors, "mother", "mother", "guestexpert"]);
      assert.equal(script[0].tag, "introduction");
      assert.equal(script.at(-1).tag, "closing");
      assert.equal(script.filter(isMomScene).length, draw === 0.99 ? 2 : 1);
      assert.equal(isMomScene(script.at(-1)), draw >= 0.6);
      if (draw === 0.99) {
        assert.equal(script.at(-1).id, momCallbackId);
        assert.ok(script.slice(1, -1).some(({ id }) => id === momStoryId));
      }
      assert.deepEqual(
        script.flatMap(({ prompts }) => prompts).filter(prompt => prompt.type === "player"),
        [{ id: "whose-mom", description: "Whose mom is calling?", type: "player" }],
      );
      assert.ok(script.some(({ lines }) => lines.some(({ speaker }) => speaker === "guestexpert")));
      assert.ok(!selectSegments(topic, [...anchors, "guestexpert"]).some(isMomScene));
    }
  }
});

test("the callback follows up on Mom's first call with another guest in between", t => {
  t.mock.method(Math, "random", () => 0.99);
  const script = linkStoryUpdates(selectSegments("other", ["host", "cohost", "mother", "fieldreporter"]));
  assert.deepEqual(script.slice(1).map(({ id }) => id), [momStoryId, "fieldreporter-1-v3", momCallbackId]);
  const [{ context: question }, { context: update }, { context: reminder }] = script.at(-1).prompts;
  assert.deepEqual(question.map(({ promptId }) => promptId), ["crime-mother-question", "crime-mother-update"]);
  assert.deepEqual(update.map(({ promptId }) => promptId), ["crime-mother-update", "broadcast-mom-callback-question"]);
  assert.deepEqual(reminder.map(({ promptId }) => promptId), ["crime-mother-update", "broadcast-mom-callback-update", "whose-mom"]);
});

test("puts a weather story on air for either weather guest", () => {
  const anchors = ["host", "cohost"];
  const scenes = [
    ["meteorologist", "weather-forecast-v3"],
    ["stormchaser", "weather-storm-chase-v3"],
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
      "awards-opening-v3", "awards-third-place-v3", "awards-second-place-v3", "awards-first-place-v3", "awards-closing-v3",
    ]);
    assert.deepEqual(new Set(script.flatMap(({ lines }) => lines.map(({ speaker }) => speaker.toLowerCase()))), new Set(roles));
    for (const [index, segment] of script.slice(1, -1).entries()) {
      const finisher = segment.lines.find(({ content }) => content.startsWith("[As the "));
      assert.equal(finisher?.speaker, podium[index % Math.min(size - 2, podium.length)]);
    }
  }
  assert.ok(!selectSegments("Other", cast).some(({ id }) => id.startsWith("awards-")));
});
