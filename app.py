"""Flask launcher for the Project 01 Student Performance Dashboard."""

from pathlib import Path
import joblib
import pandas as pd
from flask import Flask, jsonify, request, send_from_directory


PROJECT_DIR = Path(__file__).resolve().parent
DASH_DIR = PROJECT_DIR / "dashboard"
DATA_DIR = PROJECT_DIR / "data"
MODEL_PATH = PROJECT_DIR / "outputs" / "models" / "early_warning_at_risk_classifier.joblib"

app = Flask(__name__, static_folder=str(DASH_DIR), static_url_path="")

# Load clean dataset defaults and trained early-warning classifier
df_clean = pd.read_csv(DATA_DIR / "student_math_clean.csv")
early_model = joblib.load(MODEL_PATH)

FEATURE_COLS = [
    c for c in df_clean.columns
    if c not in ["G1", "G2", "G3", "pass_final", "at_risk", "grade_band"]
]

DEFAULT_ROW = {}
for col in FEATURE_COLS:
    if pd.api.types.is_numeric_dtype(df_clean[col]):
        DEFAULT_ROW[col] = float(df_clean[col].median())
    else:
        DEFAULT_ROW[col] = str(df_clean[col].mode().iloc[0])


@app.route("/")
def serve_index():
    return send_from_directory(DASH_DIR, "index.html")


@app.route("/api/predict", methods=["POST"])
def predict_at_risk():
    payload = request.get_json(silent=True) or {}
    row = dict(DEFAULT_ROW)

    failures = int(payload.get("failures", row["failures"]))
    goout = int(payload.get("goout", row["goout"]))
    absences = int(payload.get("absences", row["absences"]))
    studytime = int(payload.get("studytime", row["studytime"]))
    higher = str(payload.get("higher", row["higher"]))
    schoolsup = str(payload.get("schoolsup", row["schoolsup"]))

    row["failures"] = failures
    row["goout"] = goout
    row["absences"] = absences
    row["studytime"] = studytime
    row["higher"] = higher
    row["schoolsup"] = schoolsup
    row["has_past_failures"] = int(failures > 0)
    row["support_count"] = (
        int(schoolsup == "yes")
        + int(row["famsup"] == "yes")
        + int(row["paid"] == "yes")
    )

    if absences <= 0:
        row["absence_band"] = "0"
    elif absences <= 5:
        row["absence_band"] = "1-5"
    elif absences <= 15:
        row["absence_band"] = "6-15"
    else:
        row["absence_band"] = "16+"

    input_df = pd.DataFrame([row])[FEATURE_COLS]
    prob = float(early_model.predict_proba(input_df)[0, 1])
    return jsonify({
        "at_risk_probability": round(prob, 4),
        "at_risk_flag": bool(prob >= 0.5),
    })


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050, debug=False)
