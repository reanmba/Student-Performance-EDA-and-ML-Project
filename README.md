# Student Performance Analysis & At-Risk Prediction (EDA + Machine Learning)

An end-to-end **Data Analytics & Junior Data Science Portfolio Project** built on the [UCI Student Performance Dataset](https://archive.ics.uci.edu/dataset/320/student+performance) (DOI: `10.24432/C5TG7T`).

This project progresses systematically from **reproducible data ingestion & profiling**, through **data quality auditing, statistical hypothesis testing, and exploratory data analysis (EDA)**, to **leakage-free Machine Learning pipelines** comparing realistic **Early-Warning (without prior grades)** vs. **Mid-Year (with `G1`/`G2`)** prediction scenarios.

---

## 1. Business & Research Questions

1. **Performance Drivers:** Which student, family, study-habit, and lifestyle factors are significantly associated with secondary students' final Mathematics grades (`G3`, scale `0–20`)?
2. **Data Integrity:** What hidden anomalies exist in the grading records (e.g., `G3 = 0` dropouts) that affect analytics and ML residuals?
3. **Early Intervention vs. Mid-Year Forecasting:** How accurately can we flag **at-risk students (`G3 < 10`)** at the start of the year (without `G1`/`G2`) compared to mid-year (with `G1`/`G2`)?

> **Scope & Context Caveat:** The dataset covers secondary-school students from two Portuguese public schools (*Gabriel Pereira* and *Mousinho da Silveira*). Results are not directly generalizable to university populations or other national education systems without local validation.

---

## 2. Project Structure

```text
Test Project/
├── Project_01_Student_Performance_Step01.ipynb                    # Step 1: Setup, data loading, profiling, data dictionary
├── Project_01_Student_Performance_Step02_Data_Quality_and_EDA.ipynb # Step 2: Quality audit, EDA, stats tests, feature engineering
├── Project_01_Student_Performance_Step03_Machine_Learning.ipynb   # Step 3: Regression & Classification ML pipelines + explainability
├── requirements.txt                                               # Python dependencies
├── README.md                                                      # Portfolio summary & findings
├── data/
│   ├── 01- student-mat.csv                                        # Raw UCI Mathematics dataset (395 rows x 33 cols)
│   ├── 02- student-por.csv                                        # Raw UCI Portuguese dataset (649 rows x 33 cols)
│   ├── data_dictionary.csv                                        # Complete 33-attribute schema documentation
│   ├── student_math_working.csv                                   # Step 1 working copy
│   ├── student_por_working.csv                                    # Step 1 working copy (Portuguese)
│   └── student_math_clean.csv                                     # Step 2 cleaned & feature-engineered dataset (395 x 42)
└── outputs/
    ├── eda_summary_metrics.csv                                    # Core KPI summary
    ├── eda_hypothesis_tests.csv                                   # Welch t-test & Mann-Whitney U test table
    ├── ml_regression_results.csv                                  # 5-fold CV + Hold-out Test metrics (Regression)
    ├── ml_classification_results.csv                              # 5-fold CV + Hold-out Test metrics (Classification)
    ├── figures/                                                   # 10 publication-ready charts (PNG)
    └── models/
        ├── early_warning_at_risk_classifier.joblib                # Saved Logistic Regression pipeline (No G1/G2)
        └── midyear_grade_regressor.joblib                         # Saved Tuned Random Forest pipeline (With G1/G2)
```

---

## 3. Key EDA & Statistical Findings

### Dataset Overview
- **Mathematics (`student-mat.csv`):** `395` students, `33` attributes, `0` missing values, `0` exact duplicate rows.
  - Mean `G3`: **10.42** | Pass rate (`G3 >= 10`): **67.1%** (`265` pass, `130` fail).
- **Portuguese (`student-por.csv`):** `649` students, `33` attributes.
  - Mean `G3`: **11.91** | Pass rate (`G3 >= 10`): **84.6%**.

### Critical Data Quality Discovery (`G3 == 0`)
- **38 Mathematics students (9.6%)** recorded `G3 = 0`, and **all 38 have `absences = 0`**, even though many had passing `G1`/`G2` scores (`4–12`). This strongly indicates course dropout or missing final exam records rather than zero subject knowledge.

### Statistically Significant Drivers (Mann-Whitney U Test, `p < 0.05`)

| Factor Tested | Group A Mean `G3` | Group B Mean `G3` | Difference | Mann-Whitney `p` | Interpretation |
|---|---:|---:|---:|---:|---|
| **Past failures (`0` vs `>=1`)** | 11.25 (`n=312`) | 7.27 (`n=83`) | **+3.99** | `< 0.0001` | Strongest non-grade academic risk signal |
| **Wants higher education (`yes` vs `no`)** | 10.61 (`n=375`) | 6.80 (`n=20`) | **+3.81** | `0.0006` | Long-term academic motivation strongly linked to passing |
| **Mother's education (`3–4` vs `0–2`)** | 11.13 (`n=230`) | 9.41 (`n=165`) | **+1.72** | `0.0004` | Socioeconomic / home academic support proxy |
| **Extra school support (`yes` vs `no`)** | 9.43 (`n=51`) | 10.56 (`n=344`) | **-1.13** | `0.0028` | **Selection bias:** reactive support given to struggling students |
| **Home address (`Urban` vs `Rural`)** | 10.67 (`n=307`) | 9.51 (`n=88`) | **+1.16** | `0.0178` | Urban students score higher on average |
| **Home internet (`yes` vs `no`)** | 10.62 (`n=329`) | 9.41 (`n=66`) | **+1.21** | `0.0324` | Digital resource access supports higher outcomes |
| **Sex (`M` vs `F`)** | 10.91 (`n=187`) | 9.97 (`n=208`) | **+0.95** | `0.0407` | Slight gap in Math final grade |

![Grade Distributions](outputs/figures/01_grade_distributions.png)

---

## 4. Machine Learning Results (`80/20` Stratified Hold-out Test Set, `n=79`)

All preprocessing (`SimpleImputer`, `StandardScaler`, `OneHotEncoder`) is encapsulated inside `sklearn.pipeline.Pipeline` with 5-fold cross-validation to guarantee **zero data leakage**.

### Task A — Final Grade Regression (`G3`, 0–20)

| Scenario | Best Model | 5-Fold CV RMSE | Test MAE | Test RMSE | Test R² |
|---|---|---:|---:|---:|---:|
| **Baseline** | Dummy (Training Mean) | 4.564 | 3.418 | 4.601 | 0.000 |
| **A: Early-Warning (No `G1`/`G2`)** | Gradient Boosting | 4.034 | 2.936 | **3.920** | **0.274** |
| **A: Early-Warning (No `G1`/`G2`)** | Random Forest (Tuned) | 3.841 | **2.899** | 3.988 | 0.249 |
| **B: Mid-Year (With `G1`/`G2`)** | Random Forest (Tuned) | **1.613** | **0.792** | **1.232** | **0.928** |

### Task B — At-Risk Student Classification (`G3 < 10`)

| Scenario | Best Model | 5-Fold CV ROC-AUC | Test ROC-AUC | Test F1 | Test Recall | Test Accuracy |
|---|---|---:|---:|---:|---:|---:|
| **Baseline** | Dummy (Majority Class) | 0.500 | 0.500 | 0.000 | 0.000 | 0.671 |
| **A: Early-Warning (No `G1`/`G2`)** | Logistic Regression (`balanced`) | **0.701** | **0.721** | **0.528** | **0.538** | 0.684 |
| **B: Mid-Year (With `G1`/`G2`)** | Logistic Regression (`balanced`) | **0.970** | **0.983** | **0.902** | **0.885** | **0.937** |

![ML Model Comparison](outputs/figures/08_ml_model_comparison.png)

### Key Modeling Takeaways
- **Why Scenario Separation Matters:** Without prior grades (`G1`, `G2`), exact numeric `G3` prediction has modest `R²` (`0.274`), yet **Early-Warning Logistic Regression** achieves `0.721 ROC-AUC` using behavioral and academic-history signals (`goout`, `failures`, `has_past_failures`, `absences`, `schoolsup`, `Walc`).
- **Mid-Year Power:** Once `G1` and `G2` are observed, Random Forest predicts `G3` within **0.79 grade points (MAE)** (`R² = 0.928`), and Logistic Regression identifies at-risk students with **0.983 ROC-AUC** and **93.7% accuracy**.
- **Error Analysis:** The largest mid-year regression errors come from `G3 = 0` records (students with positive `G1`/`G2` who unexpectedly dropped out or missed the final exam).

![Feature Importance Comparison](outputs/figures/09_feature_importance_comparison.png)

---

## 5. Recommendations for Stakeholders

1. **Two-Stage Student Support Workflow:** Run the **Early-Warning Classifier** at enrollment (`failures > 0`, frequent `goout`, high `absences`) for proactive mentoring, then trigger targeted tutoring right after **`G1`** grades arrive.
2. **Track Attendance & Exam Completion Separately:** Flag students with sudden disengagement or exam non-attendance early, since `G3 = 0` cases account for the sharpest unexpected drops.
3. **Avoid Naive Interpretation of Support Flags:** Treat `schoolsup = yes` as a risk marker (selection bias), not as negative treatment impact.

---

## 6. Interactive Dashboard & How to Reproduce

### Launch the Interactive Dashboard
You can explore the cohort KPIs, charts, `G3 = 0` audit, ML benchmarks, and live Early-Warning Risk Simulator in two ways:
- **With Python / Flask (serves live `scikit-learn` predictions):**
  ```bash
  python build_dashboard_data.py
  python app.py
  # Open http://127.0.0.1:5050
  ```
- **Static / GitHub Pages:** Open `dashboard/index.html` directly in any browser (offline-ready).

### Reproduce Notebooks
```bash
pip install -r requirements.txt
jupyter notebook
```
Run the notebooks in order:
1. `Project_01_Student_Performance_Step01.ipynb`
2. `Project_01_Student_Performance_Step02_Data_Quality_and_EDA.ipynb`
3. `Project_01_Student_Performance_Step03_Machine_Learning.ipynb`
