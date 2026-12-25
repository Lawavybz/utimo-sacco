import { useEffect, useState } from "react";
import { BarChart3, Download, Printer } from "lucide-react";
import StaffLayout from "../../components/StaffLayout";

const TABS = [
    { id: "members", label: "Member Reports" },
    { id: "savings", label: "Savings & Shares" },
    { id: "loans", label: "Loan Portfolio & Arrears" },
    { id: "financial", label: "Financial Reports" },
    { id: "risk", label: "Risk Reports" },
];

const REPORT_DATA = {
    members: {
        title: "Member Growth & Group Distribution",
        columns: ["Member Group", "Total Members", "Active", "New (Q4)", "Total Savings"],
        rows: [
            ["Nairobi Teachers", "312", "298", "9", "KSh 42,600,000"],
            ["Kisumu Traders", "245", "229", "6", "KSh 28,450,000"],
            ["Mombasa Coastal", "218", "205", "5", "KSh 24,900,000"],
            ["Kiambu Agribusiness", "194", "181", "4", "KSh 19,800,000"],
            ["Eldoret Dairy", "165", "150", "3", "KSh 15,200,000"],
            ["Machakos Civil", "150", "129", "1", "KSh 11,900,000"],
        ],
        totals: ["Total", "1,284", "1,192", "28", "KSh 142,850,400"],
    },
    savings: {
        title: "Savings & Share Capital Summary",
        columns: ["Product", "Accounts", "Opening Balance", "Q4 Deposits", "Closing Balance"],
        rows: [
            ["Normal Savings", "982", "KSh 79,400,000", "KSh 11,250,400", "KSh 84,350,400"],
            ["Fixed Deposit", "146", "KSh 19,800,000", "KSh 2,100,000", "KSh 21,000,000"],
            ["Education Savings", "156", "KSh 8,200,000", "KSh 1,300,000", "KSh 9,000,000"],
            ["Share Capital (Non-Withdrawable)", "1,248", "KSh 26,900,000", "KSh 1,600,000", "KSh 28,500,000"],
        ],
        totals: ["Total", "2,532", "KSh 134,300,000", "KSh 16,250,400", "KSh 142,850,400"],
    },
    loans: {
        title: "Loan Portfolio & Arrears Summary",
        columns: [
            "Loan Product",
            "Facilities",
            "Principal Disbursed",
            "Outstanding Balance",
            "Overdue Arrears",
            "PAR %",
        ],
        rows: [
            ["Development Loan", "148", "KSh 64,200,000", "KSh 48,910,000", "KSh 1,840,000", "3.76%"],
            ["Business Expansion", "82", "KSh 41,500,000", "KSh 32,150,000", "KSh 1,625,600", "5.06%"],
            ["Emergency Loan", "54", "KSh 14,800,000", "KSh 10,640,000", "KSh 510,000", "4.79%"],
            ["School Fees Loan", "28", "KSh 9,120,000", "KSh 6,720,000", "KSh 210,000", "3.13%"],
        ],
        totals: ["Portfolio Totals", "312", "KSh 129,620,000", "KSh 98,420,000", "KSh 4,185,600", "4.25%"],
    },
    financial: {
        title: "Statement of Income & Expenses (Q4 2026)",
        columns: ["Line Item", "Category", "Oct 2026", "Nov 2026", "Dec 2026", "Q4 Total"],
        rows: [
            ["Loan Interest Income", "Income", "KSh 1,720,000", "KSh 1,790,000", "KSh 1,842,000", "KSh 5,352,000"],
            ["Loan Processing Fees", "Income", "KSh 140,000", "KSh 165,000", "KSh 185,000", "KSh 490,000"],
            ["Staff Salaries", "Expense", "KSh 740,000", "KSh 740,000", "KSh 740,000", "KSh 2,220,000"],
            ["Office Rent & Utilities", "Expense", "KSh 162,000", "KSh 164,000", "KSh 165,000", "KSh 491,000"],
            ["SMS & Hosting", "Expense", "KSh 39,000", "KSh 41,000", "KSh 42,500", "KSh 122,500"],
        ],
        totals: ["Net Surplus", "—", "KSh 919,000", "KSh 1,010,000", "KSh 1,079,500", "KSh 3,008,500"],
    },
    risk: {
        title: "ML Credit Risk Distribution Report (Utimo-PD v2.4)",
        columns: ["Risk Tier", "Applications", "Share %", "Avg Est. PD", "Approved", "Declined"],
        rows: [
            ["Low Risk (< 20% PD)", "53", "61.6%", "11.8%", "47", "1"],
            ["Moderate Risk (20%–35% PD)", "22", "25.6%", "27.4%", "7", "3"],
            ["Elevated Risk (> 35% PD)", "11", "12.8%", "43.1%", "0", "5"],
        ],
        totals: ["Total Assessed", "86", "100.0%", "20.2%", "54", "9"],
    },
};

export default function ReportsPage({ initialTab = "loans" }) {
    const [activeTab, setActiveTab] = useState(initialTab);
    const [dateFrom, setDateFrom] = useState("2026-10-01");
    const [dateTo, setDateTo] = useState("2026-12-25");
    const [productFilter, setProductFilter] = useState("All Loan Products");

    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab]);

    const current = REPORT_DATA[activeTab] || REPORT_DATA.loans;

    return (
        <StaffLayout
            title="Operational & Regulatory Reports"
            icon={BarChart3}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Reports", path: "/admin/reports/loans" },
                { label: current.title },
            ]}
            subtitle="Generate, preview, print, and export SACCO financial and risk reports"
            headerActions={
                <>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <Printer className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                        Print Report
                    </button>
                    <button
                        type="button"
                        onClick={() =>
                            window.alert(`Exported "${current.title}" to CSV.`)
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </button>
                </>
            }
        >
            <div className="space-y-5">
                {/* Report Category Tabs */}
                <div className="flex flex-wrap gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    {TABS.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-[13px] ${activeTab === tab.id
                                    ? "bg-[#E6F0FA] text-[#002E6A] dark:bg-[#1D5BB8] dark:text-white"
                                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F294A] dark:text-[#C8D6EE] dark:hover:bg-[#183152]"
                                }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Date & Filter Card */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Date From
                            </span>
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Date To
                            </span>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Product Filter
                            </span>
                            <select
                                value={productFilter}
                                onChange={(e) => setProductFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option>All Loan Products</option>
                                <option>Development Loan</option>
                                <option>Business Expansion</option>
                                <option>Emergency Loan</option>
                                <option>School Fees Loan</option>
                            </select>
                        </label>

                        <button
                            type="button"
                            onClick={() => { }}
                            className="h-10 rounded-lg bg-[#1D5BB8] px-4 text-sm font-medium text-white shadow-xs hover:bg-[#004395]"
                        >
                            Apply Filters
                        </button>
                    </div>
                </section>

                {/* Official Report Sheet */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="flex flex-col justify-between gap-3 border-b border-[#E2E8F0] px-5 py-5 sm:flex-row sm:items-start dark:border-[#1E3A5F]">
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1D5BB8] dark:text-[#60A5FA]">
                                Utimo SACCO Ltd &mdash; Official Report
                            </p>
                            <h2 className="mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                {current.title}
                            </h2>
                            <p className="tabular-nums mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                                Date Range: {dateFrom} &ndash; {dateTo} &middot; Filter:{" "}
                                {productFilter}
                            </p>
                        </div>
                        <div className="tabular-nums text-left text-xs text-[#475569] sm:text-right dark:text-[#95ACD4]">
                            <p>Generated: 25 Dec 2026</p>
                            <p>Prepared by: Beatrice Njeri (Admin)</p>
                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                Page 1 of 1
                            </p>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    {current.columns.map((col, idx) => (
                                        <th
                                            key={col}
                                            className={`px-5 py-3.5 ${idx > 0 ? "text-right" : ""}`}
                                        >
                                            {col}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {current.rows.map((row) => (
                                    <tr
                                        key={row[0]}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        {row.map((cell, idx) => (
                                            <td
                                                key={`${row[0]}-${idx}`}
                                                className={`whitespace-nowrap px-5 py-3.5 ${idx === 0
                                                        ? "font-semibold text-[#0F294A] dark:text-white"
                                                        : "tabular-nums text-right text-[#475569] dark:text-[#C8D6EE]"
                                                    }`}
                                            >
                                                {cell}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="border-t-2 border-[#CBD5E1] bg-[#EFF4FF] font-bold text-[#0F294A] dark:border-white/20 dark:bg-[#183152] dark:text-white">
                                    {current.totals.map((cell, idx) => (
                                        <td
                                            key={`total-${idx}`}
                                            className={`whitespace-nowrap px-5 py-3.5 ${idx === 0 ? "" : "tabular-nums text-right"
                                                }`}
                                        >
                                            {cell}
                                        </td>
                                    ))}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}