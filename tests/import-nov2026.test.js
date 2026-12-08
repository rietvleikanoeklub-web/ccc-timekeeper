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
assert.deepStrictEqual(imp.trials.map((t) => t.date), ["2026-11-19", "2026-11-26", "2026-12-03"]);
imp.trials.forEach((t) => {
  assert.strictEqual(t.season, "Triple S");
  assert.strictEqual(t.series.kind, "standard");
  assert.strictEqual(t.series.longKm, 9.3);
  assert.strictEqual(t.series.shortKm, 5.3);
});
assert.strictEqual(imp.entries.length, 47);
assert.strictEqual(imp.entries.filter((e) => e.trialId === "import-2026-11-19").length, 18);
assert.strictEqual(imp.entries.filter((e) => e.trialId === "import-2026-11-26").length, 18);
assert.strictEqual(imp.entries.filter((e) => e.trialId === "import-2026-12-03").length, 11);
assert.ok(imp.entries.every((e) => e.memberIds.length && e.done === true && e.total > 0));
const badKey = JSON.stringify(imp).match(/"phone"|"email"|"appPin"|"adminPin"/);
assert.strictEqual(badKey, null);
assert.deepStrictEqual(imp.review.map((r) => r.name), ["Sam", "John", "Lionel & Ferdi & Dirk", "Melanie"]);
assert.ok(imp.review.every((r) => r.status === "UNMATCHED" && r.memberIds.length === 0 && r.entryId == null));
assert.ok(imp.review.find((r) => r.name === "John").candidates.some((c) => c.id === "m16"));
assert.ok(imp.review.find((r) => r.name === "John").candidates.length > 1);
assert.deepStrictEqual(imp.members.map((m) => m.id + " " + m.first), [
  "import-m-john-carene John (Carene's dad)",
  "import-m-carene Carene"
]);
const byEntry = {};
imp.entries.forEach((e) => { byEntry[e.id] = e; });
assert.deepStrictEqual(byEntry["import-20261119-01"].memberIds, ["m122"]);
assert.strictEqual(byEntry["import-20261119-01"].total, 41 * 60 + 15);
assert.strictEqual(byEntry["import-20261119-01"].runBoat, undefined);
assert.deepStrictEqual(byEntry["import-20261119-03"].memberIds, ["m82", "m54"]);
assert.deepStrictEqual(byEntry["import-20261119-05"].memberIds, ["m65", "m7"]);
assert.strictEqual(byEntry["import-20261119-05"].runBoat, "without");
assert.strictEqual(byEntry["import-20261119-05"].total, 63 * 60 + 17);
assert.deepStrictEqual(byEntry["import-20261119-07"].memberIds, ["m65", "m112"]);
assert.strictEqual(byEntry["import-20261119-07"].outing, "laps4");
assert.deepStrictEqual(byEntry["import-20261119-16"].memberIds, ["import-m-john-carene", "import-m-carene"]);
assert.strictEqual(byEntry["import-20261119-16"].course, "short");
assert.deepStrictEqual(byEntry["import-20261126-14"].memberIds, ["m54"]);
assert.strictEqual(byEntry["import-20261126-14"].runBoat, "without");
assert.deepStrictEqual(byEntry["import-20261126-16"].memberIds, ["import-m-john-carene"]);
assert.strictEqual(byEntry["import-20261126-16"].runBoat, "without");
assert.strictEqual(byEntry["import-20261126-16"].total, 1 * 3600 + 3 * 60 + 50);
assert.deepStrictEqual(byEntry["import-20261203-01"].memberIds, ["m30"]);
assert.strictEqual(byEntry["import-20261203-01"].total, 34 * 60 + 26);
assert.strictEqual(byEntry["import-20261203-01"].runExit, 14 * 60 + 50);
assert.strictEqual(byEntry["import-20261203-01"].runBoat, undefined);
assert.strictEqual(byEntry["import-20261203-01"].course, "short");
assert.deepStrictEqual(byEntry["import-20261203-15"].memberIds, ["m7", "m61"]);
assert.strictEqual(byEntry["import-20261203-15"].boat, "K2");
assert.strictEqual(byEntry["import-20261203-15"].course, "long");
assert.strictEqual(byEntry["import-20261203-15"].runExit, 25 * 60 + 2);
assert.strictEqual(byEntry["import-20261203-15"].total, 58 * 60 + 11);
assert.strictEqual(byEntry["import-20261203-15"].runBoat, undefined);
assert.strictEqual(byEntry["import-20261203-05"].boat, "S1");
assert.strictEqual(byEntry["import-20261203-09"].memberIds[0], "m57");
assert.ok(!imp.entries.some((e) => e.trialId === "import-2026-12-03" && e.course === "short" && e.runBoat));

const nights = imp.trials.map((t) => Object.assign({ buoyShort: false }, t));
const rows = Score.scoreLeague(nights, imp.entries, "Triple S");
const by = {};
rows.forEach((r) => { by[r.id] = r; });
// 4 laps only, or unknown distance only: not in the table.
["m38", "m112", "m19", "m70", "m120"].forEach((id) => assert.strictEqual(by[id], undefined, id));
// Marius and Lourens also raced on 3 Dec. Their November 4-lap and ?10 km rows still do not score.
assert.strictEqual(by.m76.count, 2);
assert.strictEqual(by.m124.count, 2);
// Elton's confirmed names. George Marx's 4-lap boat with Anatha does not score.
assert.strictEqual(by.m122.count, 1);
assert.strictEqual(by.m122.without, 0);
assert.strictEqual(by.m54.count, 2);
assert.strictEqual(by.m54.without, 1);
assert.strictEqual(by.m82.count, 2);
assert.strictEqual(by.m65.count, 1);
assert.strictEqual(by.m65.without, 1);
assert.strictEqual(by.m7.count, 3);
assert.strictEqual(by.m7.without, 1);
assert.strictEqual(by["import-m-john-carene"].count, 2);
assert.strictEqual(by["import-m-john-carene"].without, 1);
assert.strictEqual(by["import-m-carene"].count, 1);
assert.strictEqual(by["import-m-carene"].without, 0);
imp.entries.filter((e) => e.outing === "laps4" || e.outing === "unknown").forEach((e) => {
  assert.strictEqual(Score.countsInCourse(e), false, e.id);
});
// Dan ran without the boat on the 19th and with it on the 26th. Both nights score, one mark.
const dan = rows.find((r) => r.id === "m30");
assert.ok(dan);
assert.strictEqual(dan.count, 3);
assert.strictEqual(dan.without, 1);
// Hardus is named as the runner on the 26th and still scores in the short group.
const hardus = rows.find((r) => r.id === "m101");
assert.strictEqual(hardus.without, 0);
assert.strictEqual(hardus.count, 3);

console.log("nov 2026 import ok (" + imp.entries.length + " entries, " + imp.review.length + " in review)");
