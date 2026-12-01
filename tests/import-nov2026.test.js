"use strict";
/* The hand-timed import is a fragment, not a cloud document.
   It must not carry contact details, and its 4-lap / unknown rows
   must stay out of the league. Run: node tests/import-nov2026.test.js */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const Score = require("../tt-score.js");

const file = path.join(__dirname, "../data-import/2026-11-19-and-26.json");
const raw = fs.readFileSync(file, "utf8");
assert.doesNotMatch(raw, /@/);
assert.doesNotMatch(raw, /phone|e-mail|email|token|password|\bPIN\b/i);
const imp = JSON.parse(raw);
assert.strictEqual(imp.mode, "merge-add");
assert.deepStrictEqual(imp.trials.map((t) => t.date), ["2026-11-19", "2026-11-26"]);
imp.trials.forEach((t) => {
  assert.strictEqual(t.season, "Triple S");
  assert.strictEqual(t.series.kind, "standard");
  assert.strictEqual(t.series.longKm, 9.3);
  assert.strictEqual(t.series.shortKm, 5.3);
});
assert.strictEqual(imp.entries.length, 29);
assert.ok(imp.entries.every((e) => e.memberIds.length && e.done === true && e.total > 0));
const badKey = JSON.stringify(imp.entries).match(/"phone"|"email"|"appPin"|"adminPin"/);
assert.strictEqual(badKey, null);
const unmatched = imp.review.filter((r) => r.status !== "ok");
assert.strictEqual(unmatched.length, 7);
assert.ok(unmatched.every((r) => r.members === "UNMATCHED?" && r.entryId == null && r.memberIds.length === 0));
const matchedIds = new Set(imp.entries.map((e) => e.id));
assert.ok(imp.review.filter((r) => r.status === "ok").every((r) => matchedIds.has(r.entryId)));

const nights = imp.trials.map((t) => Object.assign({ buoyShort: false }, t));
const rows = Score.scoreLeague(nights, imp.entries, "Triple S");
const by = {};
rows.forEach((r) => { by[r.id] = r; });
// 4 laps only, or unknown distance only: not in the table.
["m38", "m112", "m19", "m70", "m120"].forEach((id) => assert.strictEqual(by[id], undefined, id));
// Marius also did a real short course. Lourens also did a real long course. Those count once.
assert.strictEqual(by.m76.count, 1);
assert.strictEqual(by.m124.count, 1);
// Dan ran without the boat on the 19th and with it on the 26th. Both nights score, one mark.
const dan = rows.find((r) => r.id === "m30");
assert.ok(dan);
assert.strictEqual(dan.count, 2);
assert.strictEqual(dan.without, 1);
// Hardus is named as the runner on the 26th and still scores in the short group.
const hardus = rows.find((r) => r.id === "m101");
assert.strictEqual(hardus.without, 0);
assert.strictEqual(hardus.count, 2);

console.log("nov 2026 import ok (" + imp.entries.length + " entries, " + unmatched.length + " held for review)");
