import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Plus, Receipt, Search, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const formatKsh = (v) => `KSh ${Number(v || 0).toLocaleString("en-KE")}`;
const formatDateTime = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleString("en-KE", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
          });
};

export default function RepaymentsPage() {
    const toast = useToast();
    const [repayments, setRepayments] = useState([]);
    const [repayableLoans, setRepayableLoans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [banner, setBanner] = useState("");
    const [form, setForm] = useState({
        loan_id: "",
        channel: "MPESA_PAYBILL",
        amount: "",
        external_reference: "",
        description: "",
    });

    const loadData = async () => {
        setLoading(true);
        setError("");
        try {
            const [repRes, loansRes] = await Promise.all([
                apiRequest("/api/admin/loans/repayments"),
                apiRequest("/api/finance/loans"),
            ]);
            setRepayments(repRes.items || []);
            setRepayableLoans(loansRes.items || []);
        } catch (err) {
            setError(err.message || "Failed to load loan repayments.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return repayments;
        return repayments.filter(
            (r) =>
                r.transaction_number.toLowerCase().includes(q) ||
                r.loan_number.toLowerCase().includes(q) ||
                r.member_name.toLowerCase().includes(q)
        );
    }, [repayments, search]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            const res = await apiRequest("/api/finance/repayments", {
                method: "POST",
                body: JSON.stringify({
                    loan_id: Number(form.loan_id),
                    amount: Number(form.amount),
                    channel: form.channel,
                    external_reference: form.external_reference.trim(),
                    description: form.description.trim() || undefined,
                }),
            });
            const msg = `Recorded repayment ${res.transaction_number || ""} of ${formatKsh(
                form.amount
            )}.`;
            setBanner(msg);
            toast.success("Repayment Posted", msg);
            setForm({
                loan_id: "",
                channel: "MPESA_PAYBILL",
                amount: "",
                external_reference: "",
                description: "",
            });
            setModalOpen(false);
            await loadData();
        } catch (err) {
            toast.error("Posting Failed", err.message || "Could not record repayment.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <StaffLayout
            title="Repayments"
            icon={Receipt}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Repayments" },
            ]}
            subtitle="Audit incoming loan repayments and post authorized repayments via Finance ledger"
            headerActions={
                <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                >
                    <Plus className="h-4 w-4" />
                    Record Repayment
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {banner && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <span className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                            {banner}
                        </span>
                        <button type="button" onClick={() => setBanner("")}>
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search ref, loan no., or member..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                    />
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Ref</th>
                                    <th className="px-5 py-3.5">Date</th>
                                    <th className="px-5 py-3.5">Loan No.</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Channel</th>
                                    <th className="px-5 py-3.5 text-right">Amount</th>
                                    <th className="px-5 py-3.5">Posted By</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={7} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                                            Loading repayments...
                                        </td>
                                    </tr>
                                ) : filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            No loan repayments recorded yet.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((r) => (
                                        <tr
                                            key={r.loan_repayment_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {r.transaction_number}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {formatDateTime(r.transaction_date)}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                                {r.loan_number}
                                            </td>
                                            <td className="px-5 py-4 text-[#0F294A] dark:text-white">
                                                {r.member_name}
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {r.channel}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#006D30] dark:text-emerald-400">
                                                {formatKsh(r.amount)}
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {r.posted_by_name}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleSubmit}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Record Loan Repayment
                            </h3>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-3.5">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Loan Account
                                </span>
                                <select
                                    required
                                    value={form.loan_id}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, loan_id: e.target.value }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option value="">Select active loan...</option>
                                    {repayableLoans.map((l) => (
                                        <option key={l.loan_id} value={String(l.loan_id)}>
                                            {l.loan_number} — {l.member_name}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Amount (KSh)
                                </span>
                                <input
                                    type="number"
                                    min="1"
                                    step="0.01"
                                    required
                                    value={form.amount}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, amount: e.target.value }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>

                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Payment Channel
                                </span>
                                <select
                                    value={form.channel}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, channel: e.target.value }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option value="MPESA_PAYBILL">M-Pesa Paybill</option>
                                    <option value="MPESA_TILL">M-Pesa Till</option>
                                    <option value="BANK_TRANSFER">Bank Transfer</option>
                                    <option value="CASH">Cash</option>
                                    <option value="CHEQUE">Cheque</option>
                                </select>
                            </label>

                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    External Reference / Receipt No.
                                </span>
                                <input
                                    type="text"
                                    required
                                    minLength={3}
                                    value={form.external_reference}
                                    onChange={(e) =>
                                        setForm((p) => ({
                                            ...p,
                                            external_reference: e.target.value,
                                        }))
                                    }
                                    placeholder="e.g. UTL9283746"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395] disabled:opacity-60"
                            >
                                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Post Repayment
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}
