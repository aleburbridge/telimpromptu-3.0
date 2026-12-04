const assert = require("node:assert/strict");
const { test } = require("node:test");
const { currentSegments } = require("../lib/segments");
const { createScriptReview } = require("../lib/script-review");

const opening = "intro-2-v2";
const closing = "closing-1-v2";
const momStory = "crime-mother-v2";
const momClosing = "closing-mother-v2";
const story = "fieldreporter-1-v2";
const optionIds = options => options.map(({ id }) => id);

test("every active segment has a descriptive name and sample responses for its prompts", () => {
  const names = new Set();
  for (const segment of currentSegments) {
    const ids = [opening, closing];
    if (segment.tag === "introduction") ids[0] = segment.id;
    else if (segment.tag === "closing") ids[1] = segment.id;
    else ids.splice(1, 0, segment.id);
    const topic = segment.topic === "any" ? "other" : segment.topic;
    const review = createScriptReview(topic, ids);

    const entry = review.segments.find(({ id }) => id === segment.id);
    assert.ok(entry?.name && !names.has(entry.name), segment.id);
    names.add(entry.name);

    for (const { id } of segment.prompts.flatMap(prompt => prompt.subPrompts ?? [prompt])) {
      assert.ok(review.responses[id]?.trim(), segment.id + "/" + id);
    }
    for (const { content } of entry.lines) {
      for (const [, kind, id] of content.matchAll(/\{([!@#])([\w-]+)\}/g)) {
        if (kind === "!") assert.ok(review.responses[id]?.trim(), segment.id + "/" + id);
        if (kind === "@") {
          const role = id.replace(/-lastname$/, "");
          const player = review.players.find(player => player.role === role);
          assert.ok(id === role ? player?.playerName : player?.lastName, segment.id + "/" + id);
        }
        if (kind === "#") assert.ok(review[id], segment.id + "/" + id);
      }
    }
  }
});

test("review options obey the live Mom rule in either direction", () => {
  const withMomStory = createScriptReview("other", [opening, momStory, story, closing]);
  assert.ok(!optionIds(withMomStory.options.closings).includes(momClosing));
  assert.ok(!optionIds(withMomStory.options.stories[1]).includes(momStory));
  assert.ok(!optionIds(withMomStory.options.nextStory).includes(momStory));

  const withMomClosing = createScriptReview("other", [opening, momStory, story, momClosing]);
  assert.deepEqual(optionIds(withMomClosing.segments), [opening, story, momClosing]);
  assert.ok(!optionIds(withMomClosing.options.stories[0]).includes(momStory));
  assert.ok(!optionIds(withMomClosing.options.nextStory).includes(momStory));

  const withoutMom = createScriptReview("other", [opening, story, closing]);
  assert.ok(optionIds(withoutMom.options.nextStory).includes(momStory));
  assert.ok(optionIds(withoutMom.options.closings).includes(momClosing));
});

test("an earlier story can replace a later story's guest slot", () => {
  const expert = "guestexpert-1-v2";
  const alternate = "guestexpert-2-v2";
  const before = createScriptReview("other", [opening, story, expert, closing]);
  assert.ok(optionIds(before.options.stories[0]).includes(alternate));

  const after = createScriptReview("other", [opening, alternate, expert, closing]);
  assert.deepEqual(optionIds(after.segments), [opening, alternate, closing]);
  assert.ok(!optionIds(after.options.nextStory).includes(expert));
  assert.ok(optionIds(after.options.nextStory).includes(story));
});

test("random reviews are cast and ordered like a live broadcast", t => {
  const random = t.mock.method(Math, "random");
  for (const topic of ["other", "crime", "politics", "sports"]) {
    const scripts = new Set();
    for (const draw of [0, 0.4, 0.99]) {
      random.mock.mockImplementation(() => draw);
      const review = createScriptReview(topic);
      const { segments, options, players } = review;
      scripts.add(optionIds(segments).join(","));
      assert.ok(optionIds(options.introductions).includes(segments[0].id));
      assert.ok(optionIds(options.closings).includes(segments.at(-1).id));
      assert.ok(players.length >= 3 && players.length <= 8);
      assert.ok(segments.filter(segment => [momStory, momClosing].includes(segment.id)).length <= 1);
    }
    assert.ok(scripts.size > 1);
  }
  assert.equal(createScriptReview("unknown"), null);
  assert.equal(createScriptReview("sports", [opening, "crime-1-v2", closing]), null);
  assert.equal(createScriptReview("other", [closing, opening]), null);
});
