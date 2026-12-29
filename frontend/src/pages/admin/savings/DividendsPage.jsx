import { useCallback, useEffect, useState } from "react";
import {
    AlertCircle,
    Calculator,
    CheckCircle2,
    Clock,
    Download,
    Percent,
    RefreshCw,
    X,
    XCircle,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const RUN_STATUS_CLASS = {
    DRAFT: "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
    REVIEW: "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    APPROVED: "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/70 dark:text-blue-300",
    POSTED: "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    CANCELLED: "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) => `KSh ${Math.round(Number(v || 0)).toLocaleString("en-KE")}`;

const escapeCsvCell = (value) => {
    const str = String(value ?? "");
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

export default function DividendsPage() {
    const [dividendRate, setDividendRate] = useState(12.5);
    const [rebateRate, setRebateRate] = useState(9.0);
    const [base, setBase] = useState({ total_shares_value: 0, total_deposits_value: 0 });
    const [runs, setRuns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [toast, setToast] = useState("");
    const [busyRunId, setBusyRunId] = useState(null);

    const loadDividends = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiRequest("/api/admin/savings/dividends");
            if (res?.base) setBase(res.base);
            setRuns(res?.runs || []);
        } catch (err) {
            setError(err?.message || "Failed to load dividend data.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDividends();
    }, [loadDividends]);

    const shareDividendTotal =
        (Number(base.total_shares_value || 0) * Number(dividendRate || 0)) / 100;
    const interestRebateTotal =
        (Number(base.total_deposits_value || 0) * Number(rebateRate || 0)) / 100;
    const projectedTotal = shareDividendTotal + interestRebateTotal;

    const handleDecision = async (run, decision) => {
        setBusyRunId(run.dividend_run_id);
        setError("");
        setToast("");
        try {
            await apiRequest(`/api/admin/savings/dividends/${run.dividend_run_id}/decision`, {
                method: "POST",
                body: JSON.stringify({ decision }),
            });
            setToast(
                decision === "APPROVED"
                    ? `Approved ${run.run_name}. Finance has been notified to post disbursements.`
                    : `Cancelled ${run.run_name}. Finance has been notified.`
            );
            await loadDividends();
        } catch (err) {
            setError(err?.message || "Could not update dividend run.");
        } finally {
            setBusyRunId(null);
        }
    };

    const handleExportSchedule = () => {
        const headers = [
            "Run Name",
            "Financial Year",
            "Account Type",
            "Rate (%)",
            "Eligible Accounts",
            "Total Allocated (KSh)",
            "Status",
        ];
        const lines = [
            ["Utimo SACCO — Dividend Runs & Projections"],
            [`Exported: ${new Date().toLocaleString("en-KE")}`],
            [`Modelled Share Dividend Rate: ${dividendRate}%`, `Projected: ${Math.round(shareDividendTotal)}`],
            [`Modelled Deposit Rebate Rate: ${rebateRate}%`, `Projected: ${Math.round(interestRebateTotal)}`],
            [],
            headers,
            ...runs.map((r) => [
                r.run_name,
                `FY ${r.financial_year}`,
                r.account_type_label,
                r.rate_percent,
                r.member_count,
                r.total_allocated,
                r.status,
            ]),
        ];
        const csv = "\uFEFF" + lines.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `utimo-dividend-schedule-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    const pendingRuns = runs.filter((r) => r.status === "REVIEW" || r.status === "DRAFT");
    const historyRuns = runs.filter((r) => r.status !== "REVIEW" && r.status !== "DRAFT");

    return (
        <StaffLayout
            title="Dividends & Rebates"
            icon={Percent}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Dividends" },
            ]}
            subtitle="Model proposed AGM rates and approve dividend runs prepared by Finance"
            headerActions={
                <>
                    <button
                        type="button"
                        onClick={loadDividends}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={handleExportSchedule}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                        Export Schedule
                    </button>
                </>
            }
        >
            <div className="space-y-6">
                {toast && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <span className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                            {toast}
                        </span>
                        <button type="button" onClick={() => setToast("")}>
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] sm:text-sm dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* Interactive Dividend Estimator */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="mb-4 flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]">
                            <Calculator className="h-[18px] w-[18px]" />
                        </div>
                        <div>
                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Live AGM Payout Estimator
                            </h2>
                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                Based on live balances ({formatKsh(base.total_shares_value)} shares &middot;{" "}
                                {formatKsh(base.total_deposits_value)} savings)
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Share Dividend Rate (%)
                                </span>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    max="30"
                                    value={dividendRate}
                                    onChange={(e) => setDividendRate(e.target.value)}
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-semibold text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Deposit Interest Rebate (%)
                                </span>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    max="30"
                                    value={rebateRate}
                                    onChange={(e) => setRebateRate(e.target.value)}
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-semibold text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
                            <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Share Dividends
                                </p>
                                <p className="tabular-nums mt-1 text-lg font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(shareDividendTotal)}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Deposit Rebates
                                </p>
                                <p className="tabular-nums mt-1 text-lg font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(interestRebateTotal)}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#E6F0FA] p-4 dark:bg-[#1D5BB8]/25">
                                <p className="text-xs font-medium text-[#002E6A] dark:text-[#95ACD4]">
                                    Total Projected Payout
                                </p>
                                <p className="tabular-nums mt-1 text-lg font-bold text-[#1D5BB8] dark:text-white">
                                    {formatKsh(projectedTotal)}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Pending Approval Queue */}
                {pendingRuns.length > 0 && (
                    <section className="overflow-hidden rounded-xl border border-[#FDE68A] bg-white shadow-xs dark:border-amber-900/60 dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-[#1E3A5F]">
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                <Clock className="h-4 w-4 text-amber-600" />
                                Dividend Runs Awaiting Approval
                            </h3>
                            <span className="tabular-nums rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#331200] dark:bg-amber-950/70 dark:text-amber-300">
                                {pendingRuns.length} pending
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-[13px]">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                        <th className="px-5 py-3">Run</th>
                                        <th className="px-5 py-3">Account Type</th>
                                        <th className="px-5 py-3">Rate</th>
                                        <th className="px-5 py-3 text-right">Allocated</th>
                                        <th className="px-5 py-3">Status</th>
                                        <th className="px-5 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                    {pendingRuns.map((run) => (
                                        <tr key={run.dividend_run_id}>
                                            <td className="px-5 py-3.5">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {run.run_name}
                                                </p>
                                                <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                                    FY {run.financial_year} &middot; {run.member_count} accounts
                                                </p>
                                            </td>
                                            <td className="px-5 py-3.5 text-[#475569] dark:text-[#C8D6EE]">
                                                {run.account_type_label}
                                            </td>
                                            <td className="tabular-nums px-5 py-3.5 text-[#0F294A] dark:text-white">
                                                {run.rate_percent.toFixed(2)}%
                                            </td>
                                            <td className="tabular-nums px-5 py-3.5 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(run.total_allocated)}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${RUN_STATUS_CLASS[run.status] || RUN_STATUS_CLASS.DRAFT
                                                        }`}
                                                >
                                                    {run.status}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-3.5 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={busyRunId === run.dividend_run_id}
                                                        onClick={() => handleDecision(run, "APPROVED")}
                                                        className="inline-flex items-center gap-1 rounded-md bg-[#006D30] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        Approve
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busyRunId === run.dividend_run_id}
                                                        onClick={() => handleDecision(run, "CANCELLED")}
                                                        className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#93000B] hover:opacity-90 disabled:opacity-50"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                        Cancel
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {/* Historical & Approved Runs Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="border-b border-[#E2E8F0] px-5 py-4 dark:border-[#1E3A5F]">
                        <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                            Approved &amp; Historical Dividend Runs
                        </h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Financial Year</th>
                                    <th className="px-5 py-3.5">Run / Type</th>
                                    <th className="px-5 py-3.5">Rate</th>
                                    <th className="px-5 py-3.5 text-right">Total Allocated</th>
                                    <th className="px-5 py-3.5">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            Loading dividend runs...
                                        </td>
                                    </tr>
                                ) : historyRuns.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No approved or posted dividend runs yet. Finance can draft
                                            a run from the Finance Dividends page.
                                        </td>
                                    </tr>
                                ) : (
                                    historyRuns.map((row) => (
                                        <tr
                                            key={row.dividend_run_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                FY {row.financial_year}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {row.run_name}
                                                </p>
                                                <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                                    {row.account_type_label}
                                                </p>
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {row.rate_percent.toFixed(2)}%
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(row.total_allocated)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${RUN_STATUS_CLASS[row.status] || RUN_STATUS_CLASS.DRAFT
                                                        }`}
                                                >
                                                    {row.status === "POSTED" && (
                                                        <CheckCircle2 className="h-3 w-3" />
                                                    )}
                                                    {row.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}