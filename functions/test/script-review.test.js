const assert = require("node:assert/strict");
const { test } = require("node:test");
const { awardsShowTopic } = require("../lib/awards-show");
const { currentSegments } = require("../lib/segments");
const { createScriptReview } = require("../lib/script-review");
const { applySegmentEdits, getTemplateError, hasPromptDependencyCycle } = require("../lib/script-catalog");

const opening = "intro-2-v3";
const closing = "closing-1-v3";
const momStory = "crime-mother-v3";
const momClosing = "closing-mother-v3";
const story = "fieldreporter-1-v3";
const optionIds = options => options.map(({ id }) => id);

test("every active segment includes its player prompts and sample responses", () => {
  const names = new Set();
  for (const segment of currentSegments) {
    const topic = segment.topic === "any" ? "other" : segment.topic;
    let ids;
    if (topic !== awardsShowTopic) {
      ids = [opening, closing];
      if (segment.tag === "introduction") ids[0] = segment.id;
      else if (segment.tag === "closing") ids[1] = segment.id;
      else ids.splice(1, 0, segment.id);
    }
    const review = createScriptReview(topic, ids);

    const entry = review.segments.find(({ id }) => id === segment.id);
    assert.ok(entry?.name && !names.has(entry.name), segment.id);
    assert.deepEqual(optionIds(entry.prompts), optionIds(segment.prompts));
    const earlierPrompts = new Set();
    for (const { prompts } of review.segments) {
      for (const { id, context = [], description } of prompts) {
        const refs = [
          ...context.map(({ promptId }) => promptId),
          ...Array.from(description.matchAll(/\{!([\w-]+)\}/g), ([, ref]) => ref),
        ];
        assert.equal(new Set(refs).size, refs.length, id);
        for (const ref of refs) assert.ok(earlierPrompts.has(ref), id + " depends on " + ref);
        earlierPrompts.add(id);
      }
    }
    names.add(entry.name);

    const reviewPrompts = new Map(review.segments.flatMap(segment =>
      segment.prompts.flatMap(prompt => (prompt.subPrompts ?? [prompt]).map(entry => [entry.id, entry])),
    ));
    for (const { id } of segment.prompts.flatMap(prompt => prompt.subPrompts ?? [prompt])) {
      assert.ok(review.responses[id]?.trim(), segment.id + "/" + id);
    }
    for (const { content } of entry.lines) {
      for (const [, kind, id] of content.matchAll(/\{([!@#])([\w-]+)\}/g)) {
        if (kind === "!") {
          assert.ok(review.responses[id]?.trim(), segment.id + "/" + id);
          assert.ok(reviewPrompts.get(id)?.description?.trim(), segment.id + "/" + id);
        }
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

test("reviews the full awards show in podium order", () => {
  const review = createScriptReview(awardsShowTopic);
  const ids = ["awards-opening-v3", "awards-third-place-v3", "awards-second-place-v3", "awards-first-place-v3", "awards-closing-v3"];
  assert.deepEqual(optionIds(review.segments), ids);
  assert.deepEqual(optionIds(createScriptReview(awardsShowTopic, ids).segments), ids);
  assert.deepEqual(optionIds(review.options.introductions), [ids[0]]);
  assert.deepEqual(optionIds(review.options.closings), [ids.at(-1)]);
  assert.deepEqual(review.options.stories.map(optionIds), ids.slice(1, -1).map(id => [id]));
  assert.equal(createScriptReview(awardsShowTopic, ids.filter(id => id !== ids[1])), null);
  assert.equal(createScriptReview(awardsShowTopic, [ids[0], ids[2], ids[1], ids[3], ids[4]]), null);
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
  const expert = "guestexpert-1-v3";
  const alternate = "guestexpert-2-v3";
  const before = createScriptReview("other", [opening, story, expert, closing]);
  assert.ok(optionIds(before.options.stories[0]).includes(alternate));

  const after = createScriptReview("other", [opening, alternate, expert, closing]);
  assert.deepEqual(optionIds(after.segments), [opening, alternate, closing]);
  assert.ok(!optionIds(after.options.nextStory).includes(expert));
  assert.ok(optionIds(after.options.nextStory).includes(story));
});

test("random reviews are cast and ordered like a live broadcast", t => {
  const random = t.mock.method(Math, "random");
  for (const topic of ["other", "crime", "politics", "sports", "weather"]) {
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
      if (topic === "weather") assert.ok(segments.some(({ id }) => id.startsWith("weather-")));
    }
    assert.ok(scripts.size > 1);
  }
  assert.equal(createScriptReview("unknown"), null);
  assert.equal(createScriptReview("sports", [opening, "crime-1-v3", closing]), null);
  assert.equal(createScriptReview("other", [closing, opening]), null);
});

test("published overrides preserve casting and remain valid script templates", () => {
  const original = currentSegments.find(({ id }) => id === opening);
  const line = "Good evening, {@host}.";
  const hint = "Report one thing about {#headline}.";
  const edited = applySegmentEdits(original, {
    name: "A revised opening",
    lines: { "0": line },
    hints: { "broadcast-opening-report": hint },
  });

  assert.equal(edited.lines[0].content, line);
  assert.deepEqual(edited.lines.map(({ speaker }) => speaker), original.lines.map(({ speaker }) => speaker));
  assert.equal(edited.prompts.find(({ id }) => id === "broadcast-opening-report").description, hint);
  assert.notEqual(original.lines[0].content, line);
  assert.equal(getTemplateError(original, line), null);
  assert.match(getTemplateError(original, "Unknown {!missing-prompt}."), /Unknown placeholder/);
  assert.equal(hasPromptDependencyCycle(currentSegments), false);
  assert.equal(hasPromptDependencyCycle([applySegmentEdits(original, {
    hints: { "broadcast-opening-report": "Follow up on {!broadcast-opening-question}." },
  })]), true);
});
