#!/usr/bin/env python3
"""Add the 19 and 26 Nov 2026 hand-timed races onto a local backup.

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

    have_dates = {t.get("date") for t in doc["trials"]}
    have_ids = {t.get("id") for t in doc["trials"]} | {e.get("id") for e in doc["entries"]}
    clash = [d for d in DATES if d in have_dates]
    if clash:
        fail("these dates are already in the backup, so this file must not be appended: " + ", ".join(clash))
    for t in imp["trials"]:
        if t["id"] in have_ids or t["date"] in have_dates:
            fail("trial already present: " + t["id"] + " " + t["date"])
    for e in imp["entries"]:
        if e["id"] in have_ids:
            fail("entry id already present: " + e["id"])
        if not e.get("memberIds"):
            fail("refusing an entry with no member ids: " + e["id"])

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
    print("Left review-only rows out: %d" % sum(1 for r in imp.get("review", []) if r.get("status") != "ok"))
    print("Existing trials kept: %d" % (len(doc["trials"]) - len(imp["trials"])))


if __name__ == "__main__":
    main()
