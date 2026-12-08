"""Generate real JSON/JS data bundle for the Student Performance Dashboard."""

from pathlib import Path
import json
import joblib
import numpy as np
import pandas as pd


PROJECT_DIR = Path(__file__).resolve().parent
DATA_DIR = PROJECT_DIR / "data"
OUTPUT_DIR = PROJECT_DIR / "outputs"
DASH_DIR = PROJECT_DIR / "dashboard"
DASH_DIR.mkdir(parents=True, exist_ok=True)


def add_derived_columns(df: pd.DataFrame, subject: str) -> pd.DataFrame:
    out = df.copy()
    out["subject"] = subject
    if "pass_final" not in out.columns:
        out["pass_final"] = (out["G3"] >= 10).astype(int)
    if "at_risk" not in out.columns:
        out["at_risk"] = (out["G3"] < 10).astype(int)
    if "parent_edu_avg" not in out.columns:
        out["parent_edu_avg"] = (out["Medu"] + out["Fedu"]) / 2.0
    if "has_past_failures" not in out.columns:
        out["has_past_failures"] = (out["failures"] > 0).astype(int)
    if "alcohol_weekly" not in out.columns:
        out["alcohol_weekly"] = (5 * out["Dalc"] + 2 * out["Walc"]) / 7.0
    if "support_count" not in out.columns:
        out["support_count"] = (
            (out["schoolsup"] == "yes").astype(int)
            + (out["famsup"] == "yes").astype(int)
            + (out["paid"] == "yes").astype(int)
        )
    if "absence_band" not in out.columns:
        out["absence_band"] = pd.cut(
            out["absences"],
            bins=[-1, 0, 5, 15, 100],
            labels=["0", "1-5", "6-15", "16+"],
        ).astype(str)
    out["risk_tier"] = np.select(
        [out["G3"] >= 14, out["G3"] >= 10],
        ["Low Risk", "Moderate Risk"],
        default="High Risk",
    )
    out["is_zero_g3"] = (out["G3"] == 0).astype(int)
    return out


def main() -> None:
    df_math = add_derived_columns(pd.read_csv(DATA_DIR / "student_math_clean.csv"), "Mathematics")
    df_por = add_derived_columns(pd.read_csv(DATA_DIR / "student_por_working.csv"), "Portuguese")
    df_all = pd.concat([df_math, df_por], ignore_index=True)

    # Select crisp columns needed by dashboard for fast client-side filtering
    keep_cols = [
        "subject", "school", "sex", "age", "address", "famsize", "Pstatus",
        "Medu", "Fedu", "Mjob", "Fjob", "studytime", "failures",
        "schoolsup", "famsup", "paid", "higher", "internet", "romantic",
        "famrel", "freetime", "goout", "Dalc", "Walc", "health", "absences",
        "G1", "G2", "G3", "pass_final", "at_risk", "parent_edu_avg",
        "has_past_failures", "alcohol_weekly", "support_count",
        "absence_band", "risk_tier", "is_zero_g3",
    ]
    records = df_all[keep_cols].to_dict(orient="records")

    hypothesis_tests = pd.read_csv(OUTPUT_DIR / "eda_hypothesis_tests.csv").to_dict(orient="records")
    ml_regression = pd.read_csv(OUTPUT_DIR / "ml_regression_results.csv").to_dict(orient="records")
    ml_classification = pd.read_csv(OUTPUT_DIR / "ml_classification_results.csv").to_dict(orient="records")

    # Extract linear coefficients from the trained early-warning LogisticRegression pipeline
    early_pipe = joblib.load(OUTPUT_DIR / "models" / "early_warning_at_risk_classifier.joblib")
    pre = early_pipe.named_steps["pre"]
    clf = early_pipe.named_steps["model"]
    feature_names = pre.get_feature_names_out().tolist()
    coefs = clf.coef_[0].tolist()
    top_risk_drivers = sorted(
        [{"feature": f, "coef": round(c, 4)} for f, c in zip(feature_names, coefs)],
        key=lambda x: abs(x["coef"]),
        reverse=True,
    )[:14]

    payload = {
        "meta": {
            "project": "Project 01: Student Performance Analysis",
            "source": "UCI Student Performance (Math & Portuguese)",
            "math_count": int(len(df_math)),
            "por_count": int(len(df_por)),
            "total_count": int(len(df_all)),
        },
        "students": records,
        "hypothesis_tests": hypothesis_tests,
        "ml_regression": ml_regression,
        "ml_classification": ml_classification,
        "top_risk_drivers": top_risk_drivers,
    }

    json_path = DASH_DIR / "dashboard_data.json"
    js_path = DASH_DIR / "data.js"

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)

    with open(js_path, "w", encoding="utf-8") as f:
        f.write("window.DASHBOARD_DATA = ")
        json.dump(payload, f, ensure_ascii=False)
        f.write(";\n")

    print(f"Exported {len(records)} student records to {json_path.name} and {js_path.name}")


if __name__ == "__main__":
    main()
