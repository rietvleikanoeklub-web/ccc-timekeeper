#!/usr/bin/env python3
"""Add the 19 and 26 Nov 2026 hand-timed races onto a local backup.

Also adds the two new members from that import (John, Carene's dad, and
Carene). Existing members, and every other race including 12 Nov, are left
as they were.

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
    if pending:
        fail("the import still has unmatched rows. Nothing was written.")
    newcomers = imp.get("members") or []
    if not isinstance(newcomers, list):
        fail("import members must be a list.")
    have_dates = {t.get("date") for t in doc["trials"]}
    have_ids = {t.get("id") for t in doc["trials"]} | {e.get("id") for e in doc["entries"]}
    have_member_ids = {m.get("id") for m in doc["members"]}
    clash = [d for d in DATES if d in have_dates]
    if clash:
        fail("these dates are already in the backup, so this file must not be appended: " + ", ".join(clash))
    for t in imp["trials"]:
        if t.get("date") not in DATES:
            fail("refusing a trial that is not 19 or 26 Nov 2026: " + str(t.get("date")))
        if t["id"] in have_ids or t["date"] in have_dates:
            fail("trial already present: " + t["id"] + " " + t["date"])
    for e in imp["entries"]:
        if e.get("trialId") not in {t["id"] for t in imp["trials"]}:
            fail("entry is not on the 19 or 26 Nov trial: " + e.get("id", "?"))
        if e["id"] in have_ids:
            fail("entry id already present: " + e["id"])
        if not e.get("memberIds"):
            fail("refusing an entry with no member ids: " + e["id"])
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
    doc["trials"] = list(doc["trials"]) + imp["trials"]
    doc["entries"] = list(doc["entries"]) + imp["entries"]
    doc["updatedAt"] = int(time.time() * 1000)
    doc["rev"] = int(doc.get("rev") or 0) + 1
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("Wrote %s" % out_path)
    print("Added trials: %s" % ", ".join(t["date"] for t in imp["trials"]))
    print("Added entries: %d" % len(imp["entries"]))
    print("Added members: %s" % ", ".join(m["id"] for m in newcomers))
    print("Existing trials kept: %d" % (len(doc["trials"]) - len(imp["trials"])))
    print("Existing members kept: %d" % (len(doc["members"]) - len(newcomers)))


if __name__ == "__main__":
    main()
