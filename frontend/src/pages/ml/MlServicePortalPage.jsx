import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Activity,
    AlertTriangle,
    Award,
    BarChart3,
    BrainCircuit,
    CheckCircle2,
    Database,
    History,
    Info,
    LayoutDashboard,
    Lock,
    RefreshCw,
    Server,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Table2,
} from "lucide-react";
import MlLayout from "../../components/MlLayout";
import { useToast } from "../../context/ToastContext";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

async function mlRequest(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
        ...options,
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(payload.detail || `Request failed (${res.status})`);
    }
    return payload;
}

const VIEW_META = {
    overview: {
        title: "Loan Default Model Monitoring",
        subtitle: "Model versions, evaluation results, and prediction service status",
        icon: LayoutDashboard,
    },
    comparison: {
        title: "Model Comparison",
        subtitle: "Head-to-head candidate evaluation and database model registry",
        icon: BarChart3,
    },
    runs: {
        title: "Training Runs",
        subtitle: "Recorded training jobs and evaluation metrics stored in MySQL",
        icon: History,
    },
    dataset: {
        title: "Dataset & Features",
        subtitle: "Training split, class balance, and non-PII feature schema",
        icon: Database,
    },
    monitor: {
        title: "Live Scoring Monitor",
        subtitle: "Aggregate prediction service activity and recent production assessments",
        icon: Activity,
    },
    governance: {
        title: "Governance & Alerts",
        subtitle: "Data quality checks, monitoring alert states, and activation policy",
        icon: ShieldAlert,
    },
};

const METRIC_OPTIONS = [
    { key: "roc_auc", label: "ROC-AUC", lowerIsBetter: false, format: (v) => v.toFixed(4) },
    { key: "pr_auc", label: "PR-AUC", lowerIsBetter: false, format: (v) => v.toFixed(4) },
    { key: "recall", label: "Recall", lowerIsBetter: false, format: (v) => `${(v * 100).toFixed(2)}%` },
    { key: "precision", label: "Precision", lowerIsBetter: false, format: (v) => `${(v * 100).toFixed(2)}%` },
    { key: "f1", label: "F1 Score", lowerIsBetter: false, format: (v) => v.toFixed(4) },
    { key: "brier_score", label: "Brier Score", lowerIsBetter: true, format: (v) => v.toFixed(4) },
];

const FEATURE_META = {
    tenure_months: { label: "Membership Tenure", unit: "Months", group: "Member Profile" },
    savings_balance: { label: "Normal Savings Balance", unit: "KSh", group: "Savings & Shares" },
    share_capital: { label: "Share Capital", unit: "KSh", group: "Savings & Shares" },
    monthly_contribution_avg: { label: "Avg Monthly Contribution", unit: "KSh (180d)", group: "Contributions" },
    missed_contribution_days_90d: { label: "Missed Daily Dues", unit: "Days (90d)", group: "Contributions" },
    vehicle_count: { label: "Active Matatu Vehicles", unit: "Count", group: "Fleet" },
    active_loans_count: { label: "Concurrent Active Loans", unit: "Count", group: "Loan History" },
    existing_loan_balance: { label: "Existing Loan Balance", unit: "KSh", group: "Loan History" },
    current_arrears_amount: { label: "Current Arrears Amount", unit: "KSh", group: "Loan History" },
    max_days_past_due_history: { label: "Max Days Past Due", unit: "Days", group: "Loan History" },
    requested_amount: { label: "Requested Loan Amount", unit: "KSh", group: "Application" },
    requested_term_months: { label: "Requested Term", unit: "Months", group: "Application" },
    declared_monthly_income: { label: "Declared Monthly Income", unit: "KSh", group: "Affordability" },
    guarantor_count: { label: "Guarantor Count", unit: "Members", group: "Application" },
    loan_to_savings_ratio: { label: "Loan-to-Savings Ratio", unit: "Derived ratio", group: "Engineered Ratio" },
    debt_service_ratio: { label: "Debt-Service Ratio", unit: "Derived ratio", group: "Engineered Ratio" },
};

function formatDateTime(iso) {
    if (!iso) return "—";
    try {
        return new Date(iso).toLocaleString("en-KE", {
            year: "numeric",
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return iso;
    }
}

function formatAgeDays(iso) {
    if (!iso) return "—";
    const diffMs = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(diffMs) || diffMs < 0) return "Today";
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (days === 0) return "Today";
    if (days === 1) return "1 day ago";
    return `${days} days ago`;
}

function tierBadgeClass(tier) {
    switch ((tier || "").toUpperCase()) {
        case "LOW":
            return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800";
        case "MEDIUM":
            return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800";
        case "HIGH":
            return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800";
        default:
            return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    }
}

function statusBadgeClass(st) {
    switch ((st || "").toUpperCase()) {
        case "COMPLETE":
        case "COMPLETED":
        case "ACTIVE":
            return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800";
        case "INCOMPLETE":
        case "VALIDATED":
        case "CANDIDATE":
        case "STALE":
        case "RUNNING":
            return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800";
        case "FAILED":
        case "UNAVAILABLE":
            return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800";
        default:
            return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    }
}

export default function MlServicePortalPage() {
    const toast = useToast();
    const [activeTab, setActiveTab] = useState("overview");
    const [selectedMetric, setSelectedMetric] = useState("roc_auc");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [inspectedAlgo, setInspectedAlgo] = useState("");
    const [alertPreview, setAlertPreview] = useState("LIVE");
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [lastRefreshedAt, setLastRefreshedAt] = useState(null);
    const [data, setData] = useState(null);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        try {
            const res = await mlRequest("/api/ml-service/overview");
            setData(res);
            setLastRefreshedAt(new Date().toISOString());
        } catch (err) {
            toast.error(err.message || "Failed to load ML monitoring data.");
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    const meta = data?.active_metadata || null;
    const service = data?.service || {};
    const monitor = data?.monitoring || {};
    const trainingRuns = useMemo(() => data?.training_runs || [], [data]);
    const registeredModels = useMemo(() => data?.registered_models || [], [data]);

    const candidates = useMemo(() => {
        if (Array.isArray(meta?.all_candidates) && meta.all_candidates.length > 0) {
            return meta.all_candidates;
        }
        return [];
    }, [meta]);

    const winnerAlgo =
        meta?.algorithm_name ||
        registeredModels.find((m) => m.status === "ACTIVE")?.algorithm_name ||
        "—";

    const winnerMetrics = useMemo(() => {
        if (meta?.metrics) return meta.metrics;
        return candidates.find((c) => c.algorithm === winnerAlgo) || null;
    }, [meta, candidates, winnerAlgo]);

    const metricConfig =
        METRIC_OPTIONS.find((m) => m.key === selectedMetric) || METRIC_OPTIONS[0];

    const bestForMetric = useMemo(() => {
        if (!candidates.length) return null;
        return [...candidates].sort((a, b) =>
            metricConfig.lowerIsBetter
                ? (a[metricConfig.key] ?? 999) - (b[metricConfig.key] ?? 999)
                : (b[metricConfig.key] ?? -1) - (a[metricConfig.key] ?? -1)
        )[0];
    }, [candidates, metricConfig]);

    const filteredCandidates = useMemo(() => {
        if (statusFilter === "ALL") return candidates;
        return candidates.filter((cand) => {
            const isWinner = cand.algorithm === winnerAlgo;
            return statusFilter === "ACTIVE" ? isWinner : !isWinner;
        });
    }, [candidates, statusFilter, winnerAlgo]);

    useEffect(() => {
        if (!inspectedAlgo && candidates.length > 0) {
            setInspectedAlgo(bestForMetric?.algorithm || candidates[0].algorithm);
        }
    }, [candidates, bestForMetric, inspectedAlgo]);

    const inspectedCandidate = useMemo(() => {
        return (
            candidates.find((c) => c.algorithm === inspectedAlgo) ||
            bestForMetric ||
            candidates[0] ||
            null
        );
    }, [candidates, inspectedAlgo, bestForMetric]);

    const handleSync = async () => {
        setSyncing(true);
        try {
            const res = await mlRequest("/api/ml-service/sync-metadata", { method: "POST" });
            toast.success(
                `Synced ${res.synced_models} models & ${res.synced_metrics} metrics (${res.winner_algorithm} active).`
            );
            await loadOverview();
        } catch (err) {
            toast.error(err.message || "Failed to sync ML metadata.");
        } finally {
            setSyncing(false);
        }
    };

    const datasetRows = Number(meta?.dataset_rows || 0);
    const trainRows = datasetRows ? Math.round(datasetRows * 0.8) : 0;
    const testRows = datasetRows ? datasetRows - trainRows : 0;
    const defaultRate = Number(meta?.default_rate || 0);
    const nonDefaultRate = Math.max(0, 1 - defaultRate);

    const statusCounts = monitor.by_status || {};
    const tierCounts = monitor.by_tier || {};
    const totalAssessments = Number(monitor.total_assessments || 0);
    const incompleteCount = Number(statusCounts.INCOMPLETE || 0);
    const incompleteRate = totalAssessments
        ? ((incompleteCount / totalAssessments) * 100).toFixed(2)
        : "0.00";

    const latestRun = trainingRuns[0] || null;
    const currentView = VIEW_META[activeTab] || VIEW_META.overview;

    const navbarActions = (
        <>
            <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${service.online
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300"
                    }`}
            >
                <span
                    className={`h-1.5 w-1.5 rounded-full ${service.online ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                />
                {loading ? "Checking…" : service.online ? "Service Healthy" : "Service Offline"}
            </span>
            <button
                type="button"
                onClick={loadOverview}
                disabled={loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F294A] transition hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-white/10 dark:bg-[#183152] dark:text-[#EBF1FF] dark:hover:bg-[#1E3A5F]"
            >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                <span className="hidden lg:inline">Refresh Status</span>
            </button>
            <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#174A96] disabled:opacity-60"
            >
                <Sparkles className={`h-3.5 w-3.5 ${syncing ? "animate-pulse" : ""}`} />
                <span>{syncing ? "Syncing…" : "Sync Metadata"}</span>
            </button>
        </>
    );

    const activeAlertState =
        alertPreview === "LIVE"
            ? service.online
                ? "HEALTHY"
                : "UNAVAILABLE"
            : alertPreview;

    return (
        <MlLayout
            title={currentView.title}
            icon={currentView.icon}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            serviceOnline={Boolean(service.online)}
            serviceLoading={loading}
            serviceUrl={service.url || "http://127.0.0.1:8001"}
            counts={{
                models: registeredModels.length,
                runs: trainingRuns.length,
                assessments: totalAssessments,
            }}
            navbarActions={navbarActions}
        >
            <div className="w-full space-y-5">
                {/* Compact Subheader Row matching Stitch */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                        {currentView.subtitle}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                            Last refreshed:{" "}
                            <strong className="font-medium text-[#0F294A] dark:text-white">
                                {formatDateTime(lastRefreshedAt)}
                            </strong>
                        </span>
                        <div className="flex items-center gap-1.5 sm:hidden">
                            <button
                                type="button"
                                onClick={loadOverview}
                                disabled={loading}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                                Refresh
                            </button>
                            <button
                                type="button"
                                onClick={handleSync}
                                disabled={syncing}
                                className="inline-flex items-center gap-1 rounded-md bg-[#1D5BB8] px-2.5 py-1 text-xs font-medium text-white"
                            >
                                <Sparkles className="h-3 w-3" />
                                Sync
                            </button>
                        </div>
                    </div>
                </div>

                {/* DB sync notice if not yet synced */}
                {!loading && registeredModels.length < 2 && (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-blue-200 bg-[#E6F0FA] px-4 py-3 text-sm text-[#0F294A] sm:flex-row sm:items-center dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-100">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8]" />
                            <span>
                                Your database registry doesn&apos;t have all benchmarked candidate
                                models yet. Click <strong>Sync Metadata</strong> to persist runs and
                                metrics into <code className="text-xs">ml_models</code>,{" "}
                                <code className="text-xs">ml_training_runs</code>, and{" "}
                                <code className="text-xs">ml_training_metrics</code>.
                            </span>
                        </div>
                    </div>
                )}

                {/* ==================== DASHBOARD (OVERVIEW) ==================== */}
                {activeTab === "overview" && (
                    <div className="space-y-5">
                        {/* Stitch-style "Currently Active Model" Hero Banner */}
                        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                                <div className="flex items-center gap-2">
                                    <CheckCircle2 className="h-4.5 w-4.5 text-[#1D5BB8]" />
                                    <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Currently Active Model
                                    </h2>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                                        Active
                                    </span>
                                    <span
                                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${service.online
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                                            : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300"
                                            }`}
                                    >
                                        <span
                                            className={`h-1.5 w-1.5 rounded-full ${service.online ? "bg-emerald-500" : "bg-rose-500"
                                                }`}
                                        />
                                        {service.online ? "Service Healthy" : "Service Offline"}
                                    </span>
                                </div>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Model &amp; Version
                                    </p>
                                    <p className="mt-1 font-semibold text-[#0F294A] dark:text-white">
                                        {meta?.model_version || "Utimo-PD-v1.0.0"}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {winnerAlgo}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Schema &amp; Threshold
                                    </p>
                                    <p className="mt-1 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        {meta?.feature_schema_version || "fs-v1.0"} ·{" "}
                                        {meta?.default_threshold != null
                                            ? Number(meta.default_threshold).toFixed(2)
                                            : "0.35"}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {meta?.feature_columns?.length || 16} non-PII features
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Training Dataset &amp; Run
                                    </p>
                                    <p className="mt-1 font-semibold text-[#0F294A] dark:text-white">
                                        {meta?.training_data_version || "utimo-synth-v1.0"}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {latestRun
                                            ? `Run #${latestRun.ml_training_run_id} · ${latestRun.run_status}`
                                            : "Synced metadata"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Test Split Evaluation
                                    </p>
                                    <p className="mt-1 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        ROC-AUC{" "}
                                        {winnerMetrics?.roc_auc != null
                                            ? Number(winnerMetrics.roc_auc).toFixed(4)
                                            : "—"}
                                    </p>
                                    <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                        PR-AUC{" "}
                                        {winnerMetrics?.pr_auc != null
                                            ? Number(winnerMetrics.pr_auc).toFixed(4)
                                            : "—"}{" "}
                                        · {testRows || 600} rows
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Last Successful Assessment
                                    </p>
                                    <p className="mt-1 font-semibold text-[#0F294A] dark:text-white">
                                        {monitor.last_assessed_at
                                            ? formatDateTime(monitor.last_assessed_at)
                                            : "—"}
                                    </p>
                                    <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                        {totalAssessments} total assessments
                                    </p>
                                </div>
                            </div>

                            {/* Decision Support Notice */}
                            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#BFDBFE] bg-[#E6F0FA]/70 px-3.5 py-2.5 text-xs text-[#0F294A] dark:border-blue-900/60 dark:bg-blue-950/35 dark:text-blue-100">
                                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D5BB8]" />
                                <p>
                                    <strong>Decision Support Notice:</strong> Predictions support
                                    Credit Officer and Committee review. They do not automatically
                                    determine loan eligibility or the final loan decision.
                                </p>
                            </div>
                        </section>

                        {/* Top KPI Summary Cards */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        ML Service
                                    </span>
                                    <Server
                                        className={`h-4 w-4 ${service.online ? "text-emerald-600" : "text-rose-500"
                                            }`}
                                    />
                                </div>
                                <div className="mt-2 flex items-center gap-2">
                                    <span
                                        className={`h-2.5 w-2.5 rounded-full ${service.online ? "bg-emerald-500" : "bg-rose-500"
                                            }`}
                                    />
                                    <span className="text-lg font-semibold text-[#0F294A] dark:text-white">
                                        {loading ? "Checking…" : service.online ? "Online" : "Offline"}
                                    </span>
                                </div>
                                <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                                    {service.url || "http://127.0.0.1:8001"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        Winning Model
                                    </span>
                                    <Award className="h-4 w-4 text-[#1D5BB8]" />
                                </div>
                                <p className="mt-2 truncate text-lg font-semibold text-[#0F294A] dark:text-white">
                                    {winnerAlgo}
                                </p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    {meta?.model_version || "—"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        Test ROC-AUC
                                    </span>
                                    <BrainCircuit className="h-4 w-4 text-[#1D5BB8]" />
                                </div>
                                <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                    {winnerMetrics?.roc_auc != null
                                        ? Number(winnerMetrics.roc_auc).toFixed(4)
                                        : "—"}
                                </p>
                                <p className="mt-1 text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                                    PR-AUC{" "}
                                    {winnerMetrics?.pr_auc != null
                                        ? Number(winnerMetrics.pr_auc).toFixed(4)
                                        : "—"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        Training Set
                                    </span>
                                    <Database className="h-4 w-4 text-[#1D5BB8]" />
                                </div>
                                <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                    {datasetRows ? datasetRows.toLocaleString() : "—"}
                                </p>
                                <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                    {datasetRows
                                        ? `${(defaultRate * 100).toFixed(1)}% default rate`
                                        : "No dataset loaded"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        Live Assessments
                                    </span>
                                    <Activity className="h-4 w-4 text-[#1D5BB8]" />
                                </div>
                                <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                    {totalAssessments.toLocaleString()}
                                </p>
                                <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                    {statusCounts.COMPLETE || 0} complete ·{" "}
                                    {(statusCounts.FAILED || 0) + (statusCounts.UNAVAILABLE || 0)}{" "}
                                    failed
                                </p>
                            </div>
                        </div>

                        {/* Leaderboard + Compact Prediction Activity */}
                        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                            {/* Interactive Metric Leaderboard */}
                            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                    <div>
                                        <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                            Candidate Algorithm Leaderboard
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            80/20 stratified test split · {testRows || 600} unseen
                                            loan applications
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {METRIC_OPTIONS.map((opt) => (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => setSelectedMetric(opt.key)}
                                                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${selectedMetric === opt.key
                                                    ? "bg-[#1D5BB8] text-white"
                                                    : "bg-[#F4F6F9] text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                                    }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-4 pt-2">
                                    {candidates.length === 0 ? (
                                        <p className="text-sm text-slate-500">
                                            No candidate metrics available yet.
                                        </p>
                                    ) : (
                                        candidates.map((cand) => {
                                            const val = Number(cand[metricConfig.key] || 0);
                                            const isWinner = cand.algorithm === winnerAlgo;
                                            const isMetricLeader =
                                                cand.algorithm === bestForMetric?.algorithm;
                                            const pct = metricConfig.lowerIsBetter
                                                ? Math.max(8, Math.min(100, (1 - val) * 100))
                                                : Math.max(5, Math.min(100, val * 100));

                                            return (
                                                <div key={cand.algorithm} className="space-y-1.5">
                                                    <div className="flex items-center justify-between text-sm">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-semibold text-[#0F294A] dark:text-white">
                                                                {cand.algorithm}
                                                            </span>
                                                            {isWinner && (
                                                                <span className="rounded-full bg-[#E6F0FA] px-2 py-0.5 text-[11px] font-medium text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300">
                                                                    Deployed Winner
                                                                </span>
                                                            )}
                                                            {isMetricLeader && !isWinner && (
                                                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                                                    Best {metricConfig.label}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                            {metricConfig.format(val)}
                                                        </span>
                                                    </div>
                                                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                        <div
                                                            className={`h-full rounded-full transition-all duration-300 ${isWinner
                                                                ? "bg-[#1D5BB8]"
                                                                : isMetricLeader
                                                                    ? "bg-emerald-500"
                                                                    : "bg-slate-400 dark:bg-slate-500"
                                                                }`}
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                <div className="space-y-1 rounded-lg bg-[#F4F6F9] p-3.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                                    <p className="font-semibold text-[#0F294A] dark:text-white">
                                        Why {winnerAlgo} was selected
                                    </p>
                                    <p>
                                        {winnerAlgo} achieved the highest test{" "}
                                        <strong>ROC-AUC</strong> (
                                        {winnerMetrics?.roc_auc?.toFixed(4) || "0.8697"}) and{" "}
                                        <strong>PR-AUC</strong> (
                                        {winnerMetrics?.pr_auc?.toFixed(4) || "0.8008"}), caught{" "}
                                        <strong>
                                            {winnerMetrics?.recall != null
                                                ? `${(winnerMetrics.recall * 100).toFixed(2)}%`
                                                : "84.57%"}
                                        </strong>{" "}
                                        of actual defaults (highest recall), and provides exact
                                        interpretable log-odds factor explanations for Credit
                                        Officers and the Committee.
                                    </p>
                                </div>
                            </div>

                            {/* Stitch-style Prediction Service Activity Card */}
                            <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                                <div className="space-y-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                                Prediction Service Activity
                                            </h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                Aggregate counts only. Zero member PII or raw
                                                feature payloads.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab("monitor")}
                                            className="shrink-0 text-xs font-medium text-[#1D5BB8] hover:underline"
                                        >
                                            View details
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 text-sm tabular-nums sm:grid-cols-3">
                                        {[
                                            { key: "COMPLETE", label: "Complete", color: "text-emerald-600 dark:text-emerald-400" },
                                            { key: "INCOMPLETE", label: "Incomplete", color: "text-amber-600 dark:text-amber-400" },
                                            { key: "FAILED", label: "Failed", color: "text-rose-600 dark:text-rose-400" },
                                            { key: "UNAVAILABLE", label: "Unavailable", color: "text-slate-700 dark:text-slate-200" },
                                            { key: "STALE", label: "Stale", color: "text-slate-700 dark:text-slate-200" },
                                        ].map((item) => (
                                            <div
                                                key={item.key}
                                                className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 dark:border-slate-800 dark:bg-slate-800/50"
                                            >
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {item.label}
                                                </p>
                                                <p className={`mt-1 text-xl font-bold ${item.color}`}>
                                                    {statusCounts[item.key] || 0}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-2 border-t border-slate-100 pt-3.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                    <div className="flex justify-between gap-2">
                                        <span>Average predicted PD</span>
                                        <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {monitor.avg_default_probability != null
                                                ? `${(monitor.avg_default_probability * 100).toFixed(2)}%`
                                                : "—"}
                                        </span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span>Risk Tier Policy</span>
                                        <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            L &lt;{((meta?.risk_tiers?.LOW_MAX ?? 0.12) * 100).toFixed(0)}% ·
                                            M &lt;{((meta?.risk_tiers?.MEDIUM_MAX ?? 0.25) * 100).toFixed(0)}% ·
                                            H &ge;{((meta?.risk_tiers?.MEDIUM_MAX ?? 0.25) * 100).toFixed(0)}%
                                        </span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span>Model Trained</span>
                                        <span className="font-semibold text-[#0F294A] dark:text-white">
                                            {formatDateTime(meta?.trained_at)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ==================== MODEL COMPARISON ==================== */}
                {activeTab === "comparison" && (
                    <div className="space-y-5">
                        {/* Filter Controls + Top Candidate Banner */}
                        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Model Status
                                    </label>
                                    <select
                                        value={statusFilter}
                                        onChange={(e) => setStatusFilter(e.target.value)}
                                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    >
                                        <option value="ALL">All Statuses</option>
                                        <option value="ACTIVE">Active (Production)</option>
                                        <option value="VALIDATED">Validated Candidates</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Selection Metric
                                    </label>
                                    <select
                                        value={selectedMetric}
                                        onChange={(e) => setSelectedMetric(e.target.value)}
                                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    >
                                        {METRIC_OPTIONS.map((opt) => (
                                            <option key={opt.key} value={opt.key}>
                                                {opt.label}{" "}
                                                {opt.lowerIsBetter ? "(Lower is better)" : "(Higher is better)"}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Dataset
                                    </label>
                                    <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                                        {meta?.training_data_version || "utimo-synth-v1.0"} (
                                        {datasetRows.toLocaleString()} rows)
                                    </div>
                                </div>
                            </div>

                            {bestForMetric && (
                                <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#BFDBFE] bg-[#E6F0FA]/60 px-4 py-3 sm:flex-row sm:items-center dark:border-blue-900/60 dark:bg-blue-950/35">
                                    <div className="flex items-start gap-2.5 text-sm">
                                        <Award className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#1D5BB8]" />
                                        <div>
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                Top model under {metricConfig.label}:{" "}
                                                {bestForMetric.algorithm}
                                            </p>
                                            <p className="text-xs text-slate-600 tabular-nums dark:text-slate-300">
                                                Score:{" "}
                                                <strong>
                                                    {metricConfig.format(
                                                        Number(bestForMetric[metricConfig.key] || 0)
                                                    )}
                                                </strong>{" "}
                                                on identical 80/20 stratified test split (
                                                {testRows || 600} rows).
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setInspectedAlgo(bestForMetric.algorithm)}
                                        className="shrink-0 rounded-lg border border-[#1D5BB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D5BB8] transition hover:bg-[#1D5BB8] hover:text-white dark:bg-slate-900"
                                    >
                                        Inspect Candidate
                                    </button>
                                </div>
                            )}

                            {/* Side-by-Side Table */}
                            <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                                <div className="flex items-center justify-between border-b border-slate-200 bg-[#F8FAFC] px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60">
                                    <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                        Side-by-Side Model Evaluation
                                    </h3>
                                    <Table2 className="h-4 w-4 text-slate-400" />
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-[#F4F6F9] text-xs uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                                            <tr>
                                                <th className="px-5 py-3">Algorithm</th>
                                                <th className="px-4 py-3">Status</th>
                                                <th className="px-4 py-3 text-right">ROC-AUC</th>
                                                <th className="px-4 py-3 text-right">PR-AUC</th>
                                                <th className="px-4 py-3 text-right">Precision</th>
                                                <th className="px-4 py-3 text-right">Recall</th>
                                                <th className="px-4 py-3 text-right">F1 Score</th>
                                                <th className="px-5 py-3 text-right">Brier (↓)</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                                            {filteredCandidates.map((cand) => {
                                                const isWinner = cand.algorithm === winnerAlgo;
                                                return (
                                                    <tr
                                                        key={cand.algorithm}
                                                        onClick={() => setInspectedAlgo(cand.algorithm)}
                                                        className={`cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${isWinner ? "bg-[#E6F0FA]/50 dark:bg-blue-950/25" : ""
                                                            }`}
                                                    >
                                                        <td className="px-5 py-3.5 font-semibold text-[#0F294A] dark:text-white">
                                                            {cand.algorithm}
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <span
                                                                className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(
                                                                    isWinner ? "ACTIVE" : "VALIDATED"
                                                                )}`}
                                                            >
                                                                {isWinner ? "ACTIVE" : "VALIDATED"}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right font-medium">
                                                            {Number(cand.roc_auc).toFixed(4)}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right">
                                                            {Number(cand.pr_auc).toFixed(4)}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right">
                                                            {(Number(cand.precision) * 100).toFixed(2)}%
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right font-medium">
                                                            {(Number(cand.recall) * 100).toFixed(2)}%
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right">
                                                            {Number(cand.f1).toFixed(4)}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right">
                                                            {Number(cand.brier_score).toFixed(4)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </section>

                        {/* Interactive Candidate Evaluation Detail Panel */}
                        {inspectedCandidate && (
                            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                    <div>
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            Model Evaluation Detail
                                        </p>
                                        <h3 className="text-lg font-bold text-[#0F294A] dark:text-white">
                                            {inspectedCandidate.algorithm}{" "}
                                            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                                ({inspectedCandidate.algorithm === winnerAlgo ? "Active" : "Candidate"})
                                            </span>
                                        </h3>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {candidates.map((cand) => {
                                            const active = cand.algorithm === inspectedCandidate.algorithm;
                                            return (
                                                <button
                                                    key={cand.algorithm}
                                                    type="button"
                                                    onClick={() => setInspectedAlgo(cand.algorithm)}
                                                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${active
                                                        ? "border-[#0F294A] bg-[#0F294A] text-white dark:border-[#1D5BB8] dark:bg-[#1D5BB8]"
                                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                        }`}
                                                >
                                                    {cand.algorithm}{" "}
                                                    {cand.algorithm === winnerAlgo ? "(Active)" : ""}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="rounded-lg border border-[#BFDBFE] bg-[#E6F0FA]/60 px-3.5 py-2.5 text-xs text-[#0F294A] dark:border-blue-900/60 dark:bg-blue-950/35 dark:text-blue-100">
                                    Comparable with Active Model ({winnerAlgo}): Both runs share
                                    target definition (60+ days past due), feature schema{" "}
                                    <strong>{meta?.feature_schema_version || "fs-v1.0"}</strong>, and
                                    the identical 80/20 stratified split ({testRows || 600} test
                                    loans).
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                    {METRIC_OPTIONS.map((m) => {
                                        const candVal = Number(inspectedCandidate[m.key] || 0);
                                        const winVal = Number(winnerMetrics?.[m.key] || 0);
                                        const diff = candVal - winVal;
                                        const isBetter = m.lowerIsBetter ? diff < -0.0001 : diff > 0.0001;
                                        const isWorse = m.lowerIsBetter ? diff > 0.0001 : diff < -0.0001;
                                        return (
                                            <div
                                                key={m.key}
                                                className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 tabular-nums dark:border-slate-800 dark:bg-slate-800/50"
                                            >
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {m.label}
                                                </p>
                                                <div className="mt-1 flex items-baseline justify-between gap-2">
                                                    <span className="text-xl font-bold text-[#0F294A] dark:text-white">
                                                        {m.format(candVal)}
                                                    </span>
                                                    <span
                                                        className={`text-xs font-medium ${isBetter
                                                            ? "text-emerald-600 dark:text-emerald-400"
                                                            : isWorse
                                                                ? "text-rose-600 dark:text-rose-400"
                                                                : "text-slate-500 dark:text-slate-400"
                                                            }`}
                                                    >
                                                        {inspectedCandidate.algorithm === winnerAlgo
                                                            ? "Baseline"
                                                            : `${diff >= 0 ? "+" : ""}${m.key === "recall" || m.key === "precision"
                                                                ? `${(diff * 100).toFixed(2)}%`
                                                                : diff.toFixed(4)
                                                            }`}
                                                    </span>
                                                </div>
                                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                    Active: {m.format(winVal)}
                                                </p>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {/* Registered DB Models */}
                        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Database Model Registry (<code className="text-xs">ml_models</code>)
                                </h3>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-[#F4F6F9] text-xs uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                                        <tr>
                                            <th className="px-5 py-3">Model Name</th>
                                            <th className="px-4 py-3">Version</th>
                                            <th className="px-4 py-3">Algorithm</th>
                                            <th className="px-4 py-3">Dataset</th>
                                            <th className="px-4 py-3">Threshold</th>
                                            <th className="px-4 py-3">Status</th>
                                            <th className="px-5 py-3">Registered</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {registeredModels.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="px-5 py-6 text-center text-slate-500"
                                                >
                                                    No rows in <code className="text-xs">ml_models</code>{" "}
                                                    yet. Click Sync Metadata above.
                                                </td>
                                            </tr>
                                        ) : (
                                            registeredModels.map((m) => (
                                                <tr key={m.ml_model_id}>
                                                    <td className="px-5 py-3 font-medium text-[#0F294A] dark:text-white">
                                                        {m.model_name}
                                                    </td>
                                                    <td className="px-4 py-3 tabular-nums">
                                                        {m.model_version}
                                                    </td>
                                                    <td className="px-4 py-3">{m.algorithm_name}</td>
                                                    <td className="px-4 py-3">
                                                        {m.training_data_version || "—"}
                                                    </td>
                                                    <td className="px-4 py-3 tabular-nums">
                                                        {m.default_threshold ?? "—"}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span
                                                            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(
                                                                m.status
                                                            )}`}
                                                        >
                                                            {m.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-3 text-xs text-slate-500">
                                                        {formatDateTime(m.registered_at)}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </div>
                )}

                {/* ==================== TRAINING RUNS ==================== */}
                {activeTab === "runs" && (
                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center dark:border-slate-800">
                            <div>
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Recent Training Runs (<code className="text-xs">ml_training_runs</code>)
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Running or failed training jobs leave the currently Active model unchanged.
                                </p>
                            </div>
                            <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                                {trainingRuns.length} run{trainingRuns.length === 1 ? "" : "s"} recorded
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#F4F6F9] text-xs uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                        <th className="px-5 py-3">Run Ref</th>
                                        <th className="px-4 py-3">Algorithm &amp; Version</th>
                                        <th className="px-4 py-3">Dataset</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Test Metrics</th>
                                        <th className="px-5 py-3">Completed</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                                    {trainingRuns.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                                                No training runs recorded in MySQL yet. Click{" "}
                                                <strong>Sync Metadata</strong> to populate run history.
                                            </td>
                                        </tr>
                                    ) : (
                                        trainingRuns.map((run) => (
                                            <tr key={run.ml_training_run_id}>
                                                <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#0F294A] dark:text-white">
                                                    RUN-{run.ml_training_run_id}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <p className="font-semibold text-[#0F294A] dark:text-white">
                                                        {run.algorithm_name || "—"}
                                                    </p>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                                        {run.model_version || "—"}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                                                    {run.dataset_reference || "—"}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span
                                                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(
                                                            run.run_status
                                                        )}`}
                                                    >
                                                        {run.run_status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {(run.metrics || []).slice(0, 4).map((m, idx) => (
                                                            <span
                                                                key={`${run.ml_training_run_id}-${m.metric_name}-${idx}`}
                                                                className="rounded-md bg-[#F4F6F9] px-2 py-0.5 text-[11px] font-medium text-[#0F294A] dark:bg-slate-800 dark:text-slate-200"
                                                            >
                                                                {m.metric_name}:{" "}
                                                                {Number(m.metric_value).toFixed(4)}
                                                            </span>
                                                        ))}
                                                        {(!run.metrics || run.metrics.length === 0) && (
                                                            <span className="text-xs text-slate-400">
                                                                Not recorded
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3.5 text-xs text-slate-500">
                                                    {formatDateTime(run.completed_at || run.created_at)}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {/* ==================== DATASET & FEATURES ==================== */}
                {activeTab === "dataset" && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Training Dataset &amp; Split
                                </h3>
                                <div className="grid grid-cols-2 gap-3 text-sm">
                                    <div className="rounded-lg bg-[#F4F6F9] p-3 dark:bg-slate-800/70">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Dataset Version
                                        </p>
                                        <p className="mt-0.5 font-semibold text-[#0F294A] dark:text-white">
                                            {meta?.training_data_version || "utimo-synth-v1.0"}
                                        </p>
                                    </div>
                                    <div className="rounded-lg bg-[#F4F6F9] p-3 dark:bg-slate-800/70">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Total Records
                                        </p>
                                        <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {datasetRows ? datasetRows.toLocaleString() : "—"}
                                        </p>
                                    </div>
                                    <div className="rounded-lg bg-[#F4F6F9] p-3 dark:bg-slate-800/70">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Train Split (80%)
                                        </p>
                                        <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {trainRows ? trainRows.toLocaleString() : "—"} rows
                                        </p>
                                    </div>
                                    <div className="rounded-lg bg-[#F4F6F9] p-3 dark:bg-slate-800/70">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Test Split (20%)
                                        </p>
                                        <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {testRows ? testRows.toLocaleString() : "—"} rows
                                        </p>
                                    </div>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Generated with domain-grounded matatu SACCO distributions
                                    (daily contributions, missed dues, garage waivers, active loans,
                                    arrears, guarantor counts, and savings multiplier).
                                    Privacy-by-design: zero names, phone numbers, emails, or
                                    National IDs enter the model.
                                </p>
                            </div>

                            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Class Balance (Target Distribution)
                                </h3>
                                <div className="space-y-3">
                                    <div className="flex h-5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                        <div
                                            className="h-full bg-emerald-500"
                                            style={{ width: `${(nonDefaultRate * 100).toFixed(1)}%` }}
                                            title={`Non-Default: ${(nonDefaultRate * 100).toFixed(1)}%`}
                                        />
                                        <div
                                            className="h-full bg-rose-500"
                                            style={{ width: `${(defaultRate * 100).toFixed(1)}%` }}
                                            title={`Default: ${(defaultRate * 100).toFixed(1)}%`}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between text-sm tabular-nums">
                                        <div className="flex items-center gap-2">
                                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                                            <span className="text-slate-700 dark:text-slate-200">
                                                Non-Default (0):{" "}
                                                <strong>{(nonDefaultRate * 100).toFixed(2)}%</strong>
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                                            <span className="text-slate-700 dark:text-slate-200">
                                                Default (1):{" "}
                                                <strong>{(defaultRate * 100).toFixed(2)}%</strong>
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="rounded-lg bg-[#F4F6F9] p-3 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                                    <strong>Definition:</strong>{" "}
                                    {meta?.target_definition ||
                                        "is_defaulted = 1 if loan reached 60+ days past due"}
                                    <br />
                                    <strong>Imbalance handling:</strong> Stratified split +{" "}
                                    <code>class_weight=&quot;balanced&quot;</code> on
                                    LogisticRegression &amp; RandomForest.
                                </div>
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Non-PII Feature Schema ({meta?.feature_columns?.length || 0}{" "}
                                    features)
                                </h3>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-[#F4F6F9] text-xs uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                                        <tr>
                                            <th className="px-5 py-3">Feature Code</th>
                                            <th className="px-4 py-3">Display Label</th>
                                            <th className="px-4 py-3">Group</th>
                                            <th className="px-4 py-3">Unit</th>
                                            <th className="px-5 py-3 text-right">Training Median</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                                        {(meta?.feature_columns || []).map((col) => {
                                            const info = FEATURE_META[col] || {
                                                label: col,
                                                unit: "—",
                                                group: "General",
                                            };
                                            const med = meta?.feature_medians?.[col];
                                            return (
                                                <tr key={col}>
                                                    <td className="px-5 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                                                        {col}
                                                    </td>
                                                    <td className="px-4 py-2.5 font-medium text-[#0F294A] dark:text-white">
                                                        {info.label}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                                                        {info.group}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                                                        {info.unit}
                                                    </td>
                                                    <td className="px-5 py-2.5 text-right font-medium">
                                                        {med != null
                                                            ? Number(med).toLocaleString(undefined, {
                                                                maximumFractionDigits: 4,
                                                            })
                                                            : "—"}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* ==================== LIVE SCORING MONITOR ==================== */}
                {activeTab === "monitor" && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Assessment Status Breakdown
                                </h3>
                                <div className="grid grid-cols-2 gap-3 text-sm tabular-nums sm:grid-cols-3">
                                    {["COMPLETE", "INCOMPLETE", "STALE", "UNAVAILABLE", "FAILED"].map(
                                        (st) => (
                                            <div
                                                key={st}
                                                className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 dark:border-slate-800 dark:bg-slate-800/50"
                                            >
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {st}
                                                </p>
                                                <p className="mt-1 text-xl font-bold text-[#0F294A] dark:text-white">
                                                    {statusCounts[st] || 0}
                                                </p>
                                            </div>
                                        )
                                    )}
                                </div>
                            </div>

                            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Risk Tier Distribution
                                </h3>
                                <div className="space-y-3">
                                    {["LOW", "MEDIUM", "HIGH", "UNCLASSIFIED"].map((tier) => {
                                        const count = tierCounts[tier] || 0;
                                        const pct = totalAssessments
                                            ? (count / totalAssessments) * 100
                                            : 0;
                                        const barColor =
                                            tier === "LOW"
                                                ? "bg-emerald-500"
                                                : tier === "MEDIUM"
                                                    ? "bg-amber-500"
                                                    : tier === "HIGH"
                                                        ? "bg-rose-500"
                                                        : "bg-slate-400";
                                        return (
                                            <div key={tier} className="space-y-1">
                                                <div className="flex justify-between text-xs font-medium tabular-nums">
                                                    <span className="text-[#0F294A] dark:text-white">
                                                        {tier}
                                                    </span>
                                                    <span className="text-slate-500 dark:text-slate-400">
                                                        {count} ({pct.toFixed(1)}%)
                                                    </span>
                                                </div>
                                                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                    <div
                                                        className={`h-full rounded-full ${barColor}`}
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Recent Production Assessments
                                </h3>
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                    Avg PD:{" "}
                                    {monitor.avg_default_probability != null
                                        ? `${(monitor.avg_default_probability * 100).toFixed(2)}%`
                                        : "—"}
                                </span>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-[#F4F6F9] text-xs uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                                        <tr>
                                            <th className="px-5 py-3">Application</th>
                                            <th className="px-4 py-3">Status</th>
                                            <th className="px-4 py-3 text-right">Default Prob</th>
                                            <th className="px-4 py-3">Risk Tier</th>
                                            <th className="px-4 py-3">Model</th>
                                            <th className="px-4 py-3 text-right">Suggested Amt</th>
                                            <th className="px-5 py-3">Assessed At</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                                        {(monitor.recent_assessments || []).length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="px-5 py-6 text-center text-slate-500"
                                                >
                                                    No risk assessments recorded yet.
                                                </td>
                                            </tr>
                                        ) : (
                                            monitor.recent_assessments.map((r) => (
                                                <tr key={r.risk_assessment_id}>
                                                    <td className="px-5 py-3 font-medium text-[#0F294A] dark:text-white">
                                                        {r.application_number}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span
                                                            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(
                                                                r.assessment_status
                                                            )}`}
                                                        >
                                                            {r.assessment_status}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-medium">
                                                        {r.default_probability != null
                                                            ? `${(r.default_probability * 100).toFixed(2)}%`
                                                            : "—"}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span
                                                            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${tierBadgeClass(
                                                                r.risk_tier
                                                            )}`}
                                                        >
                                                            {r.risk_tier}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                                                        {r.algorithm_name || "—"}{" "}
                                                        {r.model_version
                                                            ? `(${r.model_version})`
                                                            : ""}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        {r.suggested_amount != null
                                                            ? `KSh ${Number(r.suggested_amount).toLocaleString()}`
                                                            : "—"}
                                                    </td>
                                                    <td className="px-5 py-3 text-xs text-slate-500">
                                                        {formatDateTime(r.assessed_at)}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* ==================== GOVERNANCE & ALERTS ==================== */}
                {activeTab === "governance" && (
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        {/* Stitch-style Section 6: Governance & Data Quality */}
                        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-2">
                                <ShieldCheck className="h-5 w-5 text-[#1D5BB8]" />
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Governance &amp; Data Quality
                                </h3>
                            </div>

                            <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                                <div className="flex items-center justify-between gap-4 py-3">
                                    <span className="text-slate-600 dark:text-slate-300">
                                        Feature Schema Compatibility
                                    </span>
                                    <span className="font-semibold text-[#0F294A] dark:text-white">
                                        {meta?.feature_schema_version || "fs-v1.0"} Compatible
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-4 py-3">
                                    <span className="text-slate-600 dark:text-slate-300">
                                        Target Definition &amp; Cutoff
                                    </span>
                                    <span className="text-right font-semibold text-[#0F294A] dark:text-white">
                                        60+ DPD ·{" "}
                                        {meta?.default_threshold != null
                                            ? `Threshold ${Number(meta.default_threshold).toFixed(2)}`
                                            : "Threshold 0.35"}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-4 py-3">
                                    <span className="text-slate-600 dark:text-slate-300">
                                        Incomplete Assessment Rate
                                    </span>
                                    <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        {incompleteCount} / {totalAssessments} ({incompleteRate}%)
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-4 py-3">
                                    <span className="text-slate-600 dark:text-slate-300">
                                        Imbalance Handling
                                    </span>
                                    <span className="font-mono text-xs font-semibold text-[#0F294A] dark:text-white">
                                        class_weight=&quot;balanced&quot;
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-4 py-3">
                                    <span className="text-slate-600 dark:text-slate-300">
                                        Dataset Type &amp; Validation Age
                                    </span>
                                    <span className="font-semibold text-[#0F294A] dark:text-white">
                                        Stratified 80/20 · {formatAgeDays(meta?.trained_at)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-4 py-3">
                                    <span className="text-slate-600 dark:text-slate-300">
                                        Drift, Fairness &amp; Subgroup Checks
                                    </span>
                                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                        Not measured
                                    </span>
                                </div>
                            </div>
                        </section>

                        {/* Stitch-style Section 7: Monitoring Alert States & Read-Only Governance */}
                        <div className="space-y-5 lg:col-span-5">
                            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Monitoring Alert States
                                    </h3>
                                    <select
                                        value={alertPreview}
                                        onChange={(e) => setAlertPreview(e.target.value)}
                                        aria-label="Preview monitoring alert state"
                                        className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    >
                                        <option value="LIVE">Live Status</option>
                                        <option value="HEALTHY">Preview: Healthy</option>
                                        <option value="UNAVAILABLE">Preview: Unavailable</option>
                                        <option value="STALE">Preview: Stale Output</option>
                                    </select>
                                </div>

                                {activeAlertState === "HEALTHY" && (
                                    <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
                                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                        <div>
                                            <p className="font-semibold">
                                                Prediction Service Healthy
                                            </p>
                                            <p className="mt-0.5">
                                                FastAPI scoring service is responding at{" "}
                                                {service.url || "http://127.0.0.1:8001"} with{" "}
                                                {winnerAlgo} ({meta?.model_version || "Utimo-PD-v1.0.0"}).
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {activeAlertState === "UNAVAILABLE" && (
                                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                        <div>
                                            <p className="font-semibold">
                                                Prediction Service Unavailable
                                            </p>
                                            <p className="mt-0.5">
                                                Last successful assessment:{" "}
                                                {formatDateTime(monitor.last_assessed_at)}. Do not
                                                treat stale output as current.
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {activeAlertState === "STALE" && (
                                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                        <div>
                                            <p className="font-semibold">
                                                Stale Assessments Flagged
                                            </p>
                                            <p className="mt-0.5">
                                                {statusCounts.STALE || 0} assessment(s) are marked
                                                STALE and should be refreshed before Credit
                                                Committee review.
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </section>

                            <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Lock className="h-4 w-4 text-slate-500" />
                                        <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                            Model Activation &amp; Threshold Governance
                                        </h3>
                                    </div>
                                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                        Read-Only
                                    </span>
                                </div>
                                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                    This console is read-only for production promotion. Model
                                    activation and decision threshold changes require updating the
                                    model artifact, bumping <code className="text-[11px]">MODEL_VERSION</code>,
                                    recording an audit reason, and syncing metadata to MySQL.
                                </p>
                            </section>
                        </div>
                    </div>
                )}
            </div>
        </MlLayout>
    );
}
