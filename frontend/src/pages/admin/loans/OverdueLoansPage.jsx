import { useState } from "react";
import { AlertTriangle, BellRing, CheckCircle2, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const OVERDUE_LOANS = [
    { loanNo: "LN-2025-0312", member: "Peter Kamau Njoroge", phone: "+254 718 452 330", arrears: 49000, dpd: 18, officer: "Beatrice Njeri" },
    { loanNo: "LN-2025-0298", member: "Johnstone Mutua Musyoka", phone: "+254 720 315 668", arrears: 124500, dpd: 46, officer: "Samuel Kiprop" },
    { loanNo: "LN-2025-0274", member: "Kevin Otieno Ouma", phone: "+254 711 204 881", arrears: 82000, dpd: 34, officer: "Samuel Kiprop" },
    { loanNo: "LN-2025-0309", member: "Esther Wanjiru Maina", phone: "+254 722 908 113", arrears: 31200, dpd: 12, officer: "Esther Muthoni" },
    { loanNo: "LN-2025-0261", member: "Daniel Kiprono Bett", phone: "+254 701 445 772", arrears: 215000, dpd: 68, officer: "Samuel Kiprop" },
    { loanNo: "LN-2025-0319", member: "Halima Juma Salim", phone: "+254 733 612 409", arrears: 28400, dpd: 9, officer: "Esther Muthoni" },
    { loanNo: "LN-2025-0285", member: "Patrick Mwenda Mutegi", phone: "+254 790 112 553", arrears: 64800, dpd: 29, officer: "Beatrice Njeri" },
    { loanNo: "LN-2025-0250", member: "Rose Chelimo Kurgat", phone: "+254 725 339 814", arrears: 158000, dpd: 54, officer: "Samuel Kiprop" },
    { loanNo: "LN-2025-0322", member: "Stephen Gitau Mwangi", phone: "+254 716 778 220", arrears: 19600, dpd: 7, officer: "Esther Muthoni" },
];

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

const dpdBadge = (days) => {
    if (days >= 45)
        return "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300";
    if (days >= 20)
        return "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300";
    return "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300";
};

export default function OverdueLoansPage() {
    const [search, setSearch] = useState("");
    const [reminded, setReminded] = useState({});

    const filtered = OVERDUE_LOANS.filter((row) => {
        const q = search.trim().toLowerCase();
        return (
            !q ||
            row.loanNo.toLowerCase().includes(q) ||
            row.member.toLowerCase().includes(q)
        );
    });

    const sendReminder = (loanNo) => {
        setReminded((prev) => ({ ...prev, [loanNo]: true }));
    };

    return (
        <StaffLayout
            title="Overdue Loans"
            icon={AlertTriangle}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Overdue Loans" },
            ]}
            subtitle="9 accounts past due totaling KSh 4,185,600 (4.25% PAR)"
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search overdue loan or member..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                    />
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Loan No.</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5 text-right">Arrears Amount</th>
                                    <th className="px-5 py-3.5">Days Past Due</th>
                                    <th className="px-5 py-3.5">Assigned Officer</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((row) => {
                                    const isSent = !!reminded[row.loanNo];
                                    return (
                                        <tr
                                            key={row.loanNo}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#BF0715] dark:text-rose-400">
                                                {row.loanNo}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {row.member}
                                                </p>
                                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {row.phone}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#BF0715] dark:text-rose-400">
                                                {formatKsh(row.arrears)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`tabular-nums inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${dpdBadge(
                                                        row.dpd
                                                    )}`}
                                                >
                                                    {row.dpd} days
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {row.officer}
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                {isSent ? (
                                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#006D30] dark:text-emerald-400">
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        Reminder Sent
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => sendReminder(row.loanNo)}
                                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-[#EFF4FF] hover:text-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                                    >
                                                        <BellRing className="h-3.5 w-3.5" />
                                                        Send Reminder
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}