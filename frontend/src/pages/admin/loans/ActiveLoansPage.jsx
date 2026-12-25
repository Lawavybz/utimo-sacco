import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, Download, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const ACTIVE_LOANS = [
    {
        loanNo: "LN-2026-0412",
        member: "Grace Wanjiku Mwangi",
        memberNo: "UTM-01042",
        product: "Development Loan",
        principal: 450000,
        balance: 288000,
        installment: 21180,
        nextDue: "05 Jan 2027",
        status: "Performing",
    },
    {
        loanNo: "LN-2026-0398",
        member: "David Ochieng Otieno",
        memberNo: "UTM-01089",
        product: "Business Expansion",
        principal: 750000,
        balance: 540000,
        installment: 29180,
        nextDue: "10 Jan 2027",
        status: "Performing",
    },
    {
        loanNo: "LN-2026-0351",
        member: "Amina Hassan Mohamed",
        memberNo: "UTM-01154",
        product: "Emergency Loan",
        principal: 180000,
        balance: 72000,
        installment: 16200,
        nextDue: "02 Jan 2027",
        status: "Performing",
    },
    {
        loanNo: "LN-2025-0312",
        member: "Peter Kamau Njoroge",
        memberNo: "UTM-00976",
        product: "Agribusiness",
        principal: 600000,
        balance: 412500,
        installment: 24500,
        nextDue: "07 Dec 2026",
        status: "Watchlist",
    },
    {
        loanNo: "LN-2026-0404",
        member: "Lucy Wambui Kariuki",
        memberNo: "UTM-01102",
        product: "School Fees Loan",
        principal: 150000,
        balance: 90000,
        installment: 13400,
        nextDue: "15 Jan 2027",
        status: "Performing",
    },
];

const STATUS_BADGE = {
    Performing:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Watchlist:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
};

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function ActiveLoansPage() {
    const [search, setSearch] = useState("");
    const [productFilter, setProductFilter] = useState("All Products");

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return ACTIVE_LOANS.filter((loan) => {
            const matchQ =
                !q ||
                loan.loanNo.toLowerCase().includes(q) ||
                loan.member.toLowerCase().includes(q) ||
                loan.memberNo.toLowerCase().includes(q);
            const matchProduct =
                productFilter === "All Products" || loan.product === productFilter;
            return matchQ && matchProduct;
        });
    }, [search, productFilter]);

    return (
        <StaffLayout
            title="Active Loans"
            icon={Banknote}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Active Loans" },
            ]}
            subtitle="312 active loan facilities totaling KSh 98,420,000 in outstanding principal"
            headerActions={
                <button
                    type="button"
                    onClick={() => window.alert("Exported active loans book to CSV.")}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Export Loan Book
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {/* KPI Strip */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {[
                        { label: "Outstanding Balance", value: "KSh 98,420,000", meta: "312 active facilities" },
                        { label: "Performing Portfolio", value: "95.75%", meta: "Current on installments" },
                        { label: "Due This Month", value: "KSh 12,480,000", meta: "Expected collections" },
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

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search loan no. or member..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>
                    <select
                        value={productFilter}
                        onChange={(e) => setProductFilter(e.target.value)}
                        className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                    >
                        <option>All Products</option>
                        <option>Development Loan</option>
                        <option>Business Expansion</option>
                        <option>Emergency Loan</option>
                        <option>Agribusiness</option>
                        <option>School Fees Loan</option>
                    </select>
                </div>

                {/* Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[880px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Loan No.</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Product</th>
                                    <th className="px-5 py-3.5 text-right">Balance</th>
                                    <th className="px-5 py-3.5">Repaid Progress</th>
                                    <th className="px-5 py-3.5">Next Due</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((loan) => {
                                    const pct = Math.round(
                                        ((loan.principal - loan.balance) / loan.principal) * 100
                                    );
                                    return (
                                        <tr
                                            key={loan.loanNo}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {loan.loanNo}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {loan.member}
                                                </p>
                                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {loan.memberNo}
                                                </p>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {loan.product}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {formatKsh(loan.balance)}
                                                </p>
                                                <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                                    of {formatKsh(loan.principal)}
                                                </p>
                                            </td>
                                            <td className="w-40 px-5 py-4">
                                                <div className="mb-1 flex justify-between text-[11px] tabular-nums text-[#475569] dark:text-[#95ACD4]">
                                                    <span>{pct}%</span>
                                                    <span>{formatKsh(loan.installment)}/mo</span>
                                                </div>
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFF4FF] dark:bg-[#183152]">
                                                    <div
                                                        className="h-full rounded-full bg-[#1D5BB8]"
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {loan.nextDue}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[loan.status]
                                                        }`}
                                                >
                                                    {loan.status}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                <Link
                                                    to="/admin/loans/repayments"
                                                    className="font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                >
                                                    Post Payment
                                                </Link>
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