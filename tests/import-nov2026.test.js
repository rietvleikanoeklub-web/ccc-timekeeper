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
assert.strictEqual(imp.dec3.trialId, "t1796300816147");
assert.strictEqual(imp.dec3.boats.length, 15);
imp.trials.forEach((t) => {
  assert.strictEqual(t.season, "Triple S");
  assert.strictEqual(t.series.kind, "standard");
  assert.strictEqual(t.series.longKm, 9.3);
  assert.strictEqual(t.series.shortKm, 5.3);
});
assert.strictEqual(imp.entries.length, 36);
assert.strictEqual(imp.entries.filter((e) => e.trialId === "import-2026-11-19").length, 18);
assert.strictEqual(imp.entries.filter((e) => e.trialId === "import-2026-11-26").length, 18);
assert.ok(!imp.entries.some((e) => e.trialId === "import-2026-12-03" || e.trialId === "t1796300816147"));
assert.ok(imp.entries.every((e) => e.memberIds.length && e.done === true && e.total > 0));
const badKey = JSON.stringify(imp).match(/"phone"|"email"|"appPin"|"adminPin"/);
assert.strictEqual(badKey, null);
assert.deepStrictEqual(imp.review, []);
const dec3 = {};
imp.dec3.boats.forEach((b) => { dec3[b.sheetOrder] = b; });
assert.deepStrictEqual(dec3[7].memberIds, ["gmx7olpegjo5"]);
assert.deepStrictEqual(dec3[8].memberIds, ["import-m-john-carene"]);
assert.deepStrictEqual(dec3[10].memberIds, ["m19", "m4", "m122"]);
assert.strictEqual(dec3[10].boat, "S3");
assert.deepStrictEqual(dec3[14].memberIds, ["m8"]);
assert.strictEqual(dec3[8].total, 45 * 60 + 25);
assert.strictEqual(dec3[8].runExit, 17 * 60 + 17);
assert.strictEqual(dec3[9].run, "with");
assert.strictEqual(dec3[9].course, "long");
assert.strictEqual(dec3[1].run, "none");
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

const nights = imp.trials.map((t) => Object.assign({ buoyShort: false }, t));
const rows = Score.scoreLeague(nights, imp.entries, "Triple S");
const by = {};
rows.forEach((r) => { by[r.id] = r; });
// 4 laps only, or unknown distance only: not in the table.
["m38", "m112", "m19", "m70", "m120"].forEach((id) => assert.strictEqual(by[id], undefined, id));
// November only. 3 Dec is applied onto the existing race, not stored as entries here.
assert.strictEqual(by.m76.count, 1);
assert.strictEqual(by.m124.count, 1);
// Elton's confirmed names. George Marx's 4-lap boat with Anatha does not score.
assert.strictEqual(by.m122.count, 1);
assert.strictEqual(by.m122.without, 0);
assert.strictEqual(by.m54.count, 2);
assert.strictEqual(by.m54.without, 1);
assert.strictEqual(by.m82.count, 1);
assert.strictEqual(by.m65.count, 1);
assert.strictEqual(by.m65.without, 1);
assert.strictEqual(by.m7.count, 2);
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
assert.strictEqual(dan.count, 2);
assert.strictEqual(dan.without, 1);
// Hardus is named as the runner on the 26th and still scores in the short group.
const hardus = rows.find((r) => r.id === "m101");
assert.strictEqual(hardus.without, 0);
assert.strictEqual(hardus.count, 2);

console.log("nov 2026 import ok (" + imp.entries.length + " entries, " + imp.dec3.boats.length + " dec3 boats)");
