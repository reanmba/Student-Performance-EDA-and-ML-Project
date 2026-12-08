/* Student Performance Dashboard — Interactive Analytics & ML Controller */

(function () {
  "use strict";

  const DATA = window.DASHBOARD_DATA;
  if (!DATA) {
    alert("Dashboard data failed to load. Please run build_dashboard_data.py.");
    return;
  }

  const charts = {};
  const PAGE_SIZE = 12;
  let currentPage = 1;

  // Custom inline plugin to draw value labels above vertical bars & beside horizontal bars
  const barValueLabelPlugin = {
    id: "barValueLabels",
    afterDatasetsDraw(chart) {
      if (!chart.options.plugins?.barValueLabels?.enabled) return;
      const { ctx } = chart;
      const isHorizontal = chart.options.indexAxis === "y";
      ctx.save();
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#334155";

      chart.data.datasets.forEach((dataset, dsIndex) => {
        const meta = chart.getDatasetMeta(dsIndex);
        if (meta.hidden) return;
        meta.data.forEach((bar, i) => {
          const val = dataset.data[i];
          if (val === null || val === undefined) return;
          const label = chart.options.plugins.barValueLabels.format
            ? chart.options.plugins.barValueLabels.format(val)
            : String(val);

          if (isHorizontal) {
            ctx.textBaseline = "middle";
            if (val >= 0) {
              ctx.textAlign = "left";
              ctx.fillText(label, bar.x + 6, bar.y);
            } else {
              ctx.textAlign = "right";
              ctx.fillText(label, bar.x - 6, bar.y);
            }
          } else {
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillText(label, bar.x, bar.y - 4);
          }
        });
      });
      ctx.restore();
    },
  };

  Chart.register(barValueLabelPlugin);
  Chart.defaults.font.family = "'Segoe UI', Roboto, Arial, sans-serif";
  Chart.defaults.color = "#475569";

  // Helper functions
  const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const median = (arr) => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const pct = (num, den) => (den ? ((num / den) * 100).toFixed(1) + "%" : "0.0%");

  function pearsonCorr(xs, ys) {
    const n = xs.length;
    if (n < 3) return 0;
    const mx = mean(xs);
    const my = mean(ys);
    let num = 0;
    let dx2 = 0;
    let dy2 = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx;
      const dy = ys[i] - my;
      num += dx * dy;
      dx2 += dx * dx;
      dy2 += dy * dy;
    }
    const den = Math.sqrt(dx2 * dy2);
    return den === 0 ? 0 : num / den;
  }

  function upsertChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    if (charts[id]) {
      charts[id].destroy();
    }
    charts[id] = new Chart(canvas.getContext("2d"), config);
  }

  function getFilteredStudents() {
    const subject = document.getElementById("filterSubject").value;
    const school = document.getElementById("filterSchool").value;
    const sex = document.getElementById("filterSex").value;
    const address = document.getElementById("filterAddress").value;

    return DATA.students.filter((r) => {
      if (subject !== "All" && r.subject !== subject) return false;
      if (school !== "All" && r.school !== school) return false;
      if (sex !== "All" && r.sex !== sex) return false;
      if (address !== "All" && r.address !== address) return false;
      return true;
    });
  }

  function updateKPIs(rows) {
    const n = rows.length;
    const passed = rows.filter((r) => r.pass_final === 1).length;
    const failed = n - passed;
    const zeroG3 = rows.filter((r) => r.is_zero_g3 === 1).length;
    const lowAbs = rows.filter((r) => r.absences <= 5).length;

    const g3List = rows.map((r) => r.G3);
    const absList = rows.map((r) => r.absences);

    document.getElementById("kpiTotal").textContent = n.toLocaleString();
    document.getElementById("kpiTotalSub").textContent =
      document.getElementById("filterSubject").value + " cohort";

    document.getElementById("kpiPass").textContent = passed.toLocaleString();
    document.getElementById("kpiPassPct").textContent = `${pct(passed, n)} pass rate`;

    document.getElementById("kpiFail").textContent = failed.toLocaleString();
    document.getElementById("kpiFailPct").textContent = `${pct(failed, n)} (${zeroG3} with G3=0)`;

    document.getElementById("kpiAvgG3").textContent = mean(g3List).toFixed(2);
    document.getElementById("kpiMedG3").textContent = `Median: ${median(g3List).toFixed(1)} / 20`;

    document.getElementById("kpiLowAbs").textContent = pct(lowAbs, n);
    document.getElementById("kpiAvgAbs").textContent = `Avg. absences: ${mean(absList).toFixed(2)}d`;
  }

  function renderDonutLegend(containerId, items, total) {
    const el = document.getElementById(containerId);
    el.innerHTML = items
      .map(
        (item) => `
      <div class="legend-item">
        <span class="legend-dot" style="background:${item.color};"></span>
        <div>
          <span class="legend-title">${item.label}</span>
          <span class="legend-val">${item.count} (${pct(item.count, total)})</span>
        </div>
      </div>`
      )
      .join("");
  }

  function renderOverviewCharts(rows) {
    const n = rows.length;

    // 1. Performance Distribution Bar Chart
    const bands = [
      { label: "0 (Drop)", test: (g) => g === 0, color: "#1d4ed8" },
      { label: "1–5", test: (g) => g >= 1 && g <= 5, color: "#0d9488" },
      { label: "6–9 (Fail)", test: (g) => g >= 6 && g <= 9, color: "#0284c7" },
      { label: "10–13 (Suff.)", test: (g) => g >= 10 && g <= 13, color: "#2563eb" },
      { label: "14–15 (Good)", test: (g) => g >= 14 && g <= 15, color: "#0ea5e9" },
      { label: "16–20 (Exc.)", test: (g) => g >= 16, color: "#06b6d4" },
    ];
    const bandCounts = bands.map((b) => rows.filter((r) => b.test(r.G3)).length);

    upsertChart("chartPerfDist", {
      type: "bar",
      data: {
        labels: bands.map((b) => b.label),
        datasets: [
          {
            label: "Students",
            data: bandCounts,
            backgroundColor: bands.map((b) => b.color),
            borderRadius: 6,
            maxBarThickness: 36,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          barValueLabels: { enabled: true },
        },
        scales: {
          y: {
            beginAtZero: true,
            suggestedMax: Math.max(...bandCounts, 5) * 1.18,
            title: { display: true, text: "Number of Students" },
            grid: { color: "#f1f5f9" },
          },
          x: { grid: { display: false } },
        },
      },
    });

    // 2. Pass vs Fail & Zero-G3 Donut
    const passCount = rows.filter((r) => r.G3 >= 10).length;
    const scoredFailCount = rows.filter((r) => r.G3 > 0 && r.G3 < 10).length;
    const zeroCount = rows.filter((r) => r.G3 === 0).length;

    document.getElementById("centerPassTotal").textContent = n;
    const passItems = [
      { label: "Passed (G3 ≥ 10)", count: passCount, color: "#10b981" },
      { label: "Scored Fail (1–9)", count: scoredFailCount, color: "#2563eb" },
      { label: "Zero Grade (G3 = 0)", count: zeroCount, color: "#6366f1" },
    ];
    renderDonutLegend("legendPassDonut", passItems, n);

    upsertChart("chartPassDonut", {
      type: "doughnut",
      data: {
        labels: passItems.map((i) => i.label),
        datasets: [
          {
            data: passItems.map((i) => i.count),
            backgroundColor: passItems.map((i) => i.color),
            borderWidth: 2,
            borderColor: "#ffffff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: { legend: { display: false } },
      },
    });

    // 3. Performance vs Absences (Line Chart)
    const absOrder = ["0", "1-5", "6-15", "16+"];
    const absAvgG3 = absOrder.map((b) => {
      const sub = rows.filter((r) => r.absence_band === b);
      return sub.length ? Number(mean(sub.map((r) => r.G3)).toFixed(2)) : null;
    });
    const absAvgG1 = absOrder.map((b) => {
      const sub = rows.filter((r) => r.absence_band === b);
      return sub.length ? Number(mean(sub.map((r) => r.G1)).toFixed(2)) : null;
    });

    upsertChart("chartPerfAbs", {
      type: "line",
      data: {
        labels: ["0 days", "1–5 days", "6–15 days", "16+ days"],
        datasets: [
          {
            label: "Avg. Final Grade (G3)",
            data: absAvgG3,
            borderColor: "#2563eb",
            backgroundColor: "#2563eb",
            tension: 0.25,
            borderWidth: 2.5,
            pointRadius: 4,
          },
          {
            label: "Avg. Period 1 (G1)",
            data: absAvgG1,
            borderColor: "#f59e0b",
            backgroundColor: "#f59e0b",
            tension: 0.25,
            borderWidth: 2.5,
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "top", labels: { boxWidth: 12 } } },
        scales: {
          y: {
            min: 0,
            max: 16,
            title: { display: true, text: "Average Grade (0–20)" },
            grid: { color: "#f1f5f9" },
          },
          x: {
            title: { display: true, text: "Absence Band" },
            grid: { display: false },
          },
        },
      },
    });

    // 4. Key Factors Affecting Final Grade (Correlation Horizontal Bar)
    const corrFeatures = [
      { label: "Past Failures", fn: (r) => r.failures },
      { label: "Mother Edu (Medu)", fn: (r) => r.Medu },
      { label: "Higher Ed Goal", fn: (r) => (r.higher === "yes" ? 1 : 0) },
      { label: "Weekly Study Time", fn: (r) => r.studytime },
      { label: "Going Out", fn: (r) => r.goout },
      { label: "Weekly Alcohol", fn: (r) => r.alcohol_weekly },
      { label: "Age", fn: (r) => r.age },
      { label: "Absences", fn: (r) => r.absences },
    ];
    const g3Vals = rows.map((r) => r.G3);
    const corrData = corrFeatures
      .map((f) => ({
        label: f.label,
        r: Number(pearsonCorr(rows.map(f.fn), g3Vals).toFixed(2)),
      }))
      .sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

    upsertChart("chartCorr", {
      type: "bar",
      data: {
        labels: corrData.map((d) => d.label),
        datasets: [
          {
            label: "Pearson r with G3",
            data: corrData.map((d) => d.r),
            backgroundColor: corrData.map((d) => (d.r >= 0 ? "#2563eb" : "#ec4899")),
            borderRadius: 4,
            barThickness: 16,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          barValueLabels: {
            enabled: true,
            format: (v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2)),
          },
        },
        scales: {
          x: {
            min: -0.55,
            max: 0.55,
            title: { display: true, text: "Correlation with Final Grade (G3)" },
            grid: { color: "#f1f5f9" },
          },
          y: { grid: { display: false } },
        },
      },
    });

    // 5. Lifestyle & Study Profile Radar (Pass vs At-Risk)
    const passRows = rows.filter((r) => r.pass_final === 1);
    const riskRows = rows.filter((r) => r.pass_final === 0);

    const radarDims = (subset) => {
      if (!subset.length) return [0, 0, 0, 0, 0];
      return [
        Number((mean(subset.map((r) => r.studytime)) / 4).toFixed(2)),
        Number((mean(subset.map((r) => r.famrel)) / 5).toFixed(2)),
        Number((mean(subset.map((r) => r.goout)) / 5).toFixed(2)),
        Number((mean(subset.map((r) => r.alcohol_weekly)) / 5).toFixed(2)),
        Number((Math.min(mean(subset.map((r) => r.failures)), 3) / 3).toFixed(2)),
      ];
    };

    upsertChart("chartRadar", {
      type: "radar",
      data: {
        labels: ["Study Time", "Family Quality", "Going Out", "Alcohol Use", "Past Failures"],
        datasets: [
          {
            label: "Passing (G3 ≥ 10)",
            data: radarDims(passRows),
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.18)",
            borderWidth: 2,
          },
          {
            label: "At-Risk (G3 < 10)",
            data: radarDims(riskRows),
            borderColor: "#2563eb",
            backgroundColor: "rgba(37, 99, 235, 0.20)",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } },
        scales: {
          r: {
            min: 0,
            max: 1,
            ticks: { stepSize: 0.25, display: false },
          },
        },
      },
    });

    // 6. Academic Risk Status Donut
    const lowRisk = rows.filter((r) => r.risk_tier === "Low Risk").length;
    const modRisk = rows.filter((r) => r.risk_tier === "Moderate Risk").length;
    const highRisk = rows.filter((r) => r.risk_tier === "High Risk").length;

    document.getElementById("centerRiskTotal").textContent = n;
    const riskItems = [
      { label: "Low Risk (14–20)", count: lowRisk, color: "#10b981" },
      { label: "Moderate Risk (10–13)", count: modRisk, color: "#f59e0b" },
      { label: "High Risk (<10)", count: highRisk, color: "#ef4444" },
    ];
    renderDonutLegend("legendRiskDonut", riskItems, n);

    upsertChart("chartRiskDonut", {
      type: "doughnut",
      data: {
        labels: riskItems.map((i) => i.label),
        datasets: [
          {
            data: riskItems.map((i) => i.count),
            backgroundColor: riskItems.map((i) => i.color),
            borderWidth: 2,
            borderColor: "#ffffff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: { legend: { display: false } },
      },
    });
  }

  function renderPerformanceTab(rows) {
    // Study time vs Mean G3
    const studyLabels = ["1 (<2h)", "2 (2–5h)", "3 (5–10h)", "4 (>10h)"];
    const studyMeans = [1, 2, 3, 4].map((st) => {
      const sub = rows.filter((r) => r.studytime === st);
      return sub.length ? Number(mean(sub.map((r) => r.G3)).toFixed(2)) : 0;
    });

    upsertChart("chartStudyTime", {
      type: "bar",
      data: {
        labels: studyLabels,
        datasets: [
          {
            label: "Mean G3",
            data: studyMeans,
            backgroundColor: ["#60a5fa", "#3b82f6", "#2563eb", "#1d4ed8"],
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, barValueLabels: { enabled: true } },
        scales: { y: { beginAtZero: true, max: 16 } },
      },
    });

    // Mother's education vs Mean G3
    const meduLabels = ["0 (None)", "1 (4th Gr)", "2 (5th–9th)", "3 (Sec.)", "4 (Higher)"];
    const meduMeans = [0, 1, 2, 3, 4].map((m) => {
      const sub = rows.filter((r) => r.Medu === m);
      return sub.length ? Number(mean(sub.map((r) => r.G3)).toFixed(2)) : 0;
    });

    upsertChart("chartParentEdu", {
      type: "bar",
      data: {
        labels: meduLabels,
        datasets: [
          {
            label: "Mean G3",
            data: meduMeans,
            backgroundColor: "#0d9488",
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, barValueLabels: { enabled: true } },
        scales: { y: { beginAtZero: true, max: 16 } },
      },
    });

    // Progression G1 -> G2 -> G3 (Pass vs At-Risk)
    const passRows = rows.filter((r) => r.pass_final === 1);
    const failRows = rows.filter((r) => r.pass_final === 0);
    upsertChart("chartProgression", {
      type: "line",
      data: {
        labels: ["Period 1 (G1)", "Period 2 (G2)", "Final (G3)"],
        datasets: [
          {
            label: "Passed (G3 ≥ 10)",
            data: [
              Number(mean(passRows.map((r) => r.G1)).toFixed(2)),
              Number(mean(passRows.map((r) => r.G2)).toFixed(2)),
              Number(mean(passRows.map((r) => r.G3)).toFixed(2)),
            ],
            borderColor: "#10b981",
            borderWidth: 3,
            tension: 0.2,
          },
          {
            label: "At-Risk (G3 < 10)",
            data: [
              Number(mean(failRows.map((r) => r.G1)).toFixed(2)),
              Number(mean(failRows.map((r) => r.G2)).toFixed(2)),
              Number(mean(failRows.map((r) => r.G3)).toFixed(2)),
            ],
            borderColor: "#ef4444",
            borderWidth: 3,
            tension: 0.2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { min: 0, max: 18 } },
      },
    });

    // Past failures vs Pass rate
    const failBuckets = [0, 1, 2, 3];
    const passRates = failBuckets.map((f) => {
      const sub = rows.filter((r) => r.failures === f);
      return sub.length ? Number((mean(sub.map((r) => r.pass_final)) * 100).toFixed(1)) : 0;
    });

    upsertChart("chartFailuresPass", {
      type: "bar",
      data: {
        labels: ["0 failures", "1 failure", "2 failures", "3+ failures"],
        datasets: [
          {
            label: "Pass Rate (%)",
            data: passRates,
            backgroundColor: ["#10b981", "#f59e0b", "#f97316", "#ef4444"],
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          barValueLabels: { enabled: true, format: (v) => `${v}%` },
        },
        scales: { y: { beginAtZero: true, max: 105 } },
      },
    });
  }

  function renderAttendanceTab(rows) {
    const absOrder = ["0", "1-5", "6-15", "16+"];
    const counts = absOrder.map((b) => rows.filter((r) => r.absence_band === b).length);
    const passRates = absOrder.map((b) => {
      const sub = rows.filter((r) => r.absence_band === b);
      return sub.length ? Number((mean(sub.map((r) => r.pass_final)) * 100).toFixed(1)) : 0;
    });

    upsertChart("chartAbsenceBands", {
      type: "bar",
      data: {
        labels: ["0 days", "1–5 days", "6–15 days", "16+ days"],
        datasets: [
          {
            label: "Student Count",
            data: counts,
            backgroundColor: "#3b82f6",
            borderRadius: 6,
            yAxisID: "y",
          },
          {
            label: "Pass Rate (%)",
            data: passRates,
            type: "line",
            borderColor: "#10b981",
            backgroundColor: "#10b981",
            borderWidth: 2.5,
            yAxisID: "y1",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, position: "left", title: { display: true, text: "Students" } },
          y1: {
            beginAtZero: true,
            max: 105,
            position: "right",
            grid: { drawOnChartArea: false },
            title: { display: true, text: "Pass Rate (%)" },
          },
        },
      },
    });

    const zeroRows = rows.filter((r) => r.G3 === 0);
    const zeroAbsZero = zeroRows.filter((r) => r.absences === 0).length;
    const zeroHadG2 = zeroRows.filter((r) => r.G2 > 0).length;
    const avgG1Zero = zeroRows.length ? mean(zeroRows.map((r) => r.G1)).toFixed(2) : "—";

    document.getElementById("zeroG3Insight").innerHTML = `
      <div class="insight-stat-grid">
        <div class="insight-stat"><span>Records with G3 = 0</span><strong>${zeroRows.length} (${pct(zeroRows.length, rows.length)})</strong></div>
        <div class="insight-stat"><span>G3 = 0 with Absences = 0</span><strong>${zeroAbsZero} / ${zeroRows.length}</strong></div>
        <div class="insight-stat"><span>Had G2 &gt; 0 before dropping</span><strong>${zeroHadG2} students</strong></div>
        <div class="insight-stat"><span>Avg. G1 among G3 = 0</span><strong>${avgG1Zero} / 20</strong></div>
      </div>
      <p><strong>Why this matters for Data Analysts:</strong> Students with <code>G3 = 0</code> and <code>absences = 0</code> despite positive <code>G1/G2</code> grades reflect exam non-completion or course withdrawal rather than literal zero mastery. Flagging these records prevents misleading averages and explains the largest residual errors in ML regression.</p>
    `;
  }

  function renderMLTab() {
    const clf = DATA.ml_classification;
    const modelsClf = [...new Set(clf.map((r) => r.model))];
    const aucEarly = modelsClf.map((m) => clf.find((r) => r.model === m && r.scenario.startsWith("A:"))?.test_roc_auc ?? 0);
    const aucMid = modelsClf.map((m) => clf.find((r) => r.model === m && r.scenario.startsWith("B:"))?.test_roc_auc ?? 0);

    upsertChart("chartMLComparison", {
      type: "bar",
      data: {
        labels: modelsClf,
        datasets: [
          { label: "A: Early-Warning (No G1/G2)", data: aucEarly, backgroundColor: "#f97316", borderRadius: 5 },
          { label: "B: Mid-Year (With G1/G2)", data: aucMid, backgroundColor: "#10b981", borderRadius: 5 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { barValueLabels: { enabled: true, format: (v) => v.toFixed(2) } },
        scales: { y: { min: 0, max: 1.15, title: { display: true, text: "Test ROC-AUC" } } },
      },
    });

    const reg = DATA.ml_regression;
    const modelsReg = [...new Set(reg.map((r) => r.model))];
    const rmseEarly = modelsReg.map((m) => reg.find((r) => r.model === m && r.scenario.startsWith("A:"))?.test_rmse ?? 0);
    const rmseMid = modelsReg.map((m) => reg.find((r) => r.model === m && r.scenario.startsWith("B:"))?.test_rmse ?? 0);

    upsertChart("chartMLRegression", {
      type: "bar",
      data: {
        labels: modelsReg,
        datasets: [
          { label: "A: Early-Warning (No G1/G2)", data: rmseEarly, backgroundColor: "#3b82f6", borderRadius: 5 },
          { label: "B: Mid-Year (With G1/G2)", data: rmseMid, backgroundColor: "#14b8a6", borderRadius: 5 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { barValueLabels: { enabled: true, format: (v) => v.toFixed(2) } },
        scales: { y: { beginAtZero: true, max: 5.5, title: { display: true, text: "Test RMSE (Lower is Better)" } } },
      },
    });
  }

  function renderStudentsTable(rows) {
    const riskFilter = document.getElementById("studentRiskFilter").value;
    const query = document.getElementById("studentSearch").value.trim().toLowerCase();

    const filtered = rows.filter((r) => {
      if (riskFilter !== "All" && r.risk_tier !== riskFilter) return false;
      if (query) {
        const hay = `${r.subject} ${r.school} ${r.Mjob} ${r.Fjob} ${r.G3} ${r.risk_tier}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageRows = filtered.slice(start, start + PAGE_SIZE);

    const badgeClass = (tier) =>
      tier === "Low Risk" ? "badge-low" : tier === "Moderate Risk" ? "badge-mod" : "badge-high";

    document.getElementById("studentsTableBody").innerHTML = pageRows
      .map(
        (r) => `
      <tr>
        <td>${r.subject}</td>
        <td>${r.school}</td>
        <td>${r.sex}</td>
        <td>${r.age}</td>
        <td>${r.studytime}</td>
        <td>${r.failures}</td>
        <td>${r.higher}</td>
        <td>${r.absences}</td>
        <td>${r.G1}</td>
        <td>${r.G2}</td>
        <td><strong>${r.G3}</strong></td>
        <td><span class="badge ${badgeClass(r.risk_tier)}">${r.risk_tier}</span></td>
      </tr>`
      )
      .join("");

    document.getElementById("tableCountInfo").textContent =
      `Showing ${filtered.length ? start + 1 : 0}–${Math.min(start + PAGE_SIZE, filtered.length)} of ${filtered.length} students`;
    document.getElementById("pageIndicator").textContent = `Page ${currentPage} of ${totalPages}`;
    document.getElementById("prevPageBtn").disabled = currentPage <= 1;
    document.getElementById("nextPageBtn").disabled = currentPage >= totalPages;
  }

  function renderReportsTable() {
    document.getElementById("hypothesisTableBody").innerHTML = DATA.hypothesis_tests
      .map(
        (h) => `
      <tr>
        <td><strong>${h.hypothesis}</strong></td>
        <td>${h.group_a}</td>
        <td>${h.mean_a}</td>
        <td>${h.group_b}</td>
        <td>${h.mean_b}</td>
        <td>${h.diff_a_minus_b > 0 ? "+" + h.diff_a_minus_b : h.diff_a_minus_b}</td>
        <td>${h.p_mann_whitney}</td>
        <td><span class="badge ${h.significant_at_0.05 ? "badge-low" : "badge-mod"}">${h.significant_at_0.05 ? "Yes (p<0.05)" : "No"}</span></td>
      </tr>`
      )
      .join("");
  }

  async function updateRiskSimulator() {
    const failures = Number(document.getElementById("simFailures").value);
    const goout = Number(document.getElementById("simGoout").value);
    const absences = Number(document.getElementById("simAbsences").value);
    const studytime = Number(document.getElementById("simStudytime").value);
    const higher = document.getElementById("simHigher").value;
    const schoolsup = document.getElementById("simSchoolsup").value;

    document.getElementById("valFailures").textContent = failures;
    document.getElementById("valGoout").textContent = goout;
    document.getElementById("valAbsences").textContent = absences;
    document.getElementById("valStudytime").textContent = studytime;

    let prob = null;

    // Use real Flask ML endpoint if running via app.py
    if (window.location.protocol.startsWith("http")) {
      try {
        const res = await fetch("/api/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ failures, goout, absences, studytime, higher, schoolsup }),
        });
        if (res.ok) {
          const data = await res.json();
          prob = data.at_risk_probability;
        }
      } catch (_) {
        // Fall back to deterministic client-side scoring when hosted statically
      }
    }

    if (prob === null) {
      const z =
        -1.35 +
        0.78 * failures +
        0.34 * (goout - 3) +
        0.03 * absences -
        0.25 * (studytime - 2) +
        (higher === "no" ? 0.95 : 0) +
        (schoolsup === "yes" ? 0.45 : 0);
      prob = 1 / (1 + Math.exp(-z));
    }

    const pctVal = Math.round(prob * 100);
    const isRisk = prob >= 0.5;
    const box = document.getElementById("simResultBox");
    const badge = document.getElementById("simBadge");

    box.className = `sim-result ${isRisk ? "is-risk" : "is-safe"}`;
    badge.className = `sim-badge badge ${isRisk ? "badge-high" : "badge-low"}`;
    badge.textContent = isRisk ? "At-Risk Flagged" : "On-Track";
    document.getElementById("simProb").textContent = `${pctVal}%`;
  }

  function exportFilteredCsv(rows) {
    if (!rows.length) return;
    const headers = Object.keys(rows[0]);
    const lines = [
      headers.join(","),
      ...rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? "")).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "student_performance_filtered.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function refreshAll() {
    const rows = getFilteredStudents();
    updateKPIs(rows);
    renderOverviewCharts(rows);
    renderPerformanceTab(rows);
    renderAttendanceTab(rows);
    renderStudentsTable(rows);
  }

  // Event Wiring
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  ["filterSubject", "filterSchool", "filterSex", "filterAddress"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => {
      currentPage = 1;
      refreshAll();
    });
  });

  document.getElementById("resetFiltersBtn").addEventListener("click", () => {
    document.getElementById("filterSubject").value = "Mathematics";
    document.getElementById("filterSchool").value = "All";
    document.getElementById("filterSex").value = "All";
    document.getElementById("filterAddress").value = "All";
    currentPage = 1;
    refreshAll();
  });

  document.getElementById("studentRiskFilter").addEventListener("change", () => {
    currentPage = 1;
    renderStudentsTable(getFilteredStudents());
  });
  document.getElementById("studentSearch").addEventListener("input", () => {
    currentPage = 1;
    renderStudentsTable(getFilteredStudents());
  });
  document.getElementById("prevPageBtn").addEventListener("click", () => {
    if (currentPage > 1) {
      currentPage--;
      renderStudentsTable(getFilteredStudents());
    }
  });
  document.getElementById("nextPageBtn").addEventListener("click", () => {
    currentPage++;
    renderStudentsTable(getFilteredStudents());
  });

  ["simFailures", "simGoout", "simAbsences", "simStudytime", "simHigher", "simSchoolsup"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateRiskSimulator);
  });

  document.getElementById("downloadCsvBtn").addEventListener("click", () => {
    exportFilteredCsv(getFilteredStudents());
  });

  // Initial Render
  renderMLTab();
  renderReportsTable();
  updateRiskSimulator();
  refreshAll();
})();
