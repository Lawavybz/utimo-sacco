import { useState } from "react";
import { ArrowUpRight, CheckCircle2, Clock, Search, XCircle } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_REQUESTS = [
    {
        ref: "WDR-2026-0912",
        date: "25 Dec 2026",
        member: "Faith Chebet Korir",
        memberNo: "UTM-01208",
        available: 45000,
        amount: 15000,
        method: "M-Pesa",
        status: "Pending",
    },
    {
        ref: "WDR-2026-0911",
        date: "24 Dec 2026",
        member: "Johnstone Mutua Musyoka",
        memberNo: "UTM-00834",
        available: 12400,
        amount: 10000,
        method: "Bank EFT",
        status: "Pending",
    },
    {
        ref: "WDR-2026-0910",
        date: "22 Dec 2026",
        member: "Peter Kamau Njoroge",
        memberNo: "UTM-00976",
        available: 340000,
        amount: 40000,
        method: "M-Pesa",
        status: "Approved",
    },
    {
        ref: "WDR-2026-0909",
        date: "20 Dec 2026",
        member: "Amina Hassan Mohamed",
        memberNo: "UTM-01154",
        available: 210500,
        amount: 180000,
        method: "Bank EFT",
        status: "Declined",
    },
];

const BADGE_CLASS = {
    Pending:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Approved:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Declined:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function WithdrawalsPage() {
    const [requests, setRequests] = useState(INITIAL_REQUESTS);
    const [filter, setFilter] = useState("All");
    const [search, setSearch] = useState("");

    const handleAction = (ref, status) => {
        setRequests((prev) =>
            prev.map((r) => (r.ref === ref ? { ...r, status } : r))
        );
    };

    const visible = requests.filter((r) => {
        const q = search.trim().toLowerCase();
        const matchTab = filter === "All" || r.status === filter;
        const matchQ =
            !q ||
            r.ref.toLowerCase().includes(q) ||
            r.member.toLowerCase().includes(q) ||
            r.memberNo.toLowerCase().includes(q);
        return matchTab && matchQ;
    });

    return (
        <StaffLayout
            title="Withdrawals"
            icon={ArrowUpRight}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Withdrawals" },
            ]}
            subtitle="Review and approve member savings withdrawal requests"
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        {["All", "Pending", "Approved", "Declined"].map((tab) => (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setFilter(tab)}
                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${filter === tab
                                        ? "bg-[#1D5BB8] text-white"
                                        : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#EFF4FF] dark:border-white/15 dark:bg-[#0F294A] dark:text-[#C8D6EE]"
                                    }`}
                            >
                                {tab}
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

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-[13px]">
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
                                {visible.map((r) => (
                                    <tr
                                        key={r.ref}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {r.ref}
                                            </p>
                                            <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                                {r.date}
                                            </p>
                                        </td>
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {r.member}
                                            </p>
                                            <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {r.memberNo}
                                            </p>
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {r.method}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right text-[#475569] dark:text-[#C8D6EE]">
                                            {formatKsh(r.available)}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(r.amount)}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_CLASS[r.status]
                                                    }`}
                                            >
                                                {r.status === "Pending" && <Clock className="h-3 w-3" />}
                                                {r.status}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                            {r.status === "Pending" ? (
                                                <div className="inline-flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAction(r.ref, "Approved")}
                                                        className="inline-flex items-center gap-1 rounded-md bg-[#006D30] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        Approve
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAction(r.ref, "Declined")}
                                                        className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#93000B] hover:opacity-90"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                        Decline
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-xs text-[#94A3B8]">Processed</span>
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