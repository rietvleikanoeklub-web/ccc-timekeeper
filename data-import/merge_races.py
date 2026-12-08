#!/usr/bin/env python3
"""Add the 19 Nov, 26 Nov and 3 Dec 2026 hand-timed races onto a local backup.

Also adds the two new members from that import (John, Carene's dad, and
Carene). Review rows are not added. If a 3 Dec race is already in the
backup, that race is left as it is and the other dates are still added.
Existing members, and every other race including 12 Nov, are left as they were.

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

DATES = ("2026-11-19", "2026-11-26", "2026-12-03")
# A date already in the backup is skipped, not replaced. 19 and 26 Nov are
# expected to be new. 3 Dec may already be an open check-in.


def fail(msg):
    print("Stopped: " + msg, file=sys.stderr)
    sys.exit(1)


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
        fail("this download is the public or locked copy. GET ?action=data with the club PIN, then back that file up. Posting this one would blank private fields.")
    if not isinstance(doc.get("members"), list) or not doc["members"]:
        fail("backup has no members array.")
    if not any(isinstance(m, dict) and "phone" in m for m in doc["members"]):
        fail("this download has no contact fields, so it is the public copy. GET ?action=data with the club PIN and back that file up before merging.")
    if not isinstance(doc.get("trials"), list) or not isinstance(doc.get("entries"), list):
        fail("backup is missing trials or entries.")

    pending = [r for r in (imp.get("review") or []) if r.get("status") != "ok"]
    newcomers = imp.get("members") or []
    if not isinstance(newcomers, list):
        fail("import members must be a list.")
    have_dates = {t.get("date") for t in doc["trials"]}
    have_ids = {t.get("id") for t in doc["trials"]} | {e.get("id") for e in doc["entries"]}
    have_member_ids = {m.get("id") for m in doc["members"]}
    add_trials = []
    skipped_dates = []
    for t in imp["trials"]:
        if t.get("date") not in DATES:
            fail("refusing a trial outside 19 Nov, 26 Nov and 3 Dec 2026: " + str(t.get("date")))
        if t["date"] in have_dates or t["id"] in have_ids:
            skipped_dates.append(t["date"])
            continue
        add_trials.append(t)
    add_trial_ids = {t["id"] for t in add_trials}
    add_entries = []
    for e in imp["entries"]:
        if e.get("trialId") not in {t["id"] for t in imp["trials"]}:
            fail("entry is not on an import trial: " + e.get("id", "?"))
        if e.get("trialId") not in add_trial_ids:
            continue
        if e["id"] in have_ids:
            fail("entry id already present: " + e["id"])
        if not e.get("memberIds"):
            fail("refusing an entry with no member ids: " + e["id"])
        add_entries.append(e)
    for m in newcomers:
        mid = m.get("id") if isinstance(m, dict) else None
        if not mid:
            fail("a new member is missing an id.")
        if any(k in m for k in ("phone", "email", "reg", "birthday")):
            fail("new member carries a private field, so it was not added: " + mid)
        if mid in have_member_ids:
            fail("member id is already in the backup, so that person was left unchanged: " + mid)

    # Append only. Existing member, trial and entry objects are not edited.
    doc["members"] = list(doc["members"]) + [dict(m) for m in newcomers]
    doc["trials"] = list(doc["trials"]) + add_trials
    doc["entries"] = list(doc["entries"]) + add_entries
    doc["updatedAt"] = int(time.time() * 1000)
    doc["rev"] = int(doc.get("rev") or 0) + 1
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("Wrote %s" % out_path)
    print("Added trials: %s" % ", ".join(t["date"] for t in add_trials))
    print("Added entries: %d" % len(add_entries))
    print("Added members: %s" % ", ".join(m["id"] for m in newcomers))
    print("Left in review: %d" % len(pending))
    if skipped_dates:
        print("Dates already in the backup, left untouched: %s" % ", ".join(skipped_dates))
    print("Existing trials kept: %d" % (len(doc["trials"]) - len(add_trials)))
    print("Existing members kept: %d" % (len(doc["members"]) - len(newcomers)))


if __name__ == "__main__":
    main()
