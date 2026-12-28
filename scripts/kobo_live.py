#!/usr/bin/env python3
"""Build live.json, the public totals behind the dashboard's "Live from Kobo" view.

Reads the nine PAC forms through the KoboToolbox API. Only totals leave this script: no names, codes,
facility names, GPS points, free text or single records. Any group smaller than five is left out, and
where one hidden region could be worked out by subtraction, a second is hidden too.

Counted: real records (question A1) with final status "Completed", not marked "Not approved" in Kobo.
If two records share a record ID, the newest is used.

Environment: KOBO_TOKEN (repository secret, never commit it), KOBO_SERVER (optional).
"""
import json
import os
import re
import sys
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
MIN = 5
REGIONS = {"central": "Central", "eastern": "Eastern", "northern": "Northern", "western": "Western"}
LEVELS = {"hc_iii": "HC III", "hc_iv": "HC IV", "general_hospital": "Hospital", "regional_referral_hospital": "Hospital",
          "national_referral_hospital": "Hospital", "private_or_ngo_clinic": "Private or NGO"}
DAY = ("under_1_hour", "1_to_6_hours", "6_to_24_hours")
DELAY = [("under_1_hour", "Under 1 hour"), ("1_to_6_hours", "1 to 6 hours"), ("6_to_24_hours", "6 to 24 hours"),
         ("1_to_3_days", "1 to 3 days"), ("more_than_3_days", "More than 3 days")]
MODERN = {"injectable": "Injectable", "implant": "Implant", "pills": "Pills", "iud": "IUD", "male_condoms": "Condoms",
          "female_condoms": "Condoms", "emergency_pills": "Other", "tubal_ligation": "Other"}
SIGNALS = [("abx", "Antibiotics"), ("utero", "Uterotonics"), ("fluids", "IV fluids"), ("evac", "Uterine evacuation"),
           ("sfp", "Short-acting contraception"), ("refer", "Referral"), ("larc", "Long-acting contraception"),
           ("blood", "Blood transfusion"), ("surg", "Surgery")]
STOCK = [("so_miso", "Misoprostol"), ("mva", "No working MVA kit"), ("so_impl", "Implants"), ("so_ceft", "Ceftriaxone"),
         ("so_metro", "Metronidazole injection"), ("so_ivf", "IV fluids"), ("so_inj", "Injectable contraceptive")]
STEPS = [(1, "Greets, explains, confirms consent and privacy"), (2, "Checks vital signs, allergies and medical history"),
         (3, "Confirms uterine size is within limit and rules out ectopic signs"), (4, "Gives pain relief in time for it to work"),
         (5, "Gives the antibiotic dose"), (8, "Washes hands, wears protective items and sterile gloves"),
         (11, "Gives the block within the weight limit, drawing back each time"), (12, "Keeps the no-touch technique all through"),
         (13, "Passes the cannula gently, without force"), (15, "Names the signs that the uterus is empty"),
         (16, "Strains and inspects the tissue"), (18, "Monitors vital signs, bleeding and pain for at least 30 minutes")]
CADRE = [("midwife", "Midwives"), ("nurse", "Nurses"), ("clinical_officer", "Clinical officers"), ("medical_officer", "Medical officers")]
STANDARDS = [("a_vitals", "Vital signs on arrival"), ("a_size", "Uterine size recorded"), ("a_consent", "Consent recorded"),
             ("a_pain", "Pain relief before procedure"), ("a_abxpro", "Preventive antibiotic"), ("a_shock", "IV fluids in 30 min if shock"),
             ("a_sepsis", "Antibiotics on arrival if infected"), ("a_tissue", "Tissue inspected"), ("a_warn", "Warning signs explained")]
SEVERITY = [("mild", "Mild"), ("moderate", "Moderate"), ("plt", "Potentially life-threatening"), ("nearmiss", "Near miss"), ("death", "Death")]
METHOD = [("mva", "MVA or EVA"), ("misoprostol", "Misoprostol"), ("sharp_curettage", "Sharp curettage")]


def fetch(server, token, uid):
    url, rows = f"{server.rstrip('/')}/api/v2/assets/{uid}/data.json?limit=1000", []
    while url:
        if not url.startswith(server.rstrip("/") + "/"):
            raise RuntimeError("Unexpected next page address")
        req = urllib.request.Request(url, headers={"Authorization": f"Token {token}", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as r:
            page = json.load(r)
        rows += page.get("results", [])
        url = page.get("next")
    return rows


def flat(rec):
    return {k.split("/")[-1]: ([flat(x) if isinstance(x, dict) else x for x in v] if isinstance(v, list) else v) for k, v in rec.items()}


def num(v, default=0.0):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def stamp(v):
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def quarter(r):
    m = re.match(r"(\d{4})-(\d{2})", str(r.get("visit_date") or r.get("today") or r.get("_submission_time") or ""))
    return f"{m[1]} Q{(int(m[2]) + 2) // 3}" if m else None


def split(records):
    """Return (counted, real, test) with one record kept for each record ID."""
    real, test, best = [], [], {}
    for r in records:
        (real if r.get("record_type") == "real" else test).append(r)
    for i, r in enumerate(real):
        if r.get("final_status") != "completed":
            continue
        if (r.get("_validation_status") or {}).get("uid") == "validation_status_not_approved":
            continue
        k = r.get("uid") or f"row{i}"
        if k not in best or str(r.get("_submission_time")) > str(best[k].get("_submission_time")):
            best[k] = r
    return list(best.values()), real, test


def latest_by(rows, key, per_quarter=True):
    out = {}
    for r in rows:
        k = (r.get(key), quarter(r) if per_quarter else None)
        if k not in out or str(r.get("visit_date")) >= str(out[k].get("visit_date")):
            out[k] = r
    return list(out.values())


class Table:
    """Adds up numerator and denominator for all, each region and each level, then hides small groups."""

    def __init__(self):
        self.c = defaultdict(lambda: [0, 0])

    def add(self, key, r, hit, den=1, level=True):
        spots = [("", "")]
        if r.get("region") in REGIONS:
            spots.append((REGIONS[r["region"]], ""))
        if level and r.get("level") in LEVELS:
            spots.append(("", LEVELS[r["level"]]))
        for s in spots:
            self.c[(key, *s)][0] += hit
            self.c[(key, *s)][1] += den

    def rows(self, size=lambda n, d: d, mark=False):
        """With mark, hidden groups are listed with no number, so the page can say that something is missing."""
        hide = set()
        for key in {k[0] for k in self.c}:
            for axis in (1, 2):
                cells = [(k, size(*v)) for k, v in self.c.items() if k[0] == key and k[axis]]
                small = [k for k, z in cells if 0 < z < MIN]
                hide.update(small)
                rest = sorted((z, k) for k, z in cells if z >= MIN)
                if len(small) == 1 and rest:
                    hide.add(rest[0][1])
            if 0 < size(*self.c.get((key, "", ""), [0, 0])) < MIN:
                hide.update(k for k in self.c if k[0] == key)
        return [(k, None if k in hide else v) for k, v in sorted(self.c.items(), key=lambda x: str(x[0])) if (mark or k not in hide) and size(*v) > 0]


def build(raw, fast):
    data = {t: [flat(r) for r in raw.get(t, [])] for t in range(1, 10)}
    ok, tools, fw, last = {}, [], {}, None
    for t, recs in data.items():
        ok[t], real, test = split(recs)
        ids = Counter(r.get("uid") for r in real if r.get("uid"))
        for r in recs:
            s = stamp(r.get("_submission_time"))
            last = max(filter(None, [last, s]), default=None)
        tools.append(dict(tool=t, submissions=len(recs), real=len(real), test=len(test), counted=len(ok[t])))
        counted, seen = {id(r) for r in ok[t]}, set()
        for r in real:
            day, reg = str(r.get("visit_date") or r.get("today") or "")[:10], REGIONS.get(r.get("region"), "")
            f = fw.setdefault((t, day, reg), dict(tool=t, day=day, region=reg, completed=0, all=0, dup=0, nogps=0, fast=0))
            f["all"] += 1
            f["completed"] += id(r) in counted
            if r.get("uid") and ids[r["uid"]] > 1:
                f["dup"] += r["uid"] in seen
                seen.add(r["uid"])
            if t not in (4, 5):
                f["nogps"] += not r.get("start_geopoint")
            a, b = stamp(r.get("start")), stamp(r.get("end"))
            if a and b and r.get("final_status") == "completed":
                f["fast"] += (b - a).total_seconds() / 60 < fast.get(str(t), 0)

    I, N, B = Table(), Table(), Table()  # percentages, plain counts, breakdowns
    yes = lambda r, k: str(r.get(k)) == "1"

    # Tool 1: one record for each facility in each quarter
    for r in latest_by(ok[1], "facility_code"):
        q = quarter(r)
        if r.get("level") != "hc_ii":
            I.add(("R1", q), r, num(r.get("basic_ready")) == 1)
        I.add(("R2", q), r, num(r.get("mva_ok")) >= 1)
        I.add(("R3", q), r, num(r.get("nostock")) == 1)
        I.add(("R4", q), r, yes(r, "pac_area") and yes(r, "pac_private") and yes(r, "job_aids"))
        I.add(("R5", q), r, yes(r, "day_trained") and yes(r, "night_trained") and yes(r, "wkend_trained"))
        I.add(("T7", q), r, yes(r, "sup_quarter"))
    now = latest_by(ok[1], "facility_code", False)
    for r in now:
        for k, (a, label) in enumerate(SIGNALS):
            for chart, f in (("signal_done", f"sf_{a}_done"), ("signal_ready", f"sf_{a}_ready")):
                if r.get(f) is not None:
                    B.add((chart, k, label), r, yes(r, f), level=False)
        for k, (f, label) in enumerate(STOCK):
            B.add(("stock", k, label), r, num(r.get("mva_ok")) == 0 if f == "mva" else num(r.get(f)) > 0, level=False)
    for r in now:
        got = set(str(r.get("centre") or "").split())
        if r.get("level") == "regional_referral_hospital" and len(got - {"none_of_these"}) == 5:
            r["_centre"] = True
    centres = {r["region"] for r in now if r.get("_centre") and r.get("region")}

    # Tool 3
    for r in ok[3]:
        used = str(r.get("which") or "").lower().split()
        good = bool(used) and all(num(r.get(f"{x}_pass")) == 1 for x in used)
        if r.get("round") == "end_of_course":
            I.add(("T3", quarter(r)), r, good)
            for k, (c, label) in enumerate(CADRE):
                if r.get("cadre") == c:
                    B.add(("cadre", k, label), r, good, level=False)
        if r.get("round") == "6_months":
            I.add(("T4", quarter(r)), r, good)
        if "a" in used:
            for k, (s, label) in enumerate(STEPS):
                if r.get(f"a{s}") is not None:
                    B.add(("missed", k, label), r, not yes(r, f"a{s}"), level=False)

    # Tool 4
    for r in ok[4]:
        if num(r.get("proceed")) != 1:
            continue
        I.add(("Q8", quarter(r)), r, num(r.get("rc_score")) >= 8)
        d = r.get("d_total")
        if yes(r, "severe") and d in dict(DELAY):
            hit = d in DAY
            I.add(("C1", quarter(r)), r, hit)
            for k, (v, label) in enumerate(DELAY):
                B.add(("delay", k, label), r, d == v, level=False)
            age, groups = num(r.get("age")), ["Everyone"]
            groups.append("Under 20" if age < 20 else "20 to 34" if age < 35 else "35 and over")
            groups += ["Refugees"] * yes(r, "refugee") + ["Women with disabilities"] * (str(r.get("dis")) in ("3", "4"))
            for g in groups:
                B.add(("equity", ["Under 20", "20 to 34", "35 and over", "Refugees", "Women with disabilities", "Everyone"].index(g), g), r, hit, level=False)

    # Tool 5: the scale runs from 8 to 40, so its lowest third ends at 18
    for r in ok[5]:
        if num(r.get("proceed")) == 1 and r.get("stig_score") not in (None, ""):
            I.add(("C6", quarter(r)), r, num(r.get("stig_score")) <= 18, level=False)

    # Tool 6
    S = Table()
    for r in ok[6]:
        q, ev = quarter(r), r.get("evac")
        I.add(("Q2", q), r, num(r.get("std_all")) == 1)
        I.add(("Q3", q), r, yes(r, "a_vitals"))
        if ev in ("mva", "eva", "misoprostol", "sharp_curettage"):
            I.add(("Q4", q), r, ev != "sharp_curettage")
            S.add(("method", q, 0 if ev in ("mva", "eva") else 1 if ev == "misoprostol" else 2), r, 1, level=False)
        if ev == "mva" and str(r.get("a_pain")) in ("0", "1"):
            I.add(("Q5", q), r, yes(r, "a_pain"))
        if str(r.get("a_fp")) in ("0", "1"):
            I.add(("Q6", q), r, yes(r, "a_fp"))
        fp = MODERN.get(r.get("fp_given"))
        I.add(("Q7", q), r, bool(fp))
        if fp:
            for k, m in enumerate(["Injectable", "Implant", "Pills", "IUD", "Condoms", "Other"]):
                B.add(("fpmix", k, m), r, fp == m, level=False)
        if r.get("outcome") == "referred":
            I.add(("C2", q), r, r.get("ref_status") == "confirmed_arrived")
        for k, (f, label) in enumerate(STANDARDS):
            if str(r.get(f)) in ("0", "1"):
                B.add(("standards", k, label), r, yes(r, f), level=False)
        sev = [k for k, _ in SEVERITY]
        if r.get("severity") in sev:
            S.add(("severity", q, sev.index(r["severity"])), r, 1, level=False)

    # Tool 7: one check for each facility in each quarter
    for r in latest_by(ok[7], "facility_code"):
        q = quarter(r)
        I.add(("D1", q), r, yes(r, "rep_ontime") and yes(r, "rep_full"))
        I.add(("D2", q), r, num(r.get("dq_ok")) == 1)
        I.add(("D3", q), r, yes(r, "dq_review"))

    # Tool 8: activity totals, not about single people
    pre, post = defaultdict(list), defaultdict(list)
    for r in ok[8]:
        q, a, people = quarter(r), r.get("atype"), num(r.get("n_f")) + num(r.get("n_m"))
        for code, act, v in (("T1", "provider_core_course", num(r.get("n_cert"))), ("T2", "training_of_trainers", num(r.get("n_cert"))),
                             ("C3", "vht_or_chw_orientation", people), ("C4", "leader_training", people),
                             ("C5", "community_awareness_activity", num(r.get("com_f")) + num(r.get("com_m"))),
                             ("D4", "research_study_completed", 1), ("D5", "brief_or_product_shared", 1)):
            if a == act:
                N.add((code, q), r, int(v), level=False)
        for c in r.get("cert") or []:
            if c.get("pre") is not None and c.get("post") is not None:
                pre[q].append(num(c["pre"]) * 5)
                post[q].append(num(c["post"]) * 5)

    ind = [dict(code=k[0][0], quarter=k[0][1], region=k[1], level=k[2], num=int(v[0]), den=v[1]) for k, v in I.rows()]
    ind += [dict(code=k[0][0], quarter=k[0][1], region=k[1], level=k[2], num=int(v[0]), den=None) for k, v in N.rows(lambda n, d: MIN if d else 0)]
    for q in pre:
        if len(pre[q]) >= MIN:
            ind.append(dict(code="T6", quarter=q, region="", level="", num=round(sum(post[q]) / len(post[q]) - sum(pre[q]) / len(pre[q])), den=None))
    funded = {r["district"] for r in ok[9] if yes(r, "plan") and yes(r, "budget") and r.get("district")}
    qs = sorted({i["quarter"] for i in ind if i["quarter"]})
    if qs:
        ind += [dict(code=c, quarter=qs[-1], region="", level="", num=n, den=None) for c, n in (("S1", len(centres)), ("S2", len(funded))) if n]

    names = {"severity": SEVERITY, "method": METHOD}
    return dict(
        updated=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        latest_submission=last.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if last else None,
        rule="Real records with final status Completed. Test records are left out. Groups under 5 are hidden.",
        tools=tools, quarters=qs, ind=ind,
        bd=[dict(chart=k[0][0], sort=k[0][1], label=k[0][2], region=k[1], num=int(v[0]), den=v[1]) for k, v in B.rows()],
        tr=[dict(chart=k[0][0], quarter=k[0][1], sort=k[0][2], label=names[k[0][0]][k[0][2]][1], region=k[1], n=int(v[0]) if v else None) for k, v in S.rows(lambda n, d: n, mark=True)],
        fw=sorted(fw.values(), key=lambda f: (f["tool"], f["day"], f["region"])))


def main():
    token = os.environ.get("KOBO_TOKEN")
    if not token:
        print("KOBO_TOKEN is not set: add it under Settings > Secrets and variables > Actions.")
        return 2
    with open(os.path.join(HERE, "kobo_config.json")) as f:
        cfg = json.load(f)
    server = os.environ.get("KOBO_SERVER") or "https://kf.kobotoolbox.org"
    out = build({int(t): fetch(server, token, uid) for t, uid in cfg["assets"].items()}, cfg["fast_minutes"])
    with open(sys.argv[1] if len(sys.argv) > 1 else "live.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("Submissions:", sum(t["submissions"] for t in out["tools"]), "counted:", sum(t["counted"] for t in out["tools"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
