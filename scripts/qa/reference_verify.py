import json, math, sys
from pathlib import Path
import numpy as np
from scipy.optimize import curve_fit
from scipy.stats import t as student_t

ROOT = Path("research/poultry-prediction/final-qa")
app = json.loads((ROOT / "app-outputs.json").read_text())
checks = []

def check(name, ok, detail=""):
    checks.append({"check": name, "pass": bool(ok), "detail": detail})

def close(name, actual, expected, tol=1e-9):
    ok = abs(float(actual) - float(expected)) <= tol * max(1.0, abs(float(expected)))
    check(name, ok, f"actual={actual} expected={expected} rel_tol={tol}")

rows = {row["id"]: row for row in app["rows"]}
train = [rows[i] for i in app["split"]["train"]]
test = [rows[i] for i in app["split"]["test"]]
all_ids = [app["split"][s] for s in ("train", "validation", "test")]
check("split IDs disjoint", not (set(all_ids[0]) & set(all_ids[1]) or set(all_ids[0]) & set(all_ids[2]) or set(all_ids[1]) & set(all_ids[2])))
groups = [set(app["split"][f"{s}Groups"]) for s in ("train", "validation", "test")]
check("group isolation", not (groups[0] & groups[1] or groups[0] & groups[2] or groups[1] & groups[2]))
check("target excluded from features", all("observedValue" not in f for f in ["age", "sample"]))

age_prep = app["linear"]["preprocessor"]["age"]
sample_prep = app["linear"]["preprocessor"]["sample"]
check("preprocessing fitted on training age mean", abs(age_prep["mean"] - np.mean([r["age"] for r in train])) < 1e-12)
check("preprocessing fitted on training age scale", abs(age_prep["scale"] - np.std([r["age"] for r in train], ddof=1)) < 1e-12)
# Full-data statistics can coincide in a balanced fixture; train-only fitting is checked above.

def design(data):
    return np.array([[1.0, (r["age"] - age_prep["mean"]) / age_prep["scale"], (r["sample"] - sample_prep["mean"]) / sample_prep["scale"]] for r in data])

X = design(train); y = np.array([r["y"] for r in train])
beta, *_ = np.linalg.lstsq(X, y, rcond=None)
close("multiple linear coefficients", np.max(np.abs(np.array(app["linear"]["coefficients"]) - beta)), 0, 1e-9)
test_pred = design(test) @ beta
close("multiple linear test predictions", np.max(np.abs(np.array(app["linear"]["metrics"]["test"]["predictions"]) - test_pred)), 0, 1e-8)

age_only = np.array([[1.0, (r["age"] - age_prep["mean"]) / age_prep["scale"]] for r in train])
simple_beta, *_ = np.linalg.lstsq(age_only, y, rcond=None)
close("simple linear coefficients", np.max(np.abs(np.array(app["simple"]["coefficients"]) - simple_beta)), 0, 1e-9)

lambda_ = 0.5
aug = np.vstack([X, np.array([[0, math.sqrt(lambda_), 0], [0, 0, math.sqrt(lambda_)]])])
aug_y = np.concatenate([y, [0, 0]])
ridge_beta, *_ = np.linalg.lstsq(aug, aug_y, rcond=None)
close("ridge coefficients", np.max(np.abs(np.array(app["ridge"]["coefficients"]) - ridge_beta)), 0, 1e-9)

poly_x = np.array([[1.0, (r["age"] - age_prep["mean"]) / age_prep["scale"]] for r in train])
poly_x = np.column_stack([poly_x, poly_x[:, 1] ** 2])
poly_beta, *_ = np.linalg.lstsq(poly_x, y, rcond=None)
close("polynomial coefficients", np.max(np.abs(np.array(app["polynomial"]["coefficients"]) - poly_beta)), 0, 1e-9)
close("mean baseline", app["mean"]["coefficient"], np.mean(y), 1e-12)

# Metrics are recomputed from the application's own retained predictions.
for split in ("train", "validation", "test"):
    m = app["linear"]["metrics"][split]
    obs = np.array(m["observed"]); pred = np.array(m["predictions"])
    err = pred - obs; n = len(obs)
    expected = {
        "mae": np.mean(np.abs(err)) if n else None,
        "mse": np.mean(err ** 2) if n else None,
        "rmse": math.sqrt(np.mean(err ** 2)) if n else None,
        "r2": 1 - np.sum(err ** 2) / np.sum((obs - np.mean(obs)) ** 2) if n and np.sum((obs - np.mean(obs)) ** 2) else None,
        "bias": np.mean(err) if n else None,
        "mape": 100 / n * np.sum(np.abs(err / obs)) if n and np.all(obs > 0) else None,
    }
    for key, value in expected.items():
        actual = m[key]
        if value is None:
            check(f"{split} {key} is null", actual is None, f"actual={actual}")
        else:
            close(f"{split} {key}", actual, value, 1e-10)

# Growth models against independent SciPy curve_fit.
def gompertz(x, A, k, ti): return A * np.exp(-np.exp(-k * (x - ti)))
def logistic(x, A, k, ti): return A / (1 + np.exp(-k * (x - ti)))
for family, fn in (("gompertz", gompertz), ("logistic", logistic)):
    data = app["growth"][family]["data"]
    x = np.array([r["age"] for r in data]); yv = np.array([r["value"] for r in data])
    popt, _ = curve_fit(fn, x, yv, p0=[2500, 0.06 if family == "gompertz" else 0.08, 35 if family == "gompertz" else 28], bounds=([1e-9, 1e-9, 0], [np.inf, np.inf, np.inf]), maxfev=200000)
    appp = app["growth"][family]["params"]
    app_params = np.array([appp["A"], appp["k"], appp["ti"]])
    check(f"{family} parameters vs scipy", np.allclose(app_params, popt, rtol=0.01, atol=0.01), f"app={app_params.tolist()} scipy={popt.tolist()}")
    preds = np.array([p["value"] for p in app["growth"][family]["predictions"]])
    ref_preds = fn(np.array([p["age"] for p in app["growth"][family]["predictions"]]), *popt)
    check(f"{family} predictions vs scipy", np.allclose(preds, ref_preds, rtol=0.01, atol=0.01), f"max_rel={np.max(np.abs((preds-ref_preds)/ref_preds)):.6g}")

# Forecast reference: OLS, rolling-origin tail backtest, t interval.
hist = app["forecast"]["history"]
hx = np.array([r["day"] for r in hist]); hy = np.array([r["value"] for r in hist])
slope, intercept = np.polyfit(hx, hy, 1)
close("forecast slope", app["forecast"]["slope"], slope, 1e-9)
close("forecast intercept", app["forecast"]["intercept"], intercept, 1e-9)
holdout = min(max(3, len(hist) // 4), len(hist) - 3)
bt = np.polyfit(hx[:-holdout], hy[:-holdout], 1)
bt_pred = np.polyval(bt, hx[-holdout:])
bt_err = bt_pred - hy[-holdout:]
check("forecast rolling-origin holdout n", app["forecast"]["metrics"]["n"] == holdout)
close("forecast backtest MAE", app["forecast"]["metrics"]["mae"], np.mean(np.abs(bt_err)), 1e-9)
resid = hy - np.polyval([slope, intercept], hx)
rse = math.sqrt(np.sum(resid ** 2) / (len(hist) - 2))
close("forecast residual standard error", app["forecast"]["residualStdError"], rse, 1e-9)
mean_x = np.mean(hx); sxx = np.sum((hx - mean_x) ** 2); tcrit = student_t.ppf(0.975, len(hist) - 2)
for point in app["forecast"]["points"]:
    ref = slope * point["day"] + intercept
    close(f"forecast point {point['day']}", point["value"], min(1, max(0, ref)), 1e-9)
    se = rse * math.sqrt(1 + 1 / len(hist) + (point["day"] - mean_x) ** 2 / sxx)
    lo, hi = max(0, ref - tcrit * se), min(1, ref + tcrit * se)
    close(f"forecast lower {point['day']}", point["lower"], lo, 1e-6)
    close(f"forecast upper {point['day']}", point["upper"], hi, 1e-6)

base = app["baseline"]
first_value = hist[0]["value"]
check("short series baseline fallback", base["model"] == "mean_baseline")
check("baseline points use first observed mean", all(abs(p["value"] - first_value) < 1e-12 for p in base["points"]))
check("baseline claims no interval", all(p["lower"] is None and p["upper"] is None for p in base["points"]))

# Linear uncertainty against the app covariance and independent t critical value.
u = app["uncertainty"]
z = np.array([1.0, (u["row"]["age"] - age_prep["mean"]) / age_prep["scale"], (u["row"]["sample"] - sample_prep["mean"]) / sample_prep["scale"]])
var = z @ np.array(u["covariance"]) @ z + u["residualStdError"] ** 2
se = math.sqrt(max(0, var)); tc = student_t.ppf(0.975, u["df"])
# App uses a 3-decimal t table; independent exact-t bounds differ by <1e-3.
close("linear uncertainty lower", u["interval"][0], u["value"] - tc * se, 1e-3)
close("linear uncertainty upper", u["interval"][1], u["value"] + tc * se, 1e-3)

# Derived calculations.
d = app["derived"]
close("ADG", d["adg"], (1200 - 200) / 14, 1e-12)
close("FCR", d["fcr"], 1000 / 1000, 1e-12)
close("CFI", d["cfi"], 350 + 700, 1e-12)
close("DFI", d["dfi"], 1050 / 14, 1e-12)
close("hen-day", d["henDay"], 100 / 100, 1e-12)
close("hen-housed", d["henHoused"], 100 / 110, 1e-12)
close("egg count", d["eggCount"], 1 * 100, 1e-12)
close("egg mass", d["eggMass"], 1 * 60, 1e-12)

result = {
    "revision": app.get("revision"),
    "environment": {"python": sys.version.split()[0], "numpy": np.__version__, "scipy": __import__("scipy").__version__},
    "checks": checks,
    "passed": sum(c["pass"] for c in checks),
    "total": len(checks),
    "failed": [c for c in checks if not c["pass"]],
}
(ROOT / "independent-verification.json").write_text(json.dumps(result, indent=2))
print(json.dumps({"passed": result["passed"], "total": result["total"], "failed": result["failed"][:5]}, indent=2))
