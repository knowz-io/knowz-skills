"""Offline reader for a single Knowz local snapshot. Python 3 standard library only."""
import json
import sys
import time


def recover(document, now):
    if document["schema"] != "knowz.local.v1":
        raise ValueError("Unsupported snapshot")
    heads = {}
    for record in document["records"]:
        key = record["id"]
        if key in heads or record["state"] not in ("approved", "withdrawn"):
            raise ValueError("Ambiguous snapshot")
        heads[key] = record
    for key, record in heads.items():
        status = record["state"]
        if status == "approved" and not record["at"] <= now < record["expires"]:
            status = "expired"
        entry = {"topic": key, "revision": record["revision"], "status": status}
        if status == "approved":
            entry["values"] = record["values"]
        yield entry


if __name__ == "__main__":
    snapshot = json.load(sys.stdin)
    print(json.dumps(list(recover(snapshot, time.time())), indent=2))
