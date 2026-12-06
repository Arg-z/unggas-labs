#!/usr/bin/env python3
"""K2 — Independent numerical verification harness for Product 004 (egg-quality).

Re-derives every record of the engine dump from the equations in
research/egg-quality/SCIENTIFIC_FORMULA_REGISTRY.md (registry version 1.0.0),
using numpy/scipy for the statistics. This file is written from the registry
document, not ported from the TypeScript sources.

Equations implemented (transcribed from the registry):
  EQ-F-001  SI  = (W / L) * 100                                  [%]
  EQ-F-002  Dg  = cbrt(L * W^2)                                  [mm]
  EQ-F-003  S   = pi * Dg^2            (mm^2 -> cm^2, /100)      [cm2]  estimate
  EQ-F-004  V   = (pi/6) * L * W^2     (mm^3 -> cm^3, /1000)     [cm3]  estimate
  EQ-F-005  Phi = (Dg / L) * 100                                 [%]
  EQ-F-006  rho = m / V                                          [g/cm3]
  EQ-F-007  rho = (m_air / m_sub) * rho_water(T); documented rho_water(20C) =
            0.998 g/cm3 only; output g/L (= g/cm3 * 1000)         [g/L]
  EQ-F-008  ESA = 3.9782 * W^0.7056                              [cm2]  estimate, chicken only
  EQ-F-010  HU  = 100 * log10(H + 7.57 - 1.7 * W^0.37)           [HU]
  EQ-F-012  AI  = H_alb / ((L_alb + W_alb)/2) * 100              [%]
  EQ-F-013  YI  = H_yolk / D_yolk                                [ratio]
  EQ-F-014  albumen % = (albumen / egg) * 100                    [%]
  EQ-F-015  yolk %     = (yolk / egg) * 100                      [%]
  EQ-F-016  Y:A = yolk / albumen                                 [ratio]
  EQ-F-017  albumen = egg - yolk - shell                         [g]
  EQ-F-020  tbar = sum(t_i) / N, N >= 2                          [mm]
  EQ-F-021  shell %    = (shell / egg) * 100                     [%]
  EQ-F-022  SWUSA = shell[mg] / SA[cm2]                          [mg/cm2] estimate
  EQ-X-001  USDA HU band (chicken only): >=72 AA, >=60 A, else B
  EQ-X-002  USDA weight class (chicken only): oz/dozen = g*12/28.3495 vs
            individual-egg minimums 29/26/23/20/17, Peewee lot minimum 15

Stats: mean, median, sample (n-1) or population variance, SD, SE, min, max,
range, type-7 quantiles (numpy 'linear'), IQR, CV% (sign preserved; undefined
at mean == 0), Tukey 1.5*IQR outlier review flags. Correlations: Pearson and
Spearman (midrank ties) with pairwise complete pairs, cross-checked against
scipy.stats.

Statuses reproduced: ok / estimate / missing-input / domain-error /
species-gated / skipped / interpretation.
"""
import json
import math
import sys
from collections import defaultdict

import numpy as np
from scipy import stats as sps

DUMP_PATH = "/tmp/eq-engine-dump.json"
OUT_PATH = "/tmp/eq-verification-result.json"

# ---------------------------------------------------------------- tolerances
# Defined before any comparison (K2 step 3). Deterministic formulas: the same
# IEEE-754 double operations are expected, so agreement should be at the ulp
# level; 1e-9 relative (1e-12 absolute for near-zero) allows a few ulp of libm
# divergence between JS Math.* and C libm. Stats vs numpy/scipy: same.
REL_TOL = 1e-9
ABS_TOL = 1e-12
# EQ-F-020 is a plain ordered sum of three doubles and division by 3 — bitwise
# equality is expected with the same operation order.
BITWISE_EXPECTED = {"EQ-F-020"}

PERCENT = 100.0
WATER_DENSITY_20C = 0.998          # g/cm3, registry EQ-F-007 (calil-2026)
ARCHIMEDES_REF_T = 20              # degC
ESA_A, ESA_B = 3.9782, 0.7056      # registry EQ-F-008
HU_A, HU_B, HU_C = 7.57, 1.7, 0.37 # registry EQ-F-010
MG_PER_G = 1000.0
GRAMS_PER_OUNCE = 28.3495
EGGS_PER_DOZEN = 12
USDA_INDIVIDUAL_MIN = {"jumbo": 29, "extra-large": 26, "large": 23, "medium": 20, "small": 17}
USDA_PEEWEE_LOT_MIN = 15

# species scope per formula (registry speciesScope; only probed species used)
SCOPE = {
    "EQ-F-001": {"chicken": "approved", "quail": "approved", "goose": "approved"},
    "EQ-F-002": {"chicken": "approved", "quail": "outside", "goose": "approved"},
    "EQ-F-003": {"chicken": "approved", "quail": "outside", "goose": "approved"},
    "EQ-F-004": {"chicken": "approved", "quail": "outside", "goose": "approved"},
    "EQ-F-005": {"chicken": "approved", "quail": "outside", "goose": "approved"},
    "EQ-F-006": {"chicken": "approved", "quail": "approved", "goose": "approved"},
    "EQ-F-007": {"chicken": "approved", "quail": "outside", "goose": "blocked"},
    "EQ-F-008": {"chicken": "approved", "quail": "blocked", "goose": "blocked"},
    "EQ-F-010": {"chicken": "approved", "quail": "approved", "goose": "blocked"},
    "EQ-F-012": {"chicken": "approved", "quail": "outside", "goose": "blocked"},
    "EQ-F-013": {"chicken": "approved", "quail": "outside", "goose": "blocked"},
    "EQ-F-014": {"chicken": "approved", "quail": "approved", "goose": "approved"},
    "EQ-F-015": {"chicken": "approved", "quail": "approved", "goose": "approved"},
    "EQ-F-016": {"chicken": "approved", "quail": "approved", "goose": "approved"},
    "EQ-F-017": {"chicken": "approved", "quail": "approved", "goose": "approved"},
    "EQ-F-020": {"chicken": "approved", "quail": "approved", "goose": "approved"},
    "EQ-F-021": {"chicken": "approved", "quail": "outside", "goose": "approved"},
    "EQ-F-022": {"chicken": "approved", "quail": "blocked", "goose": "blocked"},
    "EQ-X-001": {"chicken": "reference", "quail": "reference", "goose": "reference"},
    "EQ-X-002": {"chicken": "reference", "quail": "reference", "goose": "reference"},
}
ESTIMATE_FORMULAS = {"EQ-F-003", "EQ-F-004", "EQ-F-008", "EQ-F-022"}

class Unstable(Exception):
    """Controlled outcome carrying status + payload, mirrors the typed results."""

def bad(status, **kw):
    raise Unstable(status, kw)

def val(v):
    return {"status": "defined", "value": v}

def undef(reason):
    return {"status": "undefined", "reason": reason}

def q7(sorted_vals, p):
    """Type-7 quantile: linear interpolation on (n-1)p."""
    n = len(sorted_vals)
    if n == 0:
        return None
    if n == 1:
        return sorted_vals[0]
    h = (n - 1) * p
    lo = math.floor(h)
    hi = min(lo + 1, n - 1)
    return sorted_vals[lo] + (h - lo) * (sorted_vals[hi] - sorted_vals[lo])

def compute_stats(values, basis):
    valid = [v for v in values if v is not None and math.isfinite(v)]
    missing = sum(1 for v in values if v is None)
    invalid = sum(1 for v in values if v is not None and not math.isfinite(v))
    out = {"n": len(valid), "missing": missing, "invalid": invalid}
    n = len(valid)
    if n == 0:
        for k in ("mean", "median", "variance", "standardDeviation", "standardError",
                  "min", "max", "range", "q1", "q3", "iqr", "cvPercent"):
            out[k] = undef("no-observations")
        out["outliers"] = []
        return out
    s = sorted(valid)
    mean = sum(valid) / n
    out["mean"] = val(mean)
    out["median"] = val(q7(s, 0.5))
    out["min"] = val(s[0])
    out["max"] = val(s[-1])
    out["range"] = val(s[-1] - s[0])
    q1, q3 = q7(s, 0.25), q7(s, 0.75)
    out["q1"], out["q3"] = val(q1), val(q3)
    out["iqr"] = val(q3 - q1)
    if n >= 2:
        denom = (n - 1) if basis == "sample" else n
        variance = sum((v - mean) ** 2 for v in valid) / denom
        sd = math.sqrt(variance)
        out["variance"] = {"status": "defined", "value": variance, "basis": basis}
        out["standardDeviation"] = {"status": "defined", "value": sd, "basis": basis}
        if basis == "sample":
            out["standardError"] = {"status": "defined", "value": sd / math.sqrt(n), "basis": basis}
        else:
            out["standardError"] = undef("not-applicable")
        if mean == 0:
            out["cvPercent"] = undef("mean-zero")
        else:
            out["cvPercent"] = {"status": "defined", "value": sd / mean * 100.0, "basis": basis}
    else:
        for k in ("variance", "standardDeviation", "standardError", "cvPercent"):
            out[k] = undef("insufficient-n")
    lower, upper = q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)
    outliers = []
    for i, v in enumerate(values):
        if v is None or not math.isfinite(v):
            continue
        if v < lower:
            outliers.append({"index": i, "value": v, "direction": "low", "fence": lower})
        elif v > upper:
            outliers.append({"index": i, "value": v, "direction": "high", "fence": upper})
    out["outliers"] = outliers
    return out

def midranks(xs):
    order = sorted(range(len(xs)), key=lambda i: xs[i])
    ranks = [0.0] * len(xs)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and xs[order[j + 1]] == xs[order[i]]:
            j += 1
        avg = (i + j) / 2.0 + 1.0
        for k in range(i, j + 1):
            ranks[order[k]] = avg
        i = j + 1
    return ranks

def pearson(xs, ys):
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    sxx = sum((x - mx) ** 2 for x in xs)
    syy = sum((y - my) ** 2 for y in ys)
    if sxx == 0 or syy == 0:
        return None
    return sxy / math.sqrt(sxx * syy)

def compute_correlation(x, y, method):
    pairs = [(a, b) for a, b in zip(x, y) if a is not None and b is not None and math.isfinite(a) and math.isfinite(b)]
    res = {
        "pairsUsed": len(pairs),
        "reason": None,
        "xMissing": sum(1 for a in x if a is None),
        "yMissing": sum(1 for b in y if b is None),
        "xInvalid": sum(1 for a in x if a is not None and not math.isfinite(a)),
        "yInvalid": sum(1 for b in y if b is not None and not math.isfinite(b)),
    }
    if not pairs:
        return {**res, "status": "undefined", "reason": "no-observations"}
    xs = [p[0] for p in pairs]
    ys = [p[1] for p in pairs]
    if method == "spearman":
        xs, ys = midranks(xs), midranks(ys)
    c = pearson(xs, ys)
    if c is None:
        return {**res, "status": "undefined", "reason": "zero-variance"}
    return {"status": "defined", "coefficient": c, **res}

# ------------------------------------------------------------- formula bodies
def f001(m):  # SI
    L, W = m["eggLength"], m["eggWidth"]
    if W > L:
        bad("domain-error", code="impossible-relation")
    return (W / L) * PERCENT

def cbrt(x):
    # Newton-refined cube root: a plain libm cbrt can be 1 ulp off, which flips
    # the strict Dg <= L domain comparison on perfect cubes (e.g. 45 x 45^2).
    r = math.cbrt(x)
    for _ in range(3):
        r = (2.0 * r + x / (r * r)) / 3.0
    return r

def f002(m):  # Dg
    L, W = m["eggLength"], m["eggWidth"]
    return cbrt(L * W * W)

def f003(dg):  # S cm^2
    area_mm2 = math.pi * dg * dg
    return area_mm2 / 100.0

def f004(m):  # V cm^3
    L, W = m["eggLength"], m["eggWidth"]
    return (math.pi / 6.0) * L * W * W / 1000.0

def f005(dg, m):  # Phi
    L = m["eggLength"]
    if dg > L:
        bad("domain-error", code="impossible-relation")
    return (dg / L) * PERCENT

def f006(m):  # rho g/cm3
    return m["eggWeight"] / m["eggVolume"]

def f007(m):  # rho g/L (Archimedes)
    air, sub, t = m["eggWeight"], m["submergedWeight"], m["waterTemperatureC"]
    if sub <= 0:
        bad("domain-error", code="impossible-relation")
    if t != ARCHIMEDES_REF_T:
        bad("domain-error", code="unknown-water-density")
    return (air / sub) * WATER_DENSITY_20C * 1000.0

def f008(m):  # ESA cm2, chicken only
    return ESA_A * math.pow(m["eggWeight"], ESA_B)

def resolve_albumen_height(readings, points):
    # Protocol rule: 1 point -> exactly one reading; 3 points -> the mean of the
    # located readings; a contradiction is a domain error, never a guess.
    located = [r for r in readings if r is not None and math.isfinite(r)]
    if len(located) == 1:
        if points == 3:
            bad("domain-error", code="protocol-reading-count")
        return located[0]
    if len(located) > 1:
        if points == 1:
            bad("domain-error", code="protocol-reading-count")
        if points == 3 and len(located) != 3:
            bad("domain-error", code="protocol-reading-count")
        return sum(located) / len(located)
    bad("missing-input", inputs=["albumenHeight"])

def f010(m, readings, points):  # HU
    h = resolve_albumen_height(readings, points)
    w = m["eggWeight"]
    if h <= 0:
        bad("domain-error", code="log-domain")
    arg = h + HU_A - HU_B * math.pow(w, HU_C)
    if not arg > 0:
        bad("domain-error", code="log-domain")
    return PERCENT * math.log10(arg)

def f012(m, readings, points):  # AI %
    h = resolve_albumen_height(readings, points)
    mean_dim = (m["albumenLength"] + m["albumenWidth"]) / 2.0
    if h <= 0:
        bad("domain-error", code="non-positive-input")
    return (h / mean_dim) * PERCENT

def f013(m):  # YI ratio
    h, d = m["yolkHeight"], m["yolkDiameter"]
    if h > d:
        bad("domain-error", code="impossible-relation")
    return h / d

def f014(m): return m["albumenWeight"] / m["eggWeight"] * PERCENT
def f015(m): return m["yolkWeight"] / m["eggWeight"] * PERCENT
def f016(m): return m["yolkWeight"] / m["albumenWeight"]

def f017(m):  # albumen by difference
    egg, yolk, shell = m["eggWeight"], m["yolkWeight"], m["shellWeight"]
    albumen = egg - (yolk + shell)
    if albumen <= 0:
        bad("domain-error", code="impossible-relation")
    return albumen

def f020(readings):  # mean thickness
    located = [r["value"] for r in readings if r.get("value") is not None]
    if not located:
        bad("missing-input", inputs=["shellThickness"])
    if len(located) < 2:
        bad("domain-error", code="protocol-reading-count")
    if any(v <= 0 for v in located):
        bad("domain-error", code="non-positive-input")
    return sum(located) / len(located)

def f021(m):
    shell, egg = m["shellWeight"], m["eggWeight"]
    if shell > egg:
        bad("domain-error", code="impossible-relation")
    return shell / egg * PERCENT

def usda_hu_band(hu):
    if hu >= 72: return "AA", "firm (AA)"
    if hu >= 60: return "A", "reasonably firm (A)"
    return "B", "weak and watery (B)"

def usda_weight_class(egg_g):
    oz = egg_g * EGGS_PER_DOZEN / GRAMS_PER_OUNCE
    labels = {"jumbo": "Jumbo", "extra-large": "Extra Large", "large": "Large",
              "medium": "Medium", "small": "Small", "peewee": "Peewee",
              "outside-standard": "Outside the AMS 56 classes"}
    for cls, minimum in USDA_INDIVIDUAL_MIN.items():
        if oz >= minimum:
            return cls, labels[cls]
    if oz >= USDA_PEEWEE_LOT_MIN:
        return "peewee", labels["peewee"]
    return "outside-standard", labels["outside-standard"]

# ------------------------------------------------------------------- driver
def parse_case(case_id):
    parts = case_id.split(":")
    fid = parts[0]
    variant = ":".join(parts[1:])
    return fid, variant

def gate_warning_codes(fid, species, elected):
    scope = SCOPE[fid][species]
    codes = []
    if scope == "approved" or scope == "reference":
        if scope == "reference" and species != "chicken":
            bad("species-gated")  # chicken-reference cannot be elected
        return codes
    if scope == "reference":
        # chicken-reference: hard gate, election never overrides it
        bad("species-gated")
    if scope == "blocked":
        if elected:
            codes.append("species-elected-outside-scope")
        else:
            bad("species-gated")
    else:  # outside-validated-scope
        codes.append("species-outside-validated-scope")
    return codes

def evaluate_formula(fid, rec):
    inp = rec["inputs"]
    species = inp["species"]
    elected = inp.get("electOutsideScope", False)
    m = dict(inp["measurements"])  # scalar canonical values present
    points = inp.get("albumenHeightPoints", 3)
    variant = rec["caseId"].split(":", 1)[1]
    # Albumen height: the dump carries located readings under the 3-point
    # protocol, else the single conventional-point scalar.
    height_readings = inp.get("albumenHeightReadings") or (
        [m["albumenHeight"]] if "albumenHeight" in m else []
    )

    body_codes = []
    value = None
    missing = []
    label = None

    def need(*fields):
        absent = [f for f in fields if f not in m]
        if absent:
            bad("missing-input", inputs=absent)
        for f in fields:
            if not math.isfinite(m[f]):
                bad("domain-error", code="invalid-measurement")
        for f in fields:
            if m[f] <= 0 and not (fid in ("EQ-F-010", "EQ-F-012") and f == "albumenHeight"):
                bad("domain-error", code="non-positive-input")

    # Attempt rules (batch API): a formula whose inputs are all absent is
    # skipped, reported but not evaluated.
    at = {
        "EQ-F-001": ("eggLength", "eggWidth"),
        "EQ-F-002": ("eggLength", "eggWidth"),
        "EQ-F-003": ("eggLength", "eggWidth"),
        "EQ-F-004": ("eggLength", "eggWidth"),
        "EQ-F-005": ("eggLength", "eggWidth"),
        "EQ-F-006": ("eggWeight", "eggVolume"),
        "EQ-F-007": ("submergedWeight",),
        "EQ-F-008": ("eggWeight",),
        "EQ-F-010": ("albumenHeight",),
        "EQ-F-012": ("albumenHeight", "albumenLength", "albumenWidth"),
        "EQ-F-013": ("yolkHeight", "yolkDiameter"),
        "EQ-F-014": ("albumenWeight",),
        "EQ-F-015": ("yolkWeight",),
        "EQ-F-016": ("yolkWeight", "albumenWeight"),
        "EQ-F-017": ("shellWeight",),
        "EQ-F-020": ("shellThickness",),
        "EQ-F-021": ("shellWeight",),
        "EQ-F-022": ("shellWeight",),
    }
    if fid in at and not any(f in m for f in at[fid]):
        return {"status": "skipped", "warningCodes": [], "missingInputs": []}
    gate_codes: list = []
    try:
        gate_codes = gate_warning_codes(fid, species, elected)
        if fid == "EQ-F-001":
            need("eggLength", "eggWidth"); value = f001(m); body_codes = []
        elif fid == "EQ-F-002":
            need("eggLength", "eggWidth"); value = f002(m)
        elif fid == "EQ-F-003":
            if "eggLength" not in m or "eggWidth" not in m:
                bad("missing-input", inputs=["geometricMeanDiameterMm"])
            value = f003(f002(m))
        elif fid == "EQ-F-004":
            need("eggLength", "eggWidth"); value = f004(m)
        elif fid == "EQ-F-005":
            if "eggLength" not in m or "eggWidth" not in m:
                bad("missing-input", inputs=["geometricMeanDiameterMm"] if "eggWidth" not in m else ["geometricMeanDiameterMm", "eggLength"])
            value = f005(f002(m), m)
        elif fid == "EQ-F-006":
            absent = [f for f in ("eggWeight", "eggVolume") if f not in m]
            if absent: bad("missing-input", inputs=absent)
            need("eggWeight", "eggVolume"); value = f006(m)
        elif fid == "EQ-F-007":
            need("eggWeight", "submergedWeight", "waterTemperatureC")
            value = f007(m); body_codes = ["prerequisite-not-recorded"]
        elif fid == "EQ-F-008":
            need("eggWeight"); value = f008(m)
        elif fid == "EQ-F-010":
            if "albumenHeight" not in m:
                bad("missing-input", inputs=["albumenHeight"])
            if not height_readings:
                bad("missing-input", inputs=["albumenHeight"])
            # protocol resolution happens first in the batch contract
            resolve_albumen_height(height_readings, points)
            if "eggWeight" not in m:
                bad("missing-input", inputs=["eggWeight"])
            value = f010(m, height_readings, points)
        elif fid == "EQ-F-012":
            if not height_readings:
                bad("missing-input", inputs=["albumenHeight"])
            resolve_albumen_height(height_readings, points)
            need("albumenLength", "albumenWidth"); value = f012(m, height_readings, points)
        elif fid == "EQ-F-013":
            need("yolkHeight", "yolkDiameter"); value = f013(m)
        elif fid == "EQ-F-014":
            need("albumenWeight", "eggWeight"); value = f014(m)
        elif fid == "EQ-F-015":
            need("yolkWeight", "eggWeight"); value = f015(m)
        elif fid == "EQ-F-016":
            need("yolkWeight", "albumenWeight"); value = f016(m)
        elif fid == "EQ-F-017":
            need("eggWeight", "yolkWeight", "shellWeight"); value = f017(m); body_codes = ["by-difference"]
        elif fid == "EQ-F-020":
            value = f020(inp["thicknessReadings"])
        elif fid == "EQ-F-021":
            need("shellWeight", "eggWeight"); value = f021(m)
        elif fid == "EQ-F-022":
            if "shellWeight" not in m:
                bad("missing-input", inputs=["shellWeight"])
            if species == "chicken":
                if "eggWeight" not in m:
                    bad("missing-input", inputs=["surfaceAreaCm2"])
                area = f008(m)
            else:
                if "eggLength" not in m or "eggWidth" not in m:
                    bad("missing-input", inputs=["surfaceAreaCm2"])
                area = f003(f002(m))
            value = m["shellWeight"] * MG_PER_G / area
            body_codes = ["estimate"]
        elif fid == "EQ-X-001":
            # HU comes from EQ-F-010 under the same protocol rule. The dump's
            # interpretation-branch inputs omit albumenHeightPoints; recover it
            # from the caseId contract (single-point variant -> 1, else 3).
            if not height_readings:
                bad("missing-input", inputs=["albumenHeight"])
            hu_points = 1 if variant == "single-point-albumen" else points
            try:
                hu = f010(m, height_readings, hu_points)
            except Unstable:
                bad("missing-input", inputs=["albumenHeight"])
            _, label = usda_hu_band(hu)
            body_codes = ["not-a-grade", "temperature-not-recorded"]
        elif fid == "EQ-X-002":
            if "eggWeight" not in m:
                bad("missing-input", inputs=["eggWeight"])
            _, label = usda_weight_class(m["eggWeight"])
            body_codes = ["not-a-grade", "single-egg-basis"]
        else:
            raise AssertionError("unhandled formula " + fid)
    except Unstable as u:
        status, payload = u.args
        out = {"status": status}
        out["warningCodes"] = gate_codes
        if status == "missing-input":
            out["missingInputs"] = payload.get("inputs", [])
        return out

    status = "estimate" if fid in ESTIMATE_FORMULAS else "ok"
    if fid == "EQ-F-020" and species != "chicken":
        pass  # approved for all species
    codes = gate_codes + (body_codes if not (fid in ESTIMATE_FORMULAS) else body_codes + ["estimate"]) \
        if False else gate_codes + body_codes
    if fid in ESTIMATE_FORMULAS and "estimate" not in codes and fid != "EQ-F-022":
        codes = codes + ["estimate"]
    out = {"status": status, "value": value, "warningCodes": codes, "missingInputs": []}
    if label is not None:
        out["status"] = "interpretation"
        out["interpretationLabel"] = label
        out["value"] = None
    return out

def close(a, b):
    if a == b:
        return True, 0.0, 0.0
    diff = abs(a - b)
    scale = max(abs(a), abs(b), 1e-300)
    rel = diff / scale
    ok = diff <= ABS_TOL or rel <= REL_TOL
    return ok, diff, rel

def main():
    dump = json.load(open(DUMP_PATH))
    per_formula = defaultdict(lambda: {"checks": 0, "passed": 0, "maxAbs": 0.0, "maxRel": 0.0,
                                       "bitwise": 0, "numeric": 0, "mismatches": []})
    for rec in dump["records"]:
        fid = rec["formulaId"]
        agg = per_formula[fid]
        expected = evaluate_formula(fid, rec)
        actual = rec["output"]
        case = rec["caseId"]

        def check(name, exp, act):
            agg["checks"] += 1
            if exp == act:
                agg["passed"] += 1
            else:
                agg["mismatches"].append({
                    "case": case, "check": name,
                    "expected": exp, "actual": act,
                })

        check("status", expected.get("status"), actual["status"])
        if "interpretationLabel" in expected:
            check("interpretationLabel", expected["interpretationLabel"], actual.get("interpretationLabel"))
        else:
            check("warningCodes", expected.get("warningCodes", []), actual.get("warningCodes", []))
            check("missingInputs", expected.get("missingInputs", []), actual.get("missingInputs", []))
            exp_v, act_v = expected.get("value"), actual["value"]
            if expected.get("status") in ("ok", "estimate"):
                agg["numeric"] += 1
                ok, diff, rel = close(exp_v, act_v)
                agg["checks"] += 1
                if ok:
                    agg["passed"] += 1
                    if fid in BITWISE_EXPECTED and exp_v == act_v:
                        agg["bitwise"] += 1
                    agg["maxAbs"] = max(agg["maxAbs"], diff)
                    agg["maxRel"] = max(agg["maxRel"], rel)
                else:
                    agg["mismatches"].append({"case": case, "check": "value",
                                              "expected": exp_v, "actual": act_v,
                                              "absDev": diff, "relDev": rel})
            else:
                check("valueIsNull", None, act_v)

    # ---- stats ----
    stats_agg = {"checks": 0, "passed": 0, "maxAbs": 0.0, "maxRel": 0.0, "mismatches": []}
    NUMERIC_KEYS = ["mean", "median", "variance", "standardDeviation", "standardError",
                    "min", "max", "range", "q1", "q3", "iqr", "cvPercent"]
    for rec in dump["statistics"]:
        values = rec["inputs"]["values"]
        basis = rec["inputs"]["varianceBasis"]
        exp = compute_stats(values, basis)
        act = rec["output"]
        case = rec["caseId"]
        for k in ("n", "missing", "invalid"):
            stats_agg["checks"] += 1
            if exp[k] == act[k]:
                stats_agg["passed"] += 1
            else:
                stats_agg["mismatches"].append({"case": case, "check": k,
                                                "expected": exp[k], "actual": act[k]})
        for k in NUMERIC_KEYS:
            e, a = exp[k], act[k]
            stats_agg["checks"] += 1
            if e["status"] != a["status"] or e.get("reason") != a.get("reason"):
                stats_agg["mismatches"].append({"case": case, "check": k,
                                                "expected": {"status": e["status"], "reason": e.get("reason")},
                                                "actual": {"status": a["status"], "reason": a.get("reason")}})
                continue
            if e["status"] == "defined":
                ok, diff, rel = close(e["value"], a["value"])
                if ok:
                    stats_agg["passed"] += 1
                    stats_agg["maxAbs"] = max(stats_agg["maxAbs"], diff)
                    stats_agg["maxRel"] = max(stats_agg["maxRel"], rel)
                else:
                    stats_agg["mismatches"].append({"case": case, "check": k,
                                                    "expected": e["value"], "actual": a["value"],
                                                    "absDev": diff, "relDev": rel})
            else:
                stats_agg["passed"] += 1
        # outliers
        stats_agg["checks"] += 1
        eo = [{"index": o["index"], "value": o["value"], "direction": o["direction"],
               "fence": o["fence"]} for o in exp["outliers"]]
        ao = [{"index": o["index"], "value": o["value"], "direction": o["direction"],
               "fence": o["fence"]} for o in act["outliers"]]
        same = len(eo) == len(ao) and all(
            x["index"] == y["index"] and x["direction"] == y["direction"]
            and close(x["value"], y["value"])[0] and close(x["fence"], y["fence"])[0]
            for x, y in zip(eo, ao))
        if same:
            stats_agg["passed"] += 1
        else:
            stats_agg["mismatches"].append({"case": case, "check": "outliers",
                                            "expected": eo, "actual": ao})
        # variance basis label
        for k in ("variance", "standardDeviation", "standardError", "cvPercent"):
            if exp[k]["status"] == "defined" and act[k]["status"] == "defined":
                stats_agg["checks"] += 1
                if exp[k].get("basis") == act[k].get("basis"):
                    stats_agg["passed"] += 1
                else:
                    stats_agg["mismatches"].append({"case": case, "check": k + ".basis",
                                                    "expected": exp[k].get("basis"),
                                                    "actual": act[k].get("basis")})
        # cross-check quantiles against numpy (independent of my q7)
        valid = [v for v in values if v is not None and math.isfinite(v)]
        if len(valid) >= 2:
            for p, k in ((0.25, "q1"), (0.5, "median"), (0.75, "q3")):
                npq = float(np.percentile(np.asarray(valid, dtype=float), p * 100, method="linear"))
                stats_agg["checks"] += 1
                ok, _, _ = close(npq, act[k]["value"])
                if ok:
                    stats_agg["passed"] += 1
                else:
                    stats_agg["mismatches"].append({"case": case, "check": f"numpy-{k}",
                                                    "expected": npq, "actual": act[k]["value"]})

    # ---- correlations ----
    corr_agg = {"checks": 0, "passed": 0, "maxAbs": 0.0, "maxRel": 0.0, "mismatches": []}
    for rec in dump["correlations"]:
        x, y, method = rec["inputs"]["x"], rec["inputs"]["y"], rec["inputs"]["method"]
        exp = compute_correlation(x, y, method)
        act = rec["output"]
        case = rec["caseId"]
        for k in ("pairsUsed", "xMissing", "yMissing", "xInvalid", "yInvalid", "reason"):
            corr_agg["checks"] += 1
            if exp[k] == act[k]:
                corr_agg["passed"] += 1
            else:
                corr_agg["mismatches"].append({"case": case, "check": k,
                                               "expected": exp[k], "actual": act[k]})
        corr_agg["checks"] += 1
        if exp["status"] != act["status"] or exp.get("reason") != act.get("reason"):
            corr_agg["mismatches"].append({"case": case, "check": "status",
                                           "expected": {"status": exp["status"], "reason": exp.get("reason")},
                                           "actual": {"status": act["status"], "reason": act.get("reason")}})
        elif exp["status"] == "defined":
            ok, diff, rel = close(exp["coefficient"], act["coefficient"])
            if ok:
                corr_agg["passed"] += 1
                corr_agg["maxAbs"] = max(corr_agg["maxAbs"], diff)
                corr_agg["maxRel"] = max(corr_agg["maxRel"], rel)
            else:
                corr_agg["mismatches"].append({"case": case, "check": "coefficient",
                                               "expected": exp["coefficient"], "actual": act["coefficient"],
                                               "absDev": diff, "relDev": rel})
        else:
            corr_agg["passed"] += 1
        # scipy cross-check for defined spearman
        if method == "spearman" and act["status"] == "defined":
            pairs = [(a, b) for a, b in zip(x, y) if a is not None and b is not None]
            if len(pairs) >= 2:
                rho = float(sps.spearmanr([p[0] for p in pairs], [p[1] for p in pairs]).statistic)
                corr_agg["checks"] += 1
                ok, _, _ = close(rho, act["coefficient"])
                if ok:
                    corr_agg["passed"] += 1
                else:
                    corr_agg["mismatches"].append({"case": case, "check": "scipy-spearman",
                                                   "expected": rho, "actual": act["coefficient"]})

    result = {
        "tolerances": {"relTol": REL_TOL, "absTol": ABS_TOL,
                       "bitwiseExpected": sorted(BITWISE_EXPECTED)},
        "formulas": {k: v for k, v in sorted(per_formula.items())},
        "stats": stats_agg,
        "correlations": corr_agg,
    }
    totals = {"checks": 0, "passed": 0}
    for agg in list(per_formula.values()) + [stats_agg, corr_agg]:
        totals["checks"] += agg["checks"]
        totals["passed"] += agg["passed"]
    result["totals"] = totals
    json.dump(result, open(OUT_PATH, "w"), indent=1)
    print("TOTALS", totals["passed"], "/", totals["checks"])
    for fid, agg in sorted(per_formula.items()):
        print(f"{fid}: {agg['passed']}/{agg['checks']} numeric={agg['numeric']} "
              f"maxRel={agg['maxRel']:.3g} bitwise={agg['bitwise']} mismatches={len(agg['mismatches'])}")
    print(f"stats: {stats_agg['passed']}/{stats_agg['checks']} maxRel={stats_agg['maxRel']:.3g} mm={len(stats_agg['mismatches'])}")
    print(f"corr:  {corr_agg['passed']}/{corr_agg['checks']} maxRel={corr_agg['maxRel']:.3g} mm={len(corr_agg['mismatches'])}")

if __name__ == "__main__":
    main()
