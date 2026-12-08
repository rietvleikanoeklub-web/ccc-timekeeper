"use strict";
/* Applies the hand sheet onto a fixture shaped like Monique's 3 Dec check-in.
   No network. No cloud. Run: node tests/merge-dec3.test.js */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const Score = require("../tt-score.js");

const root = path.join(__dirname, "..");
const script = path.join(root, "data-import", "merge_races.py");
const imp = JSON.parse(fs.readFileSync(path.join(root, "data-import", "2026-11-19-and-26.json"), "utf8"));
const fix = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "dec3-checkin.json"), "utf8"));

const NAMES = {
  m30: ["Dan", "Durham"], m37: ["Shane", "Gouldie"], m12: ["Louise", "Breugem"],
  m68: ["Angus", "McLennan"], m31: ["Hertz", "Eiselen"], m101: ["Hardus", "Theunissen"],
  m76: ["Marius", "Oosthuizen"], m11: ["Astrid", "Bredenkamp"], gmx7olpegjo5: ["Sam", "Cato"],
  m57: ["Krzysztof", "Lapacz"], m19: ["Lionel", "Coetzee"], m4: ["Ferdi", "Bezuidenhoudt"],
  m122: ["Dirk", "Kaalsen"], m82: ["Ronnie", "Pronk"], m124: ["Lourens", "Olivier"],
  m105: ["Pierre Andre", "Van Leeuwen"], m8: ["Melanie", "Botes"], m7: ["Alet", "Bosman"],
  m61: ["Wayne", "Lotter"], m16: ["John", "Cato"], m84: ["Gustav", "Radloff"],
  m33: ["Wally", "Fisher"], m127: ["Monique", "Van Niekerk"], m99: ["Johan", "Strydom"],
  m27: ["Elton", "Du Preez"], m108: ["Pierre", "Van der Merwe"], m65: ["George", "Marx"],
  m70: ["Elmirie", "Meyer"], m80: ["Joe", "Pretorius"], m74: ["Erwin", "Niemand"],
  m72: ["Albert", "Mostert"], m112: ["Anatha", "Visser"]
};

function member(id) {
  const pair = NAMES[id] || [id, ""];
  return { id: id, first: pair[0], last: pair[1], phone: "", email: "" };
}

function backup(extra) {
  const ids = new Set(Object.keys(NAMES));
  fix.entries.forEach((e) => e.memberIds.forEach((id) => ids.add(id)));
  const doc = {
    members: [...ids].map(member),
    trials: [
      { id: "t12", date: "2026-11-12", season: "Triple S", marker: "keep-me" },
      JSON.parse(JSON.stringify(fix.trial))
    ],
    entries: [
      { id: "e12", trialId: "t12", memberIds: ["m30"], boat: "K1", course: "short", splits: [], total: 100, done: true },
      ...JSON.parse(JSON.stringify(fix.entries))
    ],
    updatedAt: 5,
    rev: 2
  };
  return extra ? extra(doc) : doc;
}

function run(doc) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ccc-merge-"));
  const src = path.join(dir, "backup.json");
  const out = path.join(dir, "out.json");
  fs.writeFileSync(src, JSON.stringify(doc));
  let stdout = "", stderr = "", code = 0;
  try {
    stdout = execFileSync("python3", [script, src, out], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    code = err.status || 1;
    stdout = err.stdout || "";
    stderr = err.stderr || "";
  }
  return { dir, src, out, stdout, stderr, code, written: fs.existsSync(out) };
}

const first = run(backup());
assert.strictEqual(first.code, 0, first.stderr);
assert.doesNotMatch(first.stdout, /@/);
const merged = JSON.parse(fs.readFileSync(first.out, "utf8"));
const nov12 = merged.trials.find((t) => t.id === "t12");
assert.strictEqual(nov12.marker, "keep-me");
assert.deepStrictEqual(merged.entries.find((e) => e.id === "e12"), backup().entries[0]);

const trial = merged.trials.find((t) => t.id === "t1796300816147");
assert.deepStrictEqual(trial, fix.trial);
assert.strictEqual(merged.trials.filter((t) => t.date === "2026-12-03").length, 1);
assert.ok(merged.trials.some((t) => t.date === "2026-11-19"));
assert.ok(merged.trials.some((t) => t.date === "2026-11-26"));
assert.ok(merged.members.some((m) => m.id === "import-m-john-carene" && m.first === "John (Carene's dad)"));
assert.ok(merged.members.some((m) => m.id === "import-m-carene"));

function findBoat(ids, boat) {
  const want = ids.slice().sort().join(",");
  return merged.entries.find((e) => e.trialId === "t1796300816147" && e.boat === boat && (e.memberIds || []).slice().sort().join(",") === want);
}

const dan = findBoat(["m30"], "K1");
assert.strictEqual(dan.id, "emx7o3miv4");
assert.strictEqual(dan.total, 34 * 60 + 26);
assert.strictEqual(dan.runExit, 14 * 60 + 50);
assert.strictEqual(dan.done, true);
assert.strictEqual(dan.course, "short");
assert.deepStrictEqual(dan.splits, [2088.2, 2104.5, 2106.5]);
assert.strictEqual(dan.lastTap, 1796313048031);
assert.strictEqual(dan.runBoat, undefined);
assert.strictEqual(Score.entryTotal(dan), 34 * 60 + 26);

const cato = merged.entries.find((e) => e.id === "emx7oktmh");
assert.deepStrictEqual(cato, fix.entries.find((e) => e.id === "emx7oktmh"));
const gustav = merged.entries.find((e) => e.id === "emx7o3miv1");
assert.deepStrictEqual(gustav, fix.entries.find((e) => e.id === "emx7o3miv1"));
const hardusSolo = merged.entries.find((e) => e.id === "emx7o3miw16");
assert.deepStrictEqual(hardusSolo, fix.entries.find((e) => e.id === "emx7o3miw16"));
const ronnieSki = merged.entries.find((e) => e.id === "emx7oa7ls");
assert.deepStrictEqual(ronnieSki, fix.entries.find((e) => e.id === "emx7oa7ls"));

const john = findBoat(["import-m-john-carene"], "K1");
assert.ok(john.id !== "emx7oktmh");
assert.strictEqual(john.course, "short");
assert.strictEqual(john.total, 45 * 60 + 25);
assert.strictEqual(john.runExit, 17 * 60 + 17);
assert.strictEqual(john.done, true);
assert.deepStrictEqual(john.splits, []);
assert.strictEqual(john.runBoat, undefined);

assert.ok(findBoat(["m31", "m101"], "K2"));
assert.strictEqual(findBoat(["m31", "m101"], "K2").total, 37 * 60 + 47);
assert.ok(findBoat(["m124"], "K1"));
assert.strictEqual(findBoat(["m124"], "K1").course, "long");
assert.strictEqual(findBoat(["m124"], "K1").runExit, 21 * 60 + 21);
assert.ok(findBoat(["m82"], "K1"));
assert.strictEqual(findBoat(["m82"], "K1").total, 46 * 60 + 10);
assert.strictEqual(findBoat(["m82"], "K1").runExit, undefined);

const kry = findBoat(["m57"], "K1");
assert.strictEqual(kry.course, "short");
assert.strictEqual(kry.total, 45 * 60 + 40);
assert.strictEqual(kry.runExit, 21 * 60 + 21);
assert.deepStrictEqual(kry.splits, [623.2, 1285, 2719.4]);
const pierre = findBoat(["m105"], "K1");
assert.strictEqual(pierre.course, "short");
assert.strictEqual(pierre.total, 47 * 60 + 23);

const crew = findBoat(["m19", "m4", "m122"], "S3");
assert.strictEqual(crew.total, 46 * 60 + 4);
assert.strictEqual(crew.runExit, 21 * 60 + 6);
assert.deepStrictEqual(crew.splits, [653.3, 2780.3, 2885.1]);
assert.strictEqual(findBoat(["gmx7olpegjo5"], "K1").total, 41 * 60 + 38);
assert.strictEqual(findBoat(["m8"], "S1").total, 49 * 60 + 10);
assert.strictEqual(findBoat(["m8"], "S1").runExit, undefined);
const alet = findBoat(["m7", "m61"], "K2");
assert.strictEqual(alet.course, "long");
assert.strictEqual(alet.total, 58 * 60 + 11);
assert.strictEqual(alet.runExit, 25 * 60 + 2);
assert.deepStrictEqual(alet.memberIds, ["m61", "m7"]);

assert.match(first.stdout, /Hertz & Hardus/);
assert.match(first.stdout, /Lourens/);
assert.match(first.stdout, /John Cato/);
assert.match(first.stdout, /sheet says long/);

const addedIds = merged.entries.filter((e) => String(e.id).indexOf("import-t1796300816147") === 0).map((e) => e.memberIds.slice().sort().join(","));
assert.deepStrictEqual(addedIds.sort(), [
  "import-m-john-carene",
  "m101,m31",
  "m124",
  "m82"
].sort());

// Hand totals, not the lap taps, are what the league uses.
const decEntries = merged.entries.filter((e) => e.trialId === "t1796300816147");
const scored = Score.scoreLeague([trial], decEntries, "Triple S");
const danRow = scored.find((r) => r.id === "m30");
assert.strictEqual(danRow.best, 34 * 60 + 26);
const samRow = scored.find((r) => r.id === "gmx7olpegjo5");
assert.strictEqual(samRow.best, 41 * 60 + 38);
assert.ok(scored.some((r) => r.id === "import-m-john-carene"));
assert.ok(scored.some((r) => r.id === "m16"));

// Second run adds nothing and does not change a stored finish.
const second = run(merged);
assert.strictEqual(second.code, 0, second.stderr);
const again = JSON.parse(fs.readFileSync(second.out, "utf8"));
const strip = (d) => d.entries.map((e) => JSON.stringify(e)).sort();
assert.deepStrictEqual(strip(again), strip(merged));
assert.strictEqual(again.members.filter((m) => m.id === "import-m-john-carene").length, 1);
assert.strictEqual(again.trials.filter((t) => t.date === "2026-11-19").length, 1);

// A different stored finish aborts and writes nothing.
const clash = backup((doc) => {
  doc.entries.find((e) => e.id === "emx7o3miv4").total = 1;
  return doc;
});
const before = JSON.stringify(clash);
const bad = run(clash);
assert.notStrictEqual(bad.code, 0);
assert.match(bad.stderr, /already has finish/);
assert.match(bad.stderr, /Nothing was written/);
assert.strictEqual(bad.written, false);
assert.strictEqual(JSON.stringify(clash), before);

console.log("dec3 merge ok");
