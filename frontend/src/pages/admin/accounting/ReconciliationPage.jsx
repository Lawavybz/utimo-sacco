import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, RotateCcw, Scale, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const STATUS_STYLE = {
    COMPLETED: "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    SUBMITTED: "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    IN_PROGRESS: "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/70 dark:text-blue-300",
    REOPENED: "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    DRAFT: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

export default function ReconciliationPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [rows, setRows] = useState([]);
    const [modalTarget, setModalTarget] = useState(null); // { period, decision }
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const qs = statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
            const res = await apiRequest(`/api/admin/accounting/reconciliation${qs}`);
            setRows(Array.isArray(res?.items) ? res.items : []);
        } catch (err) {
            setError(err?.message || "Failed to load reconciliation periods.");
        } finally {
            setLoading(false);
        }
    }, [statusFilter]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const openDecision = (period, decision) => {
        setModalTarget({ period, decision });
        setReason("");
    };

    const handleConfirm = async (e) => {
        e.preventDefault();
        if (!modalTarget) return;
        const { period, decision } = modalTarget;
        if (decision === "REOPENED" && reason.trim().length < 5) {
            toast.error("Reason Required", "Enter at least 5 characters explaining what Finance should fix.");
            return;
        }

        setSubmitting(true);
        try {
            await apiRequest(`/api/admin/accounting/reconciliation/${period.reconciliation_period_id}/decision`, {
                method: "POST",
                body: JSON.stringify({ decision, reason: reason.trim() }),
            });
            toast.success(
                decision === "COMPLETED" ? "Reconciliation Approved" : "Returned to Finance",
                `${period.account_name} (${period.period_start} to ${period.period_end}) updated and Finance notified.`
            );
            setModalTarget(null);
            setReason("");
            await loadData();
        } catch (err) {
            toast.error("Action Failed", err?.message || "Could not update reconciliation period.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <StaffLayout
            title="Reconciliation"
            icon={Scale}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Accounting", path: "/admin/accounting/cash-bank" },
                { label: "Reconciliation" },
            ]}
            subtitle="Review bank and M-Pesa reconciliation periods submitted by Finance for sign-off"
            headerActions={
                <button
                    type="button"
                    onClick={loadData}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] shadow-xs hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-white/15 dark:bg-[#0F294A] dark:text-white cursor-pointer"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
        >
            <div className="space-y-4">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-[#BF0715] dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                        {error}
                    </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                    {["ALL", "SUBMITTED", "IN_PROGRESS", "COMPLETED", "REOPENED"].map((st) => (
                        <button
                            key={st}
                            type="button"
                            onClick={() => setStatusFilter(st)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                statusFilter === st
                                    ? "bg-[#1D5BB8] text-white"
                                    : "bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC] dark:bg-[#0F294A] dark:border-[#1E3A5F] dark:text-[#C8D6EE]"
                            }`}
                        >
                            {st === "ALL" ? "All Periods" : st.replace("_", " ")}
                        </button>
                    ))}
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#475569] dark:text-[#95ACD4]">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading reconciliation periods...
                        </div>
                    ) : rows.length === 0 ? (
                        <div className="py-12 text-center text-sm text-[#475569] dark:text-[#95ACD4]">
                            No reconciliation periods found for this filter.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-[13px]">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                        <th className="px-5 py-3.5">Account / Period</th>
                                        <th className="px-5 py-3.5 text-right">System Balance</th>
                                        <th className="px-5 py-3.5 text-right">Statement Balance</th>
                                        <th className="px-5 py-3.5 text-right">Variance</th>
                                        <th className="px-5 py-3.5">Status</th>
                                        <th className="px-5 py-3.5 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                    {rows.map((r) => {
                                        const diff = Number(r.variance || 0);
                                        return (
                                            <tr
                                                key={r.reconciliation_period_id}
                                                className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                            >
                                                <td className="px-5 py-4">
                                                    <p className="font-semibold text-[#0F294A] dark:text-white">
                                                        {r.account_name}
                                                    </p>
                                                    <p className="tabular-nums text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                        {r.period_start} to {r.period_end} · Prepared by {r.prepared_by}
                                                    </p>
                                                    {r.unmatched_count > 0 && (
                                                        <p className="mt-0.5 text-[11px] font-medium text-[#B45309]">
                                                            {r.unmatched_count} unmatched statement item{r.unmatched_count === 1 ? "" : "s"}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-medium text-[#0F294A] dark:text-white">
                                                    {formatKsh(r.system_balance)}
                                                </td>
                                                <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                    {formatKsh(r.statement_balance)}
                                                </td>
                                                <td
                                                    className={`tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold ${
                                                        Math.abs(diff) < 0.01
                                                            ? "text-[#006D30] dark:text-emerald-400"
                                                            : "text-[#BF0715] dark:text-rose-400"
                                                    }`}
                                                >
                                                    {formatKsh(diff)}
                                                </td>
                                                <td className="px-5 py-4">
                                                    <span
                                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                            STATUS_STYLE[r.status] || STATUS_STYLE.DRAFT
                                                        }`}
                                                    >
                                                        {r.status === "COMPLETED" ? (
                                                            <CheckCircle2 className="h-3 w-3" />
                                                        ) : (
                                                            <AlertTriangle className="h-3 w-3" />
                                                        )}
                                                        {r.status.replace("_", " ")}
                                                    </span>
                                                </td>
                                                <td className="whitespace-nowrap px-5 py-4 text-right">
                                                    {r.status === "SUBMITTED" ? (
                                                        <div className="inline-flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => openDecision(r, "COMPLETED")}
                                                                className="rounded-lg bg-[#1D5BB8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#004395] cursor-pointer"
                                                            >
                                                                Approve
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openDecision(r, "REOPENED")}
                                                                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-medium text-[#BF0715] hover:bg-rose-50 dark:border-white/15 cursor-pointer"
                                                            >
                                                                <RotateCcw className="h-3 w-3" />
                                                                Reopen
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs text-[#94A3B8]">
                                                            {r.reviewed_by ? `Reviewed by ${r.reviewed_by}` : "Awaiting Finance"}
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>

            {modalTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleConfirm}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-3 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                {modalTarget.decision === "COMPLETED"
                                    ? "Approve & Sign Off Period"
                                    : "Reopen Period for Finance"}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setModalTarget(null)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] cursor-pointer"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <p className="text-xs text-[#475569] dark:text-[#C8D6EE]">
                            <strong>{modalTarget.period.account_name}</strong> ({modalTarget.period.period_start} to {modalTarget.period.period_end}) · Variance:{" "}
                            <strong className="tabular-nums">{formatKsh(modalTarget.period.variance)}</strong>
                        </p>

                        <label className="mt-4 block">
                            <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                {modalTarget.decision === "COMPLETED"
                                    ? "Sign-off Note (Optional)"
                                    : "Reason for Reopening *"}
                            </span>
                            <textarea
                                rows={3}
                                required={modalTarget.decision === "REOPENED"}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder={
                                    modalTarget.decision === "COMPLETED"
                                        ? "e.g., Reviewed against KCB statement and verified."
                                        : "Explain which statement items Finance should resolve..."
                                }
                                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </label>

                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setModalTarget(null)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className={`rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-50 cursor-pointer ${
                                    modalTarget.decision === "COMPLETED"
                                        ? "bg-[#1D5BB8] hover:bg-[#004395]"
                                        : "bg-[#BF0715] hover:bg-[#990611]"
                                }`}
                            >
                                {submitting
                                    ? "Saving..."
                                    : modalTarget.decision === "COMPLETED"
                                    ? "Confirm Approval"
                                    : "Reopen & Notify Finance"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}