import { useState } from "react";
import { CheckCircle2, Plus, Receipt, Search, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_REPAYMENTS = [
    {
        ref: "REP-2026-8824",
        date: "24 Dec 2026, 15:12",
        loanNo: "LN-2026-0412",
        member: "Grace Wanjiku Mwangi",
        channel: "Check-off Payroll",
        amount: 21180,
        postedBy: "Mercy Akinyi",
    },
    {
        ref: "REP-2026-8823",
        date: "23 Dec 2026, 10:05",
        loanNo: "LN-2026-0398",
        member: "David Ochieng Otieno",
        channel: "M-Pesa Paybill",
        amount: 29180,
        postedBy: "Samuel Kiprop",
    },
    {
        ref: "REP-2026-8822",
        date: "22 Dec 2026, 14:48",
        loanNo: "LN-2026-0351",
        member: "Amina Hassan Mohamed",
        channel: "M-Pesa Paybill",
        amount: 16200,
        postedBy: "Mercy Akinyi",
    },
    {
        ref: "REP-2026-8821",
        date: "19 Dec 2026, 09:20",
        loanNo: "LN-2026-0404",
        member: "Lucy Wambui Kariuki",
        channel: "Bank Transfer",
        amount: 13400,
        postedBy: "Beatrice Njeri",
    },
];

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function RepaymentsPage() {
    const [repayments, setRepayments] = useState(INITIAL_REPAYMENTS);
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    const [toast, setToast] = useState("");
    const [form, setForm] = useState({
        loanNo: "",
        member: "",
        channel: "M-Pesa Paybill",
        amount: "",
    });

    const filtered = repayments.filter((r) => {
        const q = search.trim().toLowerCase();
        return (
            !q ||
            r.ref.toLowerCase().includes(q) ||
            r.loanNo.toLowerCase().includes(q) ||
            r.member.toLowerCase().includes(q)
        );
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        const newRow = {
            ref: `REP-2026-${8825 + repayments.length}`,
            date: "25 Dec 2026, Just now",
            loanNo: form.loanNo.toUpperCase(),
            member: form.member,
            channel: form.channel,
            amount: Number(form.amount),
            postedBy: "Beatrice Njeri",
        };
        setRepayments((prev) => [newRow, ...prev]);
        setToast(`Recorded repayment of ${formatKsh(newRow.amount)} for ${newRow.loanNo}.`);
        setForm({ loanNo: "", member: "", channel: "M-Pesa Paybill", amount: "" });
        setModalOpen(false);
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
            subtitle="Post and audit incoming loan installment repayments"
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
                                    <th className="px-5 py-3.5">Receipt Ref</th>
                                    <th className="px-5 py-3.5">Date</th>
                                    <th className="px-5 py-3.5">Loan No.</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Channel</th>
                                    <th className="px-5 py-3.5">Posted By</th>
                                    <th className="px-5 py-3.5 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((r) => (
                                    <tr
                                        key={r.ref}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {r.ref}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                            {r.date}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                            {r.loanNo}
                                        </td>
                                        <td className="px-5 py-4 text-[#0F294A] dark:text-white">
                                            {r.member}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {r.channel}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {r.postedBy}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#006D30] dark:text-emerald-400">
                                            {formatKsh(r.amount)}
                                        </td>
                                    </tr>
                                ))}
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
                                    Loan Number *
                                </span>
                                <input
                                    required
                                    value={form.loanNo}
                                    onChange={(e) => setForm((p) => ({ ...p, loanNo: e.target.value }))}
                                    placeholder="e.g., LN-2026-0412"
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Member Name *
                                </span>
                                <input
                                    required
                                    value={form.member}
                                    onChange={(e) => setForm((p) => ({ ...p, member: e.target.value }))}
                                    placeholder="e.g., Grace Wanjiku Mwangi"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Channel
                                </span>
                                <select
                                    value={form.channel}
                                    onChange={(e) => setForm((p) => ({ ...p, channel: e.target.value }))}
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option>M-Pesa Paybill</option>
                                    <option>Check-off Payroll</option>
                                    <option>Bank Transfer</option>
                                    <option>Cash Counter</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Amount (KSh) *
                                </span>
                                <input
                                    required
                                    type="number"
                                    min="100"
                                    value={form.amount}
                                    onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                                    placeholder="e.g., 21180"
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                Post Repayment
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}