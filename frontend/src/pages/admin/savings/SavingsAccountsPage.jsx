import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, PiggyBank, Plus, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const ACCOUNTS = [
    {
        accountNo: "SAV-1042-01",
        memberNo: "UTM-01042",
        memberName: "Grace Wanjiku Mwangi",
        type: "Normal Savings",
        balance: 485200,
        lastDeposit: "15 Dec 2026",
        status: "Active",
    },
    {
        accountNo: "SAV-1089-01",
        memberNo: "UTM-01089",
        memberName: "David Ochieng Otieno",
        type: "Fixed Deposit",
        balance: 620000,
        lastDeposit: "12 Dec 2026",
        status: "Active",
    },
    {
        accountNo: "SAV-1154-01",
        memberNo: "UTM-01154",
        memberName: "Amina Hassan Mohamed",
        type: "Normal Savings",
        balance: 210500,
        lastDeposit: "24 Dec 2026",
        status: "Active",
    },
    {
        accountNo: "SAV-0976-01",
        memberNo: "UTM-00976",
        memberName: "Peter Kamau Njoroge",
        type: "Education Savings",
        balance: 340000,
        lastDeposit: "04 Dec 2026",
        status: "Active",
    },
    {
        accountNo: "SAV-1208-01",
        memberNo: "UTM-01208",
        memberName: "Faith Chebet Korir",
        type: "Normal Savings",
        balance: 45000,
        lastDeposit: "01 Nov 2026",
        status: "Pending",
    },
    {
        accountNo: "SAV-0834-01",
        memberNo: "UTM-00834",
        memberName: "Johnstone Mutua Musyoka",
        type: "Normal Savings",
        balance: 12400,
        lastDeposit: "18 Mar 2026",
        status: "Dormant",
    },
];

const STATUS_CLASS = {
    Active:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Pending:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Dormant:
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
};

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function SavingsAccountsPage() {
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All Types");
    const [statusFilter, setStatusFilter] = useState("All Statuses");

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return ACCOUNTS.filter((acc) => {
            const matchQ =
                !q ||
                acc.accountNo.toLowerCase().includes(q) ||
                acc.memberNo.toLowerCase().includes(q) ||
                acc.memberName.toLowerCase().includes(q);
            const matchType = typeFilter === "All Types" || acc.type === typeFilter;
            const matchStatus =
                statusFilter === "All Statuses" || acc.status === statusFilter;
            return matchQ && matchType && matchStatus;
        });
    }, [search, typeFilter, statusFilter]);

    return (
        <StaffLayout
            title="Savings Accounts"
            icon={PiggyBank}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Accounts" },
            ]}
            subtitle="Overview of member savings accounts, balances, and account statuses"
            headerActions={
                <>
                    <button
                        type="button"
                        onClick={() => window.alert("Exported savings accounts to CSV.")}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                        Export CSV
                    </button>
                    <Link
                        to="/admin/savings/deposits"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                    >
                        <Plus className="h-4 w-4" />
                        Record Deposit
                    </Link>
                </>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {/* KPI Strip */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {[
                        { label: "Total Savings Balance", value: "KSh 114,350,400", meta: "Across 1,284 accounts" },
                        { label: "Active Accounts", value: "1,192", meta: "92.8% of total accounts" },
                        { label: "Average Member Balance", value: "KSh 89,058", meta: "+4.8% vs last quarter" },
                    ].map((kpi) => (
                        <div
                            key={kpi.label}
                            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                        >
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                {kpi.label}
                            </p>
                            <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                                {kpi.value}
                            </p>
                            <p className="mt-1 text-xs text-[#475569] dark:text-[#95ACD4]">
                                {kpi.meta}
                            </p>
                        </div>
                    ))}
                </section>

                {/* Filters */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search account no., member..."
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]"
                            />
                        </div>

                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                        >
                            <option>All Types</option>
                            <option>Normal Savings</option>
                            <option>Fixed Deposit</option>
                            <option>Education Savings</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                        >
                            <option>All Statuses</option>
                            <option>Active</option>
                            <option>Pending</option>
                            <option>Dormant</option>
                        </select>
                    </div>
                </section>

                {/* Accounts Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Account No.</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Account Type</th>
                                    <th className="px-5 py-3.5">Last Deposit</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Balance</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((acc) => (
                                    <tr
                                        key={acc.accountNo}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {acc.accountNo}
                                        </td>
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {acc.memberName}
                                            </p>
                                            <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {acc.memberNo}
                                            </p>
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {acc.type}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {acc.lastDeposit}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[acc.status]
                                                    }`}
                                            >
                                                {acc.status}
                                            </span>
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(acc.balance)}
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