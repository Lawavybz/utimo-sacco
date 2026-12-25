import { useState } from "react";
import { CheckCircle2, RotateCcw, Search, XCircle } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_REVERSALS = [
    {
        id: "REV-2026-014",
        txId: "TXN-90408",
        member: "Lucy Wambui Kariuki",
        reason: "Duplicate bank transfer posting",
        amount: 13400,
        requestedBy: "Mercy Akinyi",
        status: "Pending",
    },
    {
        id: "REV-2026-013",
        txId: "TXN-90391",
        member: "David Ochieng Otieno",
        reason: "Wrong member account reference",
        amount: 8000,
        requestedBy: "Samuel Kiprop",
        status: "Pending",
    },
    {
        id: "REV-2026-012",
        txId: "TXN-90344",
        member: "Amina Hassan Mohamed",
        reason: "Adjusted M-Pesa decimal typo",
        amount: 2500,
        requestedBy: "Mercy Akinyi",
        status: "Approved",
    },
];

const BADGE_CLASS = {
    Pending:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Approved:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Rejected:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function ReversalsPage() {
    const [items, setItems] = useState(INITIAL_REVERSALS);
    const [search, setSearch] = useState("");

    const handleDecision = (id, status) => {
        setItems((prev) =>
            prev.map((row) => (row.id === id ? { ...row, status } : row))
        );
    };

    const filtered = items.filter((row) => {
        const q = search.trim().toLowerCase();
        return (
            !q ||
            row.id.toLowerCase().includes(q) ||
            row.txId.toLowerCase().includes(q) ||
            row.member.toLowerCase().includes(q)
        );
    });

    return (
        <StaffLayout
            title="Reversals & Adjustments"
            icon={RotateCcw}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Transactions", path: "/admin/transactions/history" },
                { label: "Reversals & Adjustments" },
            ]}
            subtitle="Review and authorize ledger reversal or correction requests"
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search reversal ID or member..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                    />
                </div>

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
                                {filtered.map((row) => (
                                    <tr
                                        key={row.id}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {row.id}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-medium text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {row.txId}
                                        </td>
                                        <td className="px-5 py-4 text-[#0F294A] dark:text-white">
                                            {row.member}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            <p>{row.reason}</p>
                                            <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                By {row.requestedBy}
                                            </p>
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(row.amount)}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_CLASS[row.status]
                                                    }`}
                                            >
                                                {row.status}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                            {row.status === "Pending" ? (
                                                <div className="inline-flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDecision(row.id, "Approved")}
                                                        className="inline-flex items-center gap-1 rounded-md bg-[#006D30] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        Approve
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDecision(row.id, "Rejected")}
                                                        className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#93000B] hover:opacity-90"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                        Reject
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-xs text-[#94A3B8]">Closed</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}