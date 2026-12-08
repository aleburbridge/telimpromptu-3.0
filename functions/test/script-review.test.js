const assert = require("node:assert/strict");
const { test } = require("node:test");
const { awardsShowTopic } = require("../lib/awards-show");
const { currentSegments } = require("../lib/segments");
const { createScriptReview } = require("../lib/script-review");
const { applySegmentEdits, getPartsRevision, getTemplateError, hasPromptDependencyCycle, SCRIPT_EDITS_COLLECTION } = require("../lib/script-catalog");
const { saveScriptEdits } = require("../lib/script-review-editing");

const opening = "intro-2-v3";
const closing = "closing-1-v3";
const momStory = "crime-mother-v3";
const momClosing = "closing-mother-v3";
const momCallback = "closing-mom-callback-v3";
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
      else if (segment.tag === "closing") {
        ids[1] = segment.id;
        if (segment.continuity?.requiredStoryId) ids.splice(1, 0, segment.continuity.requiredStoryId);
      }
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
  assert.ok(optionIds(withMomStory.options.closings).includes(momCallback));
  assert.ok(!optionIds(withMomStory.options.stories[1]).includes(momStory));
  assert.ok(!optionIds(withMomStory.options.nextStory).includes(momStory));

  const withMomClosing = createScriptReview("other", [opening, momStory, story, momClosing]);
  assert.deepEqual(optionIds(withMomClosing.segments), [opening, story, momClosing]);
  assert.ok(!optionIds(withMomClosing.options.stories[0]).includes(momStory));
  assert.ok(!optionIds(withMomClosing.options.nextStory).includes(momStory));

  const withoutMom = createScriptReview("other", [opening, story, closing]);
  assert.ok(optionIds(withoutMom.options.nextStory).includes(momStory));
  assert.ok(optionIds(withoutMom.options.closings).includes(momClosing));
  assert.ok(!optionIds(withoutMom.options.closings).includes(momCallback));
});

test("review keeps the callback only while the first call is in the script", () => {
  const withCallback = createScriptReview("other", [opening, momStory, story, momCallback]);
  assert.deepEqual(optionIds(withCallback.segments), [opening, momStory, story, momCallback]);
  assert.equal(withCallback.players.filter(({ role }) => role === "mother").length, 1);

  const removedCall = createScriptReview("other", [opening, story, momCallback]);
  assert.deepEqual(optionIds(removedCall.segments), [opening, story, closing]);
  assert.ok(!optionIds(removedCall.options.closings).includes(momCallback));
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
      if (segments.at(-1).id === momCallback) assert.ok(optionIds(segments.slice(1, -1)).includes(momStory));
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

test("publishes structural edits alongside existing overrides and rejects broken dependencies", async () => {
  const original = currentSegments.find(({ id }) => id === opening);
  const path = `${SCRIPT_EDITS_COLLECTION}/${opening}`;
  const docs = new Map([[path, { name: "The Late Edition", lines: { "1": "A previously edited headline: {#headline}." } }]]);
  const db = {
    collection: name => ({ doc: id => `${name}/${id}` }),
    runTransaction: callback => callback({
      getAll: async (...refs) => refs.map(ref => ({ id: ref.split("/")[1], data: () => docs.get(ref) })),
      set: (ref, value) => docs.set(ref, value),
    }),
  };
  const published = applySegmentEdits(original, docs.get(path));
  const before = getPartsRevision(published);
  const id = `${opening}-part-${"a".repeat(32)}`;
  const parts = {
    lines: [...published.lines.slice(1), { speaker: "Host", content: `{!${id}}`, name: "New sign-on" }],
    prompts: [...published.prompts, { id, description: "Add one detail.", name: "Extra detail" }],
  };
  const save = (...edits) => saveScriptEdits(db, { topic: "other", segmentIds: [opening, closing], edits });
  const editParts = { field: "parts", segmentId: opening, before, value: parts };
  await save(editParts);
  await save(editParts);

  let revised = applySegmentEdits(original, docs.get(path));
  assert.equal(revised.name, published.name);
  assert.deepEqual(revised.lines, parts.lines);
  assert.deepEqual(revised.prompts, parts.prompts);
  assert.equal(createScriptReview("other", [opening, closing], [revised]).responses[id], "Sample answer");
  assert.equal(docs.get(path).lines, undefined);

  await assert.rejects(save({
    field: "line", segmentId: opening, key: "0", before: revised.lines[0].content, value: "Stale edit", partsRevision: before,
  }), { status: 409 });
  await assert.rejects(save({ ...editParts, before: getPartsRevision(revised), value: { ...parts, prompts: published.prompts } }),
    /Remove references/);
  await assert.rejects(save({ ...editParts, before: getPartsRevision(revised), value: {
    ...parts, lines: parts.lines.filter(line => !line.content.includes("broadcast-opening-question")),
    prompts: parts.prompts.filter(prompt => prompt.id !== "broadcast-opening-question"),
  } }), /Remove references/);

  await save({ ...editParts, before: getPartsRevision(revised), value: {
    lines: parts.lines.slice(0, -1), prompts: published.prompts,
  } });
  revised = applySegmentEdits(original, docs.get(path));
  assert.deepEqual(revised.lines, published.lines.slice(1));
  assert.deepEqual(revised.prompts, published.prompts);
});
