import { useCallback, useEffect, useMemo, useState } from "react";
import {
    CheckCircle2,
    Eye,
    Loader2,
    Percent,
    Plus,
    Send,
    Wallet,
    X,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const STATUS_STYLE = {
    DRAFT: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    REVIEW: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    APPROVED: "bg-blue-100 text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300",
    POSTED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    CANCELLED: "bg-rose-100 text-[#BF0715] dark:bg-rose-900/40 dark:text-rose-300",
};

const fmtKsh = (n) =>
    `KSh ${Number(n || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export default function FinanceDividendsPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [base, setBase] = useState({ total_shares_value: 0, total_savings_value: 0 });
    const [runs, setRuns] = useState([]);
    const [error, setError] = useState("");

    const [createOpen, setCreateOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [busyRunId, setBusyRunId] = useState(null);

    const [form, setForm] = useState({
        run_name: "",
        financial_year: new Date().getFullYear(),
        account_type: "SHARE_CAPITAL",
        rate_percent: "10",
        submit_immediately: false,
    });

    const [previewRun, setPreviewRun] = useState(null);
    const [allocations, setAllocations] = useState([]);
    const [allocLoading, setAllocLoading] = useState(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/finance/dividends");
            setBase(data?.base || { total_shares_value: 0, total_savings_value: 0 });
            setRuns(Array.isArray(data?.runs) ? data.runs : []);
        } catch (err) {
            setError(err?.message || "Failed to load dividend runs.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const estPool = useMemo(() => {
        const rate = Number(form.rate_percent || 0);
        if (!Number.isFinite(rate) || rate <= 0) return 0;
        const poolBase =
            form.account_type === "SHARE_CAPITAL"
                ? base.total_shares_value
                : base.total_savings_value;
        return (poolBase * rate) / 100;
    }, [form.account_type, form.rate_percent, base]);

    const counts = useMemo(() => {
        return {
            approved: runs.filter((r) => r.status === "APPROVED").length,
            review: runs.filter((r) => r.status === "REVIEW").length,
            postedTotal: runs
                .filter((r) => r.status === "POSTED")
                .reduce((sum, r) => sum + Number(r.total_allocated || 0), 0),
        };
    }, [runs]);

    const notifySidebar = () => {
        window.dispatchEvent(new Event("utimo:finance-counts-updated"));
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!form.run_name.trim()) {
            toast.error("Validation Error", "Enter a run name.");
            return;
        }
        setSaving(true);
        try {
            const res = await apiRequest("/api/finance/dividends", {
                method: "POST",
                body: JSON.stringify({
                    run_name: form.run_name.trim(),
                    financial_year: Number(form.financial_year),
                    account_type: form.account_type,
                    rate_percent: Number(form.rate_percent),
                    submit_immediately: Boolean(form.submit_immediately),
                }),
            });
            toast.success(
                form.submit_immediately ? "Submitted for Approval" : "Draft Created",
                `${res.member_count} member allocations prepared (${fmtKsh(res.total_allocated)}).`
            );
            setCreateOpen(false);
            setForm({
                run_name: "",
                financial_year: new Date().getFullYear(),
                account_type: "SHARE_CAPITAL",
                rate_percent: "10",
                submit_immediately: false,
            });
            await loadData();
            notifySidebar();
        } catch (err) {
            toast.error("Create Failed", err?.message || "Could not create dividend run.");
        } finally {
            setSaving(false);
        }
    };

    const handleSubmitReview = async (run) => {
        setBusyRunId(run.dividend_run_id);
        try {
            await apiRequest(`/api/finance/dividends/${run.dividend_run_id}/submit`, {
                method: "POST",
            });
            toast.success(
                "Sent to Admin",
                `${run.run_name} is now awaiting administrator approval.`
            );
            await loadData();
            notifySidebar();
        } catch (err) {
            toast.error("Submit Failed", err?.message || "Could not submit dividend run.");
        } finally {
            setBusyRunId(null);
        }
    };

    const handlePostRun = async (run) => {
        setBusyRunId(run.dividend_run_id);
        try {
            const res = await apiRequest(`/api/finance/dividends/${run.dividend_run_id}/post`, {
                method: "POST",
            });
            toast.success(
                "Dividends Posted",
                `Credited ${res.posted_count} accounts totalling ${fmtKsh(res.total_posted)}.`
            );
            await loadData();
            notifySidebar();
        } catch (err) {
            toast.error("Posting Failed", err?.message || "Could not post dividend payouts.");
        } finally {
            setBusyRunId(null);
        }
    };

    const openAllocations = async (run) => {
        setPreviewRun(run);
        setAllocations([]);
        setAllocLoading(true);
        try {
            const data = await apiRequest(`/api/finance/dividends/${run.dividend_run_id}/allocations`);
            setAllocations(Array.isArray(data?.items) ? data.items : []);
        } catch (err) {
            toast.error("Load Failed", err?.message || "Could not load member allocations.");
        } finally {
            setAllocLoading(false);
        }
    };

    return (
        <FinanceLayout title="Dividends & Interest">
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-xl font-bold text-[#0F294A] dark:text-white">
                            Dividends &amp; Interest Runs
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Prepare annual distributions, submit for administrator approval, and post payouts to member accounts.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setCreateOpen(true)}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#174a96] cursor-pointer"
                    >
                        <Plus className="h-4 w-4" />
                        New Dividend Run
                    </button>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                            <span>Eligible Share Capital</span>
                            <Wallet className="h-4 w-4 text-[#1D5BB8]" />
                        </div>
                        <p className="mt-2 text-lg font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {fmtKsh(base.total_shares_value)}
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                            <span>Eligible Normal Savings</span>
                            <Percent className="h-4 w-4 text-[#1D5BB8]" />
                        </div>
                        <p className="mt-2 text-lg font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {fmtKsh(base.total_savings_value)}
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                            <span>Ready to Post (Approved)</span>
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        </div>
                        <p className="mt-2 text-lg font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {counts.approved}
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                            <span>Total Posted All-Time</span>
                            <Send className="h-4 w-4 text-[#1D5BB8]" />
                        </div>
                        <p className="mt-2 text-lg font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {fmtKsh(counts.postedTotal)}
                        </p>
                    </div>
                </div>

                {/* Runs Table */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading dividend runs...
                        </div>
                    ) : error ? (
                        <div className="p-6 text-sm text-[#BF0715]">{error}</div>
                    ) : runs.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-500">
                            No dividend runs created yet. Click <strong>New Dividend Run</strong> to prepare one.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
                                <thead className="bg-[#F4F6F9] text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60">
                                    <tr>
                                        <th className="px-4 py-3">Run Name</th>
                                        <th className="px-4 py-3">FY</th>
                                        <th className="px-4 py-3">Pool</th>
                                        <th className="px-4 py-3 text-right">Rate</th>
                                        <th className="px-4 py-3 text-right">Members</th>
                                        <th className="px-4 py-3 text-right">Total Allocated</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {runs.map((run) => {
                                        const isBusy = busyRunId === run.dividend_run_id;
                                        return (
                                            <tr key={run.dividend_run_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                <td className="px-4 py-3 font-medium text-[#0F294A] dark:text-white">
                                                    <div>{run.run_name}</div>
                                                    {run.approved_by && (
                                                        <div className="text-xs text-slate-500">
                                                            Approved by {run.approved_by}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                                                    {run.financial_year}
                                                </td>
                                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                                    {run.account_type_label}
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                                    {Number(run.rate_percent).toFixed(2)}%
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                                    {run.member_count}
                                                </td>
                                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {fmtKsh(run.total_allocated)}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                                            STATUS_STYLE[run.status] || STATUS_STYLE.DRAFT
                                                        }`}
                                                    >
                                                        {run.status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => openAllocations(run)}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                                        >
                                                            <Eye className="h-3.5 w-3.5" />
                                                            Schedule
                                                        </button>

                                                        {run.status === "DRAFT" && (
                                                            <button
                                                                type="button"
                                                                disabled={isBusy}
                                                                onClick={() => handleSubmitReview(run)}
                                                                className="inline-flex items-center gap-1 rounded-lg bg-[#1D5BB8] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#174a96] disabled:opacity-50 cursor-pointer"
                                                            >
                                                                <Send className="h-3.5 w-3.5" />
                                                                {isBusy ? "Sending..." : "Submit"}
                                                            </button>
                                                        )}

                                                        {run.status === "APPROVED" && (
                                                            <button
                                                                type="button"
                                                                disabled={isBusy}
                                                                onClick={() => handlePostRun(run)}
                                                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                {isBusy ? "Posting..." : "Post Payout"}
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Create Dividend Run Modal */}
            {createOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                            <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                Create Dividend / Interest Run
                            </h2>
                            <button
                                type="button"
                                onClick={() => setCreateOpen(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleCreate} className="mt-4 space-y-4">
                            <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    Run Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. FY 2026 Share Capital Dividend"
                                    value={form.run_name}
                                    onChange={(e) => setForm((p) => ({ ...p, run_name: e.target.value }))}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                        Financial Year
                                    </label>
                                    <input
                                        type="number"
                                        required
                                        min={2020}
                                        max={2100}
                                        value={form.financial_year}
                                        onChange={(e) => setForm((p) => ({ ...p, financial_year: e.target.value }))}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                        Rate (%)
                                    </label>
                                    <input
                                        type="number"
                                        required
                                        step="0.01"
                                        min="0.01"
                                        max="100"
                                        value={form.rate_percent}
                                        onChange={(e) => setForm((p) => ({ ...p, rate_percent: e.target.value }))}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    Account Pool
                                </label>
                                <select
                                    value={form.account_type}
                                    onChange={(e) => setForm((p) => ({ ...p, account_type: e.target.value }))}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                >
                                    <option value="SHARE_CAPITAL">Share Capital (Dividend)</option>
                                    <option value="NORMAL_SAVINGS">Normal Savings (Interest)</option>
                                </select>
                            </div>

                            <div className="rounded-lg bg-[#E6F0FA] px-3.5 py-2.5 text-xs text-[#0F294A] dark:bg-slate-800 dark:text-slate-200">
                                Estimated payout pool: <strong className="tabular-nums">{fmtKsh(estPool)}</strong>
                            </div>

                            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.submit_immediately}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, submit_immediately: e.target.checked }))
                                    }
                                    className="h-4 w-4 rounded border-slate-300 text-[#1D5BB8]"
                                />
                                Submit straight to Administrator for approval
                            </label>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setCreateOpen(false)}
                                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#174a96] disabled:opacity-50 cursor-pointer"
                                >
                                    {saving ? "Preparing..." : "Create Run"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Allocations Preview Modal */}
            {previewRun && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
                    <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl dark:bg-slate-900">
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                            <div>
                                <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    {previewRun.run_name}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    FY {previewRun.financial_year} · {Number(previewRun.rate_percent).toFixed(2)}% ·{" "}
                                    {previewRun.member_count} members · {fmtKsh(previewRun.total_allocated)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewRun(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-6 py-4">
                            {allocLoading ? (
                                <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Loading schedule...
                                </div>
                            ) : allocations.length === 0 ? (
                                <p className="py-8 text-center text-sm text-slate-500">
                                    No member allocations recorded.
                                </p>
                            ) : (
                                <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
                                    <thead>
                                        <tr className="text-left font-semibold uppercase text-slate-500">
                                            <th className="py-2">Member</th>
                                            <th className="py-2">Account</th>
                                            <th className="py-2 text-right">Eligible Balance</th>
                                            <th className="py-2 text-right">Allocation</th>
                                            <th className="py-2 text-right">Txn Ref</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {allocations.map((a) => (
                                            <tr key={a.allocation_id}>
                                                <td className="py-2 font-medium text-[#0F294A] dark:text-white">
                                                    {a.member_name} ({a.member_number})
                                                </td>
                                                <td className="py-2 text-slate-500">{a.account_number}</td>
                                                <td className="py-2 text-right tabular-nums">
                                                    {fmtKsh(a.eligible_balance)}
                                                </td>
                                                <td className="py-2 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {fmtKsh(a.allocated_amount)}
                                                </td>
                                                <td className="py-2 text-right text-slate-500">
                                                    {a.transaction_number || "Pending"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </FinanceLayout>
    );
}