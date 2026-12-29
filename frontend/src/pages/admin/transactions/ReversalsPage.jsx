import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, RotateCcw, Search, X, XCircle } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const BADGE_CLASS = {
    PENDING:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    POSTED:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    REJECTED:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    REVERSED:
        "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const STATUS_LABEL = {
    PENDING: "Pending",
    POSTED: "Approved",
    REJECTED: "Rejected",
    REVERSED: "Reversed",
};

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export default function ReversalsPage() {
    const toast = useToast();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");

    const [modalTarget, setModalTarget] = useState(null); // { row, decision: "APPROVED" | "REJECTED" }
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const fetchReversals = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiRequest("/api/finance/reversals");
            setItems(res?.items || []);
        } catch (err) {
            setError(err?.message || "Failed to load reversal requests.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchReversals();
    }, [fetchReversals]);

    const pendingCount = useMemo(
        () => items.filter((r) => r.status === "PENDING").length,
        [items]
    );

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return [...items]
            .sort((a, b) => {
                if (a.status === "PENDING" && b.status !== "PENDING") return -1;
                if (a.status !== "PENDING" && b.status === "PENDING") return 1;
                return 0;
            })
            .filter((row) => {
                const matchStatus =
                    statusFilter === "ALL" || row.status === statusFilter;
                const matchQ =
                    !q ||
                    String(row.corr_ref || "").toLowerCase().includes(q) ||
                    String(row.orig_ref || "").toLowerCase().includes(q) ||
                    String(row.member || "").toLowerCase().includes(q) ||
                    String(row.description || "").toLowerCase().includes(q);
                return matchStatus && matchQ;
            });
    }, [items, search, statusFilter]);

    const openDecisionModal = (row, decision) => {
        setModalTarget({ row, decision });
        setReason(
            decision === "APPROVED"
                ? `Approved after reviewing ${row.orig_ref}.`
                : ""
        );
    };

    const handleSubmitDecision = async (e) => {
        e.preventDefault();
        if (!modalTarget) return;
        const trimmed = reason.trim();
        if (trimmed.length < 5) {
            toast.warning(
                "Reason Required",
                "Enter at least 5 characters for the audit trail."
            );
            return;
        }

        setSubmitting(true);
        try {
            await apiRequest(
                `/api/finance/reversals/${encodeURIComponent(modalTarget.row.corr_ref)}/decide`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        decision: modalTarget.decision,
                        reason: trimmed,
                    }),
                }
            );
            toast.success(
                modalTarget.decision === "APPROVED"
                    ? "Reversal Approved"
                    : "Reversal Rejected",
                `${modalTarget.row.corr_ref} updated and Finance notified.`
            );
            setModalTarget(null);
            setReason("");
            await fetchReversals();
            window.dispatchEvent(new Event("utimo:admin-counts-updated"));
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
        } catch (err) {
            toast.error(
                "Decision Failed",
                err?.message || "Could not process reversal decision."
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <StaffLayout
            title="Reversals & Adjustments"
            icon={RotateCcw}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Transactions", path: "/admin/transactions/history" },
                { label: "Reversals & Adjustments" },
            ]}
            subtitle="Review and authorize ledger reversal or correction requests submitted by Finance"
            onSearch={setSearch}
            headerActions={
                <button
                    type="button"
                    onClick={fetchReversals}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
        >
            <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full max-w-sm">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search reversal ID, original TXN, or member..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {[
                            { key: "ALL", label: `All (${items.length})` },
                            { key: "PENDING", label: `Pending (${pendingCount})` },
                            { key: "POSTED", label: "Approved" },
                            { key: "REJECTED", label: "Rejected" },
                        ].map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setStatusFilter(tab.key)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${statusFilter === tab.key
                                        ? "bg-[#1D5BB8] text-white"
                                        : "border border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#0F294A] dark:text-[#C8D6EE]"
                                    }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-sm text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Request ID</th>
                                    <th className="px-5 py-3.5">Original TXN</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Reason</th>
                                    <th className="px-5 py-3.5 text-right">Amount</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                                            Loading reversal requests...
                                        </td>
                                    </tr>
                                ) : filtered.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No reversal or adjustment requests match your filter.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((row) => (
                                        <tr
                                            key={row.id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {row.corr_ref}
                                                <p className="text-[11px] font-normal text-[#64748B] dark:text-[#95ACD4]">
                                                    {row.type}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-medium text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {row.orig_ref}
                                            </td>
                                            <td className="px-5 py-4 text-[#0F294A] dark:text-white">
                                                {row.member}
                                            </td>
                                            <td className="max-w-xs px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                <p className="break-words">
                                                    {row.description || "No reason provided"}
                                                </p>
                                                <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                    By {row.requested_by}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(row.amount)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_CLASS[row.status] ||
                                                        "bg-slate-100 text-slate-600"
                                                        }`}
                                                >
                                                    {STATUS_LABEL[row.status] || row.status}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                {row.status === "PENDING" ? (
                                                    <div className="inline-flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openDecisionModal(row, "APPROVED")
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-md bg-[#006D30] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                                                        >
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                            Approve
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openDecisionModal(row, "REJECTED")
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#93000B] hover:opacity-90"
                                                        >
                                                            <XCircle className="h-3.5 w-3.5" />
                                                            Reject
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-[#94A3B8]">
                                                        Closed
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

            {modalTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                    <form
                        onSubmit={handleSubmitDecision}
                        className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    {modalTarget.decision === "APPROVED"
                                        ? "Approve Reversal"
                                        : "Reject Reversal"}
                                </h3>
                                <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#95ACD4]">
                                    {modalTarget.row.corr_ref} ·{" "}
                                    {formatKsh(modalTarget.row.amount)} ({modalTarget.row.orig_ref})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModalTarget(null)}
                                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F8FAFC] dark:hover:bg-[#183152]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <label className="mt-4 block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Audit Decision Reason *
                            </span>
                            <textarea
                                rows={3}
                                required
                                minLength={5}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Document why this reversal is approved or rejected..."
                                className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </label>

                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setModalTarget(null)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${modalTarget.decision === "APPROVED"
                                        ? "bg-[#006D30]"
                                        : "bg-[#BF0715]"
                                    }`}
                            >
                                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                {modalTarget.decision === "APPROVED"
                                    ? "Confirm Approval"
                                    : "Confirm Rejection"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}