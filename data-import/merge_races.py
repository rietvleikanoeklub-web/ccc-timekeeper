#!/usr/bin/env python3
"""Merge hand-timed sheets into a local backup of the timekeeping document.

19 Nov and 26 Nov are new races. They are appended only when that date is
missing, so a second run does not duplicate them.

3 Dec writes finish time, run exit and the run flag onto the existing race
t1796300816147. It does not create another 3 Dec race and it does not replace
that race. Check-in fields (who, boat, course, lap taps) stay as they are.
A boat whose stored finish already differs from the sheet stops the merge
before anything is written.

The two new members are appended only when their ids are missing.

This does not open a network connection and it does not print phone numbers,
email addresses or PINs. It writes a new file. You still have to POST that
file yourself after you have read it.

Usage:
  python3 data-import/merge_races.py backup.json merged.json
"""
import json
import os
import sys
import time

DATES = ("2026-11-19", "2026-11-26")
DEC3_ID = "t1796300816147"
# John Cato's checked-in K1 is a different person from the sheet's John.
CATO_ID = "m16"


def fail(msg):
    print("Stopped: " + msg, file=sys.stderr)
    print("Nothing was written.", file=sys.stderr)
    sys.exit(1)


def same_number(a, b):
    if a is None and b is None:
        return True
    if a is None or b is None:
        return False
    return abs(float(a) - float(b)) < 0.05


def fmt_secs(value):
    if value is None:
        return "none"
    secs = int(round(float(value)))
    h, rem = divmod(secs, 3600)
    m, s = divmod(rem, 60)
    if h:
        return "%d:%02d:%02d" % (h, m, s)
    return "%d:%02d" % (m, s)


def crew_key(member_ids):
    return tuple(sorted(member_ids or []))


def boat_key(entry):
    return (crew_key(entry.get("memberIds")), entry.get("boat"))


def sheet_exit(row):
    return row["runExit"] if "runExit" in row else None


def new_id(trial_id, row):
    return "import-%s-%02d" % (trial_id, row["sheetOrder"])


def main():
    if len(sys.argv) != 3:
        fail("usage: python3 data-import/merge_races.py backup.json merged.json")
    backup_path, out_path = sys.argv[1], sys.argv[2]
    with open(backup_path, encoding="utf-8") as f:
        doc = json.load(f)
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "2026-11-19-and-26.json"), encoding="utf-8") as f:
        imp = json.load(f)

    if doc.get("sanitised") or doc.get("pinRequired"):
        fail("this download is the public or locked copy. GET ?action=data with the club PIN, then back that file up.")
    if not isinstance(doc.get("members"), list) or not doc["members"]:
        fail("backup has no members array.")
    if not any(isinstance(m, dict) and "phone" in m for m in doc["members"]):
        fail("this download has no contact fields, so it is the public copy. GET ?action=data with the club PIN and back that file up.")
    if not isinstance(doc.get("trials"), list) or not isinstance(doc.get("entries"), list):
        fail("backup is missing trials or entries.")

    dec3 = imp.get("dec3") or {}
    if dec3.get("trialId") != DEC3_ID:
        fail("the import is not aimed at race %s." % DEC3_ID)
    boats = dec3.get("boats") or []
    if len(boats) != 15:
        fail("the 3 Dec sheet should have 15 boats, found %d." % len(boats))

    newcomers = imp.get("members") or []
    if not isinstance(newcomers, list):
        fail("import members must be a list.")
    have_member_ids = {m.get("id") for m in doc["members"]}
    add_members = []
    for m in newcomers:
        mid = m.get("id") if isinstance(m, dict) else None
        if not mid:
            fail("a new member is missing an id.")
        if any(k in m for k in ("phone", "email", "reg", "birthday")):
            fail("new member carries a private field, so it was not added: " + mid)
        if mid in have_member_ids:
            continue
        add_members.append(dict(m))

    have_dates = {t.get("date") for t in doc["trials"]}
    have_ids = {t.get("id") for t in doc["trials"]} | {e.get("id") for e in doc["entries"]}
    add_trials = []
    for t in imp["trials"]:
        if t.get("date") not in DATES:
            fail("refusing a trial that is not 19 or 26 Nov 2026: " + str(t.get("date")))
        if t.get("date") in have_dates or t.get("id") in have_ids:
            continue
        add_trials.append(t)
    add_trial_ids = {t["id"] for t in add_trials}
    add_nov_entries = []
    for e in imp["entries"]:
        if e.get("trialId") not in {t["id"] for t in imp["trials"]}:
            fail("entry is not on a November trial: " + e.get("id", "?"))
        if e.get("trialId") not in add_trial_ids:
            continue
        if e["id"] in have_ids:
            fail("entry id already present: " + e["id"])
        if not e.get("memberIds"):
            fail("refusing an entry with no member ids: " + e["id"])
        add_nov_entries.append(e)

    trial = next((t for t in doc["trials"] if t.get("id") == DEC3_ID), None)
    if not trial:
        fail("3 Dec race %s is not in this backup. This merge does not create that race." % DEC3_ID)
    if trial.get("date") != "2026-12-03":
        fail("race %s is dated %s, not 3 Dec 2026." % (DEC3_ID, trial.get("date")))

    on_race = [e for e in doc["entries"] if e.get("trialId") == DEC3_ID]
    by_key = {}
    for e in on_race:
        key = boat_key(e)
        if key in by_key:
            fail("two boats on 3 Dec have the same crew and boat type: " + e.get("id", "?"))
        by_key[key] = e

    names = {}
    for m in list(doc["members"]) + add_members:
        names[m.get("id")] = ((m.get("first") or "") + " " + (m.get("last") or "")).strip() or m.get("id")

    def label(ids):
        return " & ".join(names.get(i, i) for i in ids)

    conflicts = []
    updates = []
    creates = []
    course_notes = []
    for row in boats:
        key = (crew_key(row["memberIds"]), row["boat"])
        existing = by_key.get(key)
        sheet_total = int(row["total"])
        exit_s = sheet_exit(row)
        if existing:
            have_total = existing.get("total", None)
            have_exit = existing.get("runExit", None)
            if have_total is not None and not same_number(have_total, sheet_total):
                conflicts.append(
                    "%s (%s) already has finish %s, the sheet says %s."
                    % (label(existing.get("memberIds")), existing.get("id"), fmt_secs(have_total), fmt_secs(sheet_total))
                )
            if have_exit is not None and not same_number(have_exit, exit_s):
                conflicts.append(
                    "%s (%s) already has run exit %s, the sheet says %s."
                    % (label(existing.get("memberIds")), existing.get("id"), fmt_secs(have_exit), fmt_secs(exit_s))
                )
            if row.get("run") == "with" and existing.get("runBoat") == "without":
                conflicts.append(
                    "%s (%s) is already marked run without boat. The sheet says run with boat."
                    % (label(existing.get("memberIds")), existing.get("id"))
                )
            if existing.get("course") != row.get("course"):
                course_notes.append(
                    "%s stays %s %s as checked in. The sheet says %s."
                    % (label(existing.get("memberIds")), existing.get("boat"), existing.get("course"), row.get("course"))
                )
            updates.append((existing, row))
        else:
            creates.append(row)

    if conflicts:
        for msg in conflicts:
            print("Stopped: " + msg, file=sys.stderr)
        print("Nothing was written.", file=sys.stderr)
        sys.exit(1)

    for existing, row in updates:
        # Result fields only. Who, boat, course and lap taps stay.
        if not same_number(existing.get("total", None), row["total"]):
            existing["total"] = int(row["total"])
        if existing.get("done") is not True:
            existing["done"] = True
        exit_s = sheet_exit(row)
        if exit_s is not None and not same_number(existing.get("runExit", None), exit_s):
            existing["runExit"] = int(exit_s)
        # Long with boat is the app default: no runBoat field. Do not write "without".
        if row.get("run") == "with" and existing.get("runBoat") == "with":
            del existing["runBoat"]

    created_rows = []
    for row in creates:
        eid = new_id(DEC3_ID, row)
        if eid in have_ids or any(e.get("id") == eid for e in doc["entries"]):
            fail("new 3 Dec entry id already exists: " + eid)
        entry = {
            "id": eid,
            "trialId": DEC3_ID,
            "memberIds": list(row["memberIds"]),
            "boat": row["boat"],
            "course": row["course"],
            "splits": [],
            "lastTap": 0,
            "total": int(row["total"]),
            "done": True,
        }
        exit_s = sheet_exit(row)
        if exit_s is not None:
            entry["runExit"] = int(exit_s)
        doc["entries"].append(entry)
        created_rows.append(row)

    doc["members"] = list(doc["members"]) + add_members
    doc["trials"] = list(doc["trials"]) + add_trials
    doc["entries"] = list(doc["entries"]) + add_nov_entries
    doc["updatedAt"] = int(time.time() * 1000)
    doc["rev"] = int(doc.get("rev") or 0) + 1

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print("Wrote %s" % out_path)
    print("Added trials: %s" % (", ".join(t["date"] for t in add_trials) or "none"))
    print("Added November entries: %d" % len(add_nov_entries))
    print("Added members: %s" % (", ".join(m["id"] for m in add_members) or "none"))
    print("3 Dec %s: updated %d, added %d" % (DEC3_ID, len(updates), len(created_rows)))
    if created_rows:
        print("Sheet boats added because they were not checked in as that crew and boat:")
        for row in created_rows:
            extra = (" exit " + fmt_secs(sheet_exit(row))) if sheet_exit(row) is not None else ""
            print("  %s. %s %s %s %s%s" % (
                row["sheetOrder"], row["name"], row["boat"], row["course"], fmt_secs(row["total"]), extra))
    if course_notes:
        print("Course left as checked in:")
        for note in course_notes:
            print("  " + note)
    cato = next((e for e in on_race if e.get("memberIds") == [CATO_ID] and e.get("boat") == "K1"), None)
    if cato and cato.get("total", None) is None:
        print("Left John Cato's K1 unchanged, with no stored finish time.")
    print("Existing trials kept: %d" % (len(doc["trials"]) - len(add_trials)))
    print("Existing members kept: %d" % (len(doc["members"]) - len(add_members)))


if __name__ == "__main__":
    main()
