"""Checks the totals and the privacy rules with invented records."""
import json
from kobo_live import build

def rec(i, **k):
    return {"_submission_time": "2027-01-10T08:00:00", "ident/uid": f"X{i}", "ident/record_type": "real", "ident/visit_date": "2027-01-10",
            "ident/region": "central", "ident/level": "hc_iii", "close/final_status": "completed", "ident/facility_code": f"AAA{i:04d}", **k}

def get(o, code, region="", level=""):
    return next(((r["num"], r["den"]) for r in o["ind"] if (r["code"], r["region"], r["level"]) == (code, region, level)), None)

t1 = [rec(i, **{"sig/basic_ready": "1" if i < 4 else "0", "mva/mva_ok": "1"}) for i in range(6)]
t1 += [rec(6, **{"sig/basic_ready": "1"}), rec(6, **{"_submission_time": "2027-01-11T08:00:00", "sig/basic_ready": "0"})]  # same ID: newest wins
t1 += [rec(7, **{"ident/record_type": "test", "sig/basic_ready": "1"}), rec(8, **{"close/final_status": "refused"})]
t1 += [rec(9, **{"_validation_status": {"uid": "validation_status_not_approved"}})]
o = build({1: t1}, {})
assert get(o, "R1") == (4, 7), get(o, "R1")
assert o["tools"][0] == dict(tool=1, submissions=11, real=10, test=1, counted=7), o["tools"][0]
assert sum(f["dup"] for f in o["fw"]) == 1

# Privacy: 3 records in one region are hidden, and so is the next smallest region
t6 = [rec(i, **{"std/a_vitals": "1", "case/severity": "mild"}) for i in range(9)]
t6 += [rec(20 + i, **{"ident/region": "eastern", "std/a_vitals": "0", "case/severity": "death"}) for i in range(3)]
t6 += [rec(30 + i, **{"ident/region": "western", "std/a_vitals": "0", "case/severity": "mild"}) for i in range(12)]
o = build({6: t6}, {})
assert get(o, "Q3") == (9, 24) and get(o, "Q3", "Eastern") is None and get(o, "Q3", "Central") is None and get(o, "Q3", "Western") == (0, 12)
assert [r["n"] for r in o["tr"] if r["label"] == "Death"] == [None, None]
assert build({6: t6[:4]}, {})["ind"] == []

t8 = [rec(1, **{"act/atype": "provider_core_course", "trn/n_cert": "3", "certs/cert": [{"certs/cert/pre": "10", "certs/cert/post": "16"}] * 5})]
o = build({8: t8}, {})
assert get(o, "T1") == (3, None) and get(o, "T6") == (30, None)
s = json.dumps(o)
assert "AAA0001" not in s and "X1" not in s
empty = build({}, {})
assert empty["ind"] == [] and empty["latest_submission"] is None
print("Checks passed.")
