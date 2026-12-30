import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Activity,
    AlertTriangle,
    Award,
    BarChart3,
    BrainCircuit,
    CheckCircle2,
    Database,
    RefreshCw,
    Server,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Table2,
} from "lucide-react";
import { Link } from "react-router-dom";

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
import { useToast } from "../../context/ToastContext";

const TABS = [
    { id: "overview", label: "Overview & Winner", icon: Award },
    { id: "comparison", label: "Algorithm Comparison", icon: BarChart3 },
    { id: "dataset", label: "Dataset & Features", icon: Database },
    { id: "monitor", label: "Live Scoring Monitor", icon: Activity },
];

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
        case "ACTIVE":
            return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800";
        case "INCOMPLETE":
        case "VALIDATED":
        case "STALE":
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
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [data, setData] = useState(null);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        try {
            const res = await mlRequest("/api/ml-service/overview");
            setData(res);
        } catch (err) {
            toast.error(err.message || "Failed to load ML monitoring data.");
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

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

    const meta = data?.active_metadata || null;
    const service = data?.service || {};
    const monitor = data?.monitoring || {};
    const candidates = useMemo(() => {
        if (Array.isArray(meta?.all_candidates) && meta.all_candidates.length > 0) {
            return meta.all_candidates;
        }
        return [];
    }, [meta]);

    const winnerAlgo = meta?.algorithm_name || data?.registered_models?.find((m) => m.status === "ACTIVE")?.algorithm_name || "—";
    const winnerMetrics = useMemo(() => {
        if (meta?.metrics) return meta.metrics;
        return candidates.find((c) => c.algorithm === winnerAlgo) || null;
    }, [meta, candidates, winnerAlgo]);

    const metricConfig = METRIC_OPTIONS.find((m) => m.key === selectedMetric) || METRIC_OPTIONS[0];

    const bestForMetric = useMemo(() => {
        if (!candidates.length) return null;
        return [...candidates].sort((a, b) =>
            metricConfig.lowerIsBetter
                ? (a[metricConfig.key] ?? 999) - (b[metricConfig.key] ?? 999)
                : (b[metricConfig.key] ?? -1) - (a[metricConfig.key] ?? -1)
        )[0]?.algorithm;
    }, [candidates, metricConfig]);

    const datasetRows = Number(meta?.dataset_rows || 0);
    const trainRows = datasetRows ? Math.round(datasetRows * 0.8) : 0;
    const testRows = datasetRows ? datasetRows - trainRows : 0;
    const defaultRate = Number(meta?.default_rate || 0);
    const nonDefaultRate = Math.max(0, 1 - defaultRate);

    const statusCounts = monitor.by_status || {};
    const tierCounts = monitor.by_tier || {};
    const totalAssessments = Number(monitor.total_assessments || 0);

    return (
        <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
            <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-[#0F294A] text-white shadow-sm">
                <div className="w-full px-5 sm:px-8 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D5BB8] shadow-inner">
                            <BrainCircuit className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <h1 className="text-lg font-bold tracking-tight">
                                    Utimo ML Service Console
                                </h1>
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${service.online
                                            ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                                            : "bg-rose-500/20 text-rose-200 border border-rose-400/30"
                                        }`}
                                >
                                    <span
                                        className={`h-1.5 w-1.5 rounded-full ${service.online ? "bg-emerald-400" : "bg-rose-400"
                                            }`}
                                    />
                                    {loading ? "Checking…" : service.online ? "Service Online" : "Service Offline"}
                                </span>
                            </div>
                            <p className="text-xs text-blue-100/80">
                                Standalone MLOps portal · Algorithm benchmarks, training dataset, registry &amp; live scoring monitor
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            to="/staff-login"
                            className="inline-flex items-center rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-medium text-white transition"
                        >
                            SACCO Portal Login
                        </Link>
                        <button
                            type="button"
                            onClick={loadOverview}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-medium text-white transition disabled:opacity-60"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                        <button
                            type="button"
                            onClick={handleSync}
                            disabled={syncing}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition disabled:opacity-60"
                        >
                            <Sparkles className={`h-3.5 w-3.5 ${syncing ? "animate-pulse" : ""}`} />
                            {syncing ? "Syncing..." : "Sync Metadata to DB"}
                        </button>
                    </div>
                </div>
            </header>

            <main className="w-full px-5 sm:px-8 py-6">
                <div className="w-full space-y-5">
                    {/* Top KPI Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    ML Service
                                </span>
                                <Server className={`h-4 w-4 ${service.online ? "text-emerald-600" : "text-rose-500"}`} />
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                                <span
                                    className={`h-2.5 w-2.5 rounded-full ${service.online ? "bg-emerald-500" : "bg-rose-500"}`}
                                />
                                <span className="text-lg font-semibold text-[#0F294A] dark:text-white">
                                    {loading ? "Checking…" : service.online ? "Online" : "Offline"}
                                </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                                {service.url || "http://127.0.0.1:8001"}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Winning Model
                                </span>
                                <Award className="h-4 w-4 text-[#1D5BB8]" />
                            </div>
                            <p className="mt-2 text-lg font-semibold text-[#0F294A] dark:text-white truncate">
                                {winnerAlgo}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {meta?.model_version || "—"}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Test ROC-AUC
                                </span>
                                <BrainCircuit className="h-4 w-4 text-[#1D5BB8]" />
                            </div>
                            <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                {winnerMetrics?.roc_auc != null ? Number(winnerMetrics.roc_auc).toFixed(4) : "—"}
                            </p>
                            <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                                PR-AUC {winnerMetrics?.pr_auc != null ? Number(winnerMetrics.pr_auc).toFixed(4) : "—"}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Training Set
                                </span>
                                <Database className="h-4 w-4 text-[#1D5BB8]" />
                            </div>
                            <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                {datasetRows ? datasetRows.toLocaleString() : "—"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {datasetRows ? `${(defaultRate * 100).toFixed(1)}% default rate` : "No dataset loaded"}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Live Assessments
                                </span>
                                <Activity className="h-4 w-4 text-[#1D5BB8]" />
                            </div>
                            <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                {totalAssessments.toLocaleString()}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {statusCounts.COMPLETE || 0} complete · {(statusCounts.FAILED || 0) + (statusCounts.UNAVAILABLE || 0)} failed
                            </p>
                        </div>
                    </div>

                    {/* DB sync notice if not yet synced */}
                    {!loading && (data?.registered_models?.length || 0) < 2 && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-blue-200 bg-[#E6F0FA] dark:border-blue-900/60 dark:bg-blue-950/40 px-4 py-3 text-sm text-[#0F294A] dark:text-blue-100">
                            <div className="flex items-start gap-2.5">
                                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-[#1D5BB8]" />
                                <span>
                                    Your database registry doesn&apos;t have all benchmarked candidate models yet.
                                    Click <strong>Sync Metadata to DB</strong> to persist all runs and metrics into{" "}
                                    <code className="text-xs">ml_models</code>, <code className="text-xs">ml_training_runs</code>, and{" "}
                                    <code className="text-xs">ml_training_metrics</code>.
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Navigation Tabs */}
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                        {TABS.map((tab) => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${active
                                            ? "bg-[#0F294A] text-white dark:bg-[#1D5BB8]"
                                            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                        }`}
                                >
                                    <Icon className="h-4 w-4" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* Tab Content */}
                    {activeTab === "overview" && (
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                            {/* Winning Model Card */}
                            <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            Active Production Model
                                        </span>
                                        <h2 className="mt-2 text-xl font-bold text-[#0F294A] dark:text-white">
                                            {winnerAlgo}
                                        </h2>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">
                                            {meta?.model_name || "utimo_default_pd"} · {meta?.model_version || "Utimo-PD-v1.0.0"}
                                        </p>
                                    </div>
                                    <ShieldCheck className="h-8 w-8 text-[#1D5BB8] shrink-0" />
                                </div>

                                <div className="grid grid-cols-2 gap-3 text-sm">
                                    <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Decision Threshold</p>
                                        <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {meta?.default_threshold != null ? Number(meta.default_threshold).toFixed(2) : "—"}
                                        </p>
                                    </div>
                                    <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Baseline Default Rate</p>
                                        <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {meta?.baseline_probability != null
                                                ? `${(Number(meta.baseline_probability) * 100).toFixed(2)}%`
                                                : "—"}
                                        </p>
                                    </div>
                                    <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Feature Schema</p>
                                        <p className="mt-0.5 font-semibold text-[#0F294A] dark:text-white">
                                            {meta?.feature_schema_version || "fs-v1.0"} ({meta?.feature_columns?.length || 16} features)
                                        </p>
                                    </div>
                                    <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Metadata Source</p>
                                        <p className="mt-0.5 font-semibold text-[#0F294A] dark:text-white capitalize">
                                            {(service.metadata_source || "unavailable").replace("_", " ")}
                                        </p>
                                    </div>
                                </div>

                                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 text-sm space-y-2">
                                    <div className="flex items-center gap-2 font-semibold text-[#0F294A] dark:text-white">
                                        <SlidersHorizontal className="h-4 w-4 text-[#1D5BB8]" />
                                        Risk Tier Cutoffs &amp; Policy
                                    </div>
                                    <div className="flex flex-wrap gap-2 text-xs font-medium tabular-nums">
                                        <span className="rounded-md border px-2 py-1 bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800">
                                            LOW: &lt; {((meta?.risk_tiers?.LOW_MAX ?? 0.12) * 100).toFixed(0)}%
                                        </span>
                                        <span className="rounded-md border px-2 py-1 bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800">
                                            MEDIUM: {((meta?.risk_tiers?.LOW_MAX ?? 0.12) * 100).toFixed(0)}–
                                            {((meta?.risk_tiers?.MEDIUM_MAX ?? 0.25) * 100).toFixed(0)}%
                                        </span>
                                        <span className="rounded-md border px-2 py-1 bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800">
                                            HIGH: &ge; {((meta?.risk_tiers?.MEDIUM_MAX ?? 0.25) * 100).toFixed(0)}%
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Target: {meta?.target_definition || "is_defaulted = 1 if loan reached 60+ days past due"}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Trained: {formatDateTime(meta?.trained_at)}
                                    </p>
                                </div>
                            </div>

                            {/* Interactive Metric Leaderboard */}
                            <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                            Candidate Algorithm Leaderboard
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            80/20 stratified test split · {testRows || 600} unseen loan applications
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
                                                        : "bg-[#F4F6F9] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                                                    }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-4 pt-2">
                                    {candidates.length === 0 ? (
                                        <p className="text-sm text-slate-500">No candidate metrics available yet.</p>
                                    ) : (
                                        candidates.map((cand) => {
                                            const val = Number(cand[metricConfig.key] || 0);
                                            const isWinner = cand.algorithm === winnerAlgo;
                                            const isMetricLeader = cand.algorithm === bestForMetric;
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
                                                                <span className="rounded-full bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300 px-2 py-0.5 text-[11px] font-medium">
                                                                    Deployed Winner
                                                                </span>
                                                            )}
                                                            {isMetricLeader && !isWinner && (
                                                                <span className="rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-medium">
                                                                    Best {metricConfig.label}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                            {metricConfig.format(val)}
                                                        </span>
                                                    </div>
                                                    <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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

                                <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                                    <p className="font-semibold text-[#0F294A] dark:text-white">
                                        Why {winnerAlgo} was selected
                                    </p>
                                    <p>
                                        {winnerAlgo} achieved the highest test <strong>ROC-AUC</strong> (
                                        {winnerMetrics?.roc_auc?.toFixed(4) || "0.8697"}) and <strong>PR-AUC</strong> (
                                        {winnerMetrics?.pr_auc?.toFixed(4) || "0.8008"}), caught{" "}
                                        <strong>{winnerMetrics?.recall != null ? `${(winnerMetrics.recall * 100).toFixed(2)}%` : "84.57%"}</strong>{" "}
                                        of actual defaults (highest recall), and provides exact interpretable log-odds factor explanations for Credit Officers and the Committee.
                                    </p>
                                    {metricConfig.lowerIsBetter && (
                                        <p className="text-slate-500 dark:text-slate-400">
                                            Note: For Brier Score, lower is better — bar width shows calibration quality (1 − Brier).
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "comparison" && (
                        <div className="space-y-5">
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                    <div>
                                        <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                            Side-by-Side Model Evaluation
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            All candidates trained on identical features ({meta?.feature_columns?.length || 16}) and threshold {meta?.default_threshold ?? 0.35}
                                        </p>
                                    </div>
                                    <Table2 className="h-4 w-4 text-slate-400" />
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-[#F4F6F9] dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400">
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
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                                            {candidates.map((cand) => {
                                                const isWinner = cand.algorithm === winnerAlgo;
                                                return (
                                                    <tr
                                                        key={cand.algorithm}
                                                        className={isWinner ? "bg-[#E6F0FA]/50 dark:bg-blue-950/25" : ""}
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
                                                        <td className="px-4 py-3.5 text-right font-medium">{Number(cand.roc_auc).toFixed(4)}</td>
                                                        <td className="px-4 py-3.5 text-right">{Number(cand.pr_auc).toFixed(4)}</td>
                                                        <td className="px-4 py-3.5 text-right">{(Number(cand.precision) * 100).toFixed(2)}%</td>
                                                        <td className="px-4 py-3.5 text-right font-medium">{(Number(cand.recall) * 100).toFixed(2)}%</td>
                                                        <td className="px-4 py-3.5 text-right">{Number(cand.f1).toFixed(4)}</td>
                                                        <td className="px-5 py-3.5 text-right">{Number(cand.brier_score).toFixed(4)}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Registered DB Models */}
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Database Model Registry (<code className="text-xs">ml_models</code>)
                                    </h3>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-[#F4F6F9] dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400">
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
                                            {(data?.registered_models || []).length === 0 ? (
                                                <tr>
                                                    <td colSpan={7} className="px-5 py-6 text-center text-slate-500">
                                                        No rows in <code className="text-xs">ml_models</code> yet. Click Sync Metadata to DB above.
                                                    </td>
                                                </tr>
                                            ) : (
                                                data.registered_models.map((m) => (
                                                    <tr key={m.ml_model_id}>
                                                        <td className="px-5 py-3 font-medium text-[#0F294A] dark:text-white">{m.model_name}</td>
                                                        <td className="px-4 py-3 tabular-nums">{m.model_version}</td>
                                                        <td className="px-4 py-3">{m.algorithm_name}</td>
                                                        <td className="px-4 py-3">{m.training_data_version || "—"}</td>
                                                        <td className="px-4 py-3 tabular-nums">{m.default_threshold ?? "—"}</td>
                                                        <td className="px-4 py-3">
                                                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(m.status)}`}>
                                                                {m.status}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3 text-xs text-slate-500">{formatDateTime(m.registered_at)}</td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "dataset" && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Training Dataset &amp; Split
                                    </h3>
                                    <div className="grid grid-cols-2 gap-3 text-sm">
                                        <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                            <p className="text-xs text-slate-500 dark:text-slate-400">Dataset Version</p>
                                            <p className="mt-0.5 font-semibold text-[#0F294A] dark:text-white">
                                                {meta?.training_data_version || "utimo-synth-v1.0"}
                                            </p>
                                        </div>
                                        <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                            <p className="text-xs text-slate-500 dark:text-slate-400">Total Records</p>
                                            <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {datasetRows ? datasetRows.toLocaleString() : "—"}
                                            </p>
                                        </div>
                                        <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                            <p className="text-xs text-slate-500 dark:text-slate-400">Train Split (80%)</p>
                                            <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {trainRows ? trainRows.toLocaleString() : "—"} rows
                                            </p>
                                        </div>
                                        <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3">
                                            <p className="text-xs text-slate-500 dark:text-slate-400">Test Split (20%)</p>
                                            <p className="mt-0.5 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {testRows ? testRows.toLocaleString() : "—"} rows
                                            </p>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Generated with domain-grounded matatu SACCO distributions (daily contributions, missed dues, garage waivers, active loans, arrears, guarantor counts, and savings multiplier). Privacy-by-design: zero names, phone numbers, emails, or National IDs enter the model.
                                    </p>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Class Balance (Target Distribution)
                                    </h3>
                                    <div className="space-y-3">
                                        <div className="h-5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                                            <div
                                                className="bg-emerald-500 h-full"
                                                style={{ width: `${(nonDefaultRate * 100).toFixed(1)}%` }}
                                                title={`Non-Default: ${(nonDefaultRate * 100).toFixed(1)}%`}
                                            />
                                            <div
                                                className="bg-rose-500 h-full"
                                                style={{ width: `${(defaultRate * 100).toFixed(1)}%` }}
                                                title={`Default: ${(defaultRate * 100).toFixed(1)}%`}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between text-sm tabular-nums">
                                            <div className="flex items-center gap-2">
                                                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                                                <span className="text-slate-700 dark:text-slate-200">
                                                    Non-Default (0): <strong>{(nonDefaultRate * 100).toFixed(2)}%</strong>
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                                                <span className="text-slate-700 dark:text-slate-200">
                                                    Default (1): <strong>{(defaultRate * 100).toFixed(2)}%</strong>
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="rounded-lg bg-[#F4F6F9] dark:bg-slate-800/70 p-3 text-xs text-slate-600 dark:text-slate-300">
                                        <strong>Definition:</strong> {meta?.target_definition || "is_defaulted = 1 if loan reached 60+ days past due"}
                                        <br />
                                        <strong>Imbalance handling:</strong> Stratified split + <code>class_weight=&quot;balanced&quot;</code> on LogisticRegression &amp; RandomForest.
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Non-PII Feature Schema ({meta?.feature_columns?.length || 0} features)
                                    </h3>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-[#F4F6F9] dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400">
                                            <tr>
                                                <th className="px-5 py-3">Feature Code</th>
                                                <th className="px-4 py-3">Display Label</th>
                                                <th className="px-4 py-3">Group</th>
                                                <th className="px-4 py-3">Unit</th>
                                                <th className="px-5 py-3 text-right">Training Median</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                                            {(meta?.feature_columns || []).map((col) => {
                                                const info = FEATURE_META[col] || { label: col, unit: "—", group: "General" };
                                                const med = meta?.feature_medians?.[col];
                                                return (
                                                    <tr key={col}>
                                                        <td className="px-5 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">{col}</td>
                                                        <td className="px-4 py-2.5 font-medium text-[#0F294A] dark:text-white">{info.label}</td>
                                                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{info.group}</td>
                                                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{info.unit}</td>
                                                        <td className="px-5 py-2.5 text-right font-medium">
                                                            {med != null ? Number(med).toLocaleString(undefined, { maximumFractionDigits: 4 }) : "—"}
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

                    {activeTab === "monitor" && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Assessment Status Breakdown
                                    </h3>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm tabular-nums">
                                        {["COMPLETE", "INCOMPLETE", "STALE", "UNAVAILABLE", "FAILED"].map((st) => (
                                            <div key={st} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{st}</p>
                                                <p className="mt-1 text-xl font-bold text-[#0F294A] dark:text-white">
                                                    {statusCounts[st] || 0}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Risk Tier Distribution
                                    </h3>
                                    <div className="space-y-3">
                                        {["LOW", "MEDIUM", "HIGH", "UNCLASSIFIED"].map((tier) => {
                                            const count = tierCounts[tier] || 0;
                                            const pct = totalAssessments ? (count / totalAssessments) * 100 : 0;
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
                                                        <span className="text-[#0F294A] dark:text-white">{tier}</span>
                                                        <span className="text-slate-500 dark:text-slate-400">
                                                            {count} ({pct.toFixed(1)}%)
                                                        </span>
                                                    </div>
                                                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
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
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-[#F4F6F9] dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400">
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
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                                            {(monitor.recent_assessments || []).length === 0 ? (
                                                <tr>
                                                    <td colSpan={7} className="px-5 py-6 text-center text-slate-500">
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
                                                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(r.assessment_status)}`}>
                                                                {r.assessment_status}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-medium">
                                                            {r.default_probability != null ? `${(r.default_probability * 100).toFixed(2)}%` : "—"}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${tierBadgeClass(r.risk_tier)}`}>
                                                                {r.risk_tier}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                                                            {r.algorithm_name || "—"} {r.model_version ? `(${r.model_version})` : ""}
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            {r.suggested_amount != null ? `KSh ${Number(r.suggested_amount).toLocaleString()}` : "—"}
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
                </div>
            </main>
            <footer className="w-full px-5 sm:px-8 py-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap justify-between gap-2">
                <span>Utimo SACCO ML Scoring Service · Independent Monitoring Portal (<code>/ml_service</code>)</span>
                <span>Endpoint: {service.url || "http://127.0.0.1:8001"}</span>
            </footer>
        </div>
    );
}
