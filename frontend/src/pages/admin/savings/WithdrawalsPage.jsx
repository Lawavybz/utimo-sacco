import { useCallback, useEffect, useState } from "react";
import {
    AlertCircle,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    RefreshCw,
    Search,
    X,
    XCircle,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const BADGE_CLASS = {
    Pending:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Approved:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Declined:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

const formatDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

export default function WithdrawalsPage() {
    const [requests, setRequests] = useState([]);
    const [counts, setCounts] = useState({
        all: 0,
        pending: 0,
        pending_amount: 0,
        approved: 0,
        declined: 0,
    });
    const [threshold, setThreshold] = useState(50000);
    const [filter, setFilter] = useState("All");
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [toast, setToast] = useState("");

    const [modal, setModal] = useState(null); // { item, action: "APPROVED" | "DECLINED" }
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const loadWithdrawals = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (filter !== "All") params.set("status", filter);
            if (search.trim()) params.set("search", search.trim());
            const qs = params.toString();
            const res = await apiRequest(
                `/api/admin/savings/withdrawals${qs ? `?${qs}` : ""}`
            );
            setRequests(res?.items || []);
            if (res?.counts) setCounts(res.counts);
            if (res?.approval_threshold) setThreshold(res.approval_threshold);
        } catch (err) {
            setError(err?.message || "Failed to load withdrawal requests.");
        } finally {
            setLoading(false);
        }
    }, [filter, search]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadWithdrawals();
        }, 180);
        return () => clearTimeout(timer);
    }, [loadWithdrawals]);

    const openDecisionModal = (item, action) => {
        setModal({ item, action });
        setReason("");
        setError("");
    };

    const handleConfirmDecision = async (e) => {
        e.preventDefault();
        if (!modal) return;

        if (modal.action === "DECLINED" && reason.trim().length < 5) {
            setError("Please enter a reason (at least 5 characters) to decline.");
            return;
        }

        setSubmitting(true);
        setError("");
        try {
            const ref = modal.item.transaction_number || modal.item.request_number;
            await apiRequest(`/api/admin/savings/withdrawals/${encodeURIComponent(ref)}/decision`, {
                method: "POST",
                body: JSON.stringify({
                    decision: modal.action,
                    reason: reason.trim() || undefined,
                }),
            });
            setToast(
                modal.action === "APPROVED"
                    ? `Approved and posted withdrawal ${ref} (${formatKsh(modal.item.amount)}).`
                    : `Declined withdrawal ${ref}.`
            );
            setModal(null);
            setReason("");
            await loadWithdrawals();
            window.dispatchEvent(new Event("utimo:admin-counts-updated"));
        } catch (err) {
            setError(err?.message || "Could not process withdrawal decision.");
        } finally {
            setSubmitting(false);
        }
    };

    const tabCount = {
        All: counts.all,
        Pending: counts.pending,
        Approved: counts.approved,
        Declined: counts.declined,
    };

    return (
        <StaffLayout
            title="Withdrawals"
            icon={ArrowUpRight}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Withdrawals" },
            ]}
            subtitle={`Approve member withdrawals above ${formatKsh(threshold)} and audit Finance payouts`}
            headerActions={
                <button
                    type="button"
                    onClick={loadWithdrawals}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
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

                {error && !modal && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] sm:text-sm dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* Summary Strip */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                            Awaiting Approval (&gt; {formatKsh(threshold)})
                        </p>
                        <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#0F294A] dark:text-white">
                            {counts.pending}
                        </p>
                        <p className="tabular-nums mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Total pending: {formatKsh(counts.pending_amount)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                            Approved / Paid
                        </p>
                        <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#006D30] dark:text-emerald-400">
                            {counts.approved}
                        </p>
                        <p className="mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Includes Finance auto-paid &le; {formatKsh(threshold)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                            Declined
                        </p>
                        <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#93000B] dark:text-rose-400">
                            {counts.declined}
                        </p>
                        <p className="mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Rejected with audit trail reason
                        </p>
                    </div>
                </section>

                {/* Filter Pills & Search */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        {["All", "Pending", "Approved", "Declined"].map((tab) => (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setFilter(tab)}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${filter === tab
                                        ? "bg-[#1D5BB8] text-white"
                                        : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#EFF4FF] dark:border-white/15 dark:bg-[#0F294A] dark:text-[#C8D6EE]"
                                    }`}
                            >
                                <span>{tab}</span>
                                <span
                                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${filter === tab
                                            ? "bg-white/20 text-white"
                                            : "bg-[#F1F5F9] text-[#475569] dark:bg-[#183152] dark:text-[#95ACD4]"
                                        }`}
                                >
                                    {tabCount[tab]}
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search request or member..."
                            className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>
                </div>

                {/* Withdrawals Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Request Ref</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Method</th>
                                    <th className="px-5 py-3.5 text-right">Available</th>
                                    <th className="px-5 py-3.5 text-right">Requested</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            Loading withdrawal requests...
                                        </td>
                                    </tr>
                                ) : requests.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No withdrawal requests match the selected filter.
                                        </td>
                                    </tr>
                                ) : (
                                    requests.map((r) => (
                                        <tr
                                            key={r.request_number}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {r.transaction_number}
                                                </p>
                                                <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                                    {formatDate(r.requested_at)}
                                                </p>
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {r.member_name}
                                                </p>
                                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {r.member_number}
                                                </p>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                <p>{r.method}</p>
                                                <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                    {r.requires_admin_approval
                                                        ? "Admin Approval"
                                                        : "Finance Auto-Paid"}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                {formatKsh(r.available_balance)}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(r.amount)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_CLASS[r.status] || BADGE_CLASS.Pending
                                                        }`}
                                                >
                                                    {r.status === "Pending" && (
                                                        <Clock className="h-3 w-3" />
                                                    )}
                                                    {r.status}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                {r.status === "Pending" ? (
                                                    <div className="inline-flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openDecisionModal(r, "APPROVED")
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-md bg-[#006D30] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                                                        >
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                            Approve
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openDecisionModal(r, "DECLINED")
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#93000B] hover:opacity-90"
                                                        >
                                                            <XCircle className="h-3.5 w-3.5" />
                                                            Decline
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span
                                                        title={r.decision_reason || undefined}
                                                        className="text-xs text-[#94A3B8]"
                                                    >
                                                        Processed
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {/* Decision Modal */}
            {modal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleConfirmDecision}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <div>
                                <p className="tabular-nums text-xs font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                    {modal.item.transaction_number}
                                </p>
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    {modal.action === "APPROVED"
                                        ? "Approve Withdrawal"
                                        : "Decline Withdrawal"}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModal(null)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mb-4 space-y-2 rounded-xl bg-[#F8FAFC] p-3.5 text-xs dark:bg-[#183152]">
                            <div className="flex justify-between">
                                <span className="text-[#475569] dark:text-[#95ACD4]">
                                    Member
                                </span>
                                <span className="font-semibold text-[#0F294A] dark:text-white">
                                    {modal.item.member_name} ({modal.item.member_number})
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-[#475569] dark:text-[#95ACD4]">
                                    Payout Method
                                </span>
                                <span className="font-medium text-[#0F294A] dark:text-white">
                                    {modal.item.method}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-[#475569] dark:text-[#95ACD4]">
                                    Available Balance
                                </span>
                                <span className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {formatKsh(modal.item.available_balance)}
                                </span>
                            </div>
                            <div className="flex justify-between border-t border-[#E2E8F0] pt-2 dark:border-white/10">
                                <span className="font-semibold text-[#0F294A] dark:text-white">
                                    Requested Amount
                                </span>
                                <span className="tabular-nums font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(modal.item.amount)}
                                </span>
                            </div>
                        </div>

                        {error && (
                            <div className="mb-3 rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#93000B] dark:bg-rose-950/60 dark:text-rose-200">
                                {error}
                            </div>
                        )}

                        <label className="block">
                            <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                {modal.action === "DECLINED"
                                    ? "Reason for Declining *"
                                    : "Approval Note (Optional)"}
                            </span>
                            <textarea
                                required={modal.action === "DECLINED"}
                                rows={3}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder={
                                    modal.action === "DECLINED"
                                        ? "Explain why this withdrawal request is declined..."
                                        : "Optional note for the audit log..."
                                }
                                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]"
                            />
                        </label>

                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setModal(null)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${modal.action === "APPROVED"
                                        ? "bg-[#006D30] hover:opacity-90"
                                        : "bg-[#BF0715] hover:opacity-90"
                                    }`}
                            >
                                {submitting
                                    ? "Processing..."
                                    : modal.action === "APPROVED"
                                        ? "Confirm Approval & Post"
                                        : "Confirm Decline"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}