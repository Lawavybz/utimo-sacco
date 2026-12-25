import { useState } from "react";
import { Link } from "react-router-dom";
import { Bus, Calendar, Eye, Printer } from "lucide-react";
import MemberLayout from "../../components/MemberLayout";

const STATEMENT_DATA = {
    savings: {
        label: "Savings Account Statement",
        openingBalance: 412500,
        totalCredits: 72700,
        totalDebits: 0,
        closingBalance: 485200,
        closingLabel: "Closing Balance",
        rows: [
            {
                date: "23 Dec 2026",
                ref: "SAV-2026-4418",
                description: "Daily Contribution — KDA 482B (Route 105 Check-off)",
                credit: 2500,
                debit: 0,
            },
            {
                date: "22 Dec 2026",
                ref: "SAV-2026-4382",
                description: "Daily Contribution — M-Pesa Paybill",
                credit: 2000,
                debit: 0,
            },
            {
                date: "19 Dec 2026",
                ref: "SAV-2026-4310",
                description: "Daily Contribution — Route 105 Check-off",
                credit: 1500,
                debit: 0,
            },
            {
                date: "15 Dec 2026",
                ref: "SAV-2026-4205",
                description: "Weekly Top-Up — Bank Standing Order",
                credit: 10000,
                debit: 0,
            },
            {
                date: "01 Dec 2026",
                ref: "SAV-2026-3991",
                description: "Monthly Route Settlement Deposit",
                credit: 18000,
                debit: 0,
            },
        ],
    },
    shares: {
        label: "Share Capital Statement",
        openingBalance: 110000,
        totalCredits: 10000,
        totalDebits: 0,
        closingBalance: 120000,
        closingLabel: "Total Share Capital",
        rows: [
            {
                date: "15 Dec 2026",
                ref: "SHR-2026-1042",
                description: "Share Purchase — 100 Shares @ KSh 100",
                credit: 10000,
                debit: 0,
            },
            {
                date: "01 Oct 2026",
                ref: "SHR-2026-0814",
                description: "Opening Share Balance (1,100 Shares @ KSh 100)",
                credit: 0,
                debit: 0,
            },
        ],
    },
    loan: {
        label: "Loan Statement (LN-2025-0284)",
        openingBalance: 171800,
        totalCredits: 29000,
        totalDebits: 0,
        closingBalance: 142800,
        closingLabel: "Outstanding Balance",
        rows: [
            {
                date: "05 Dec 2026",
                ref: "RPY-2026-1194",
                description: "Installment #8 — M-Pesa Paybill",
                credit: 14500,
                debit: 0,
            },
            {
                date: "05 Nov 2026",
                ref: "RPY-2026-1028",
                description: "Installment #7 — Route 105 Check-off",
                credit: 14500,
                debit: 0,
            },
            {
                date: "05 Oct 2026",
                ref: "RPY-2026-0881",
                description: "Installment #6 — M-Pesa Paybill",
                credit: 14500,
                debit: 0,
            },
        ],
    },
};

function formatDisplayDate(isoDate) {
    if (!isoDate) return "";
    const [y, m, d] = isoDate.split("-");
    const months = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    return `${d} ${months[Number(m) - 1] || ""} ${y}`;
}

export default function MemberStatementsPage() {
    const [statementType, setStatementType] = useState("savings");
    const [fromDate, setFromDate] = useState("2026-10-01");
    const [toDate, setToDate] = useState("2026-12-25");
    const [activePreview, setActivePreview] = useState({
        type: "savings",
        from: "2026-10-01",
        to: "2026-12-25",
    });

    const current = STATEMENT_DATA[activePreview.type] || STATEMENT_DATA.savings;

    const handlePreview = (e) => {
        e.preventDefault();
        setActivePreview({
            type: statementType,
            from: fromDate,
            to: toDate,
        });
    };

    return (
        <MemberLayout title="Statements">
            <div className="space-y-5 max-w-4xl">
                {/* Breadcrumb */}
                <p className="text-xs text-slate-500 dark:text-slate-400 print:hidden">
                    <Link to="/member" className="hover:text-[#1D5BB8] dark:hover:text-blue-400">
                        Home
                    </Link>{" "}
                    <span className="mx-1">›</span>
                    <span className="font-semibold text-[#0F294A] dark:text-white">Statements</span>
                </p>

                {/* Filter Controls */}
                <form
                    onSubmit={handlePreview}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4 print:hidden"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-1">
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                Statement Type
                            </label>
                            <select
                                value={statementType}
                                onChange={(e) => setStatementType(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            >
                                <option value="savings">Savings Account Statement</option>
                                <option value="shares">Share Capital Statement</option>
                                <option value="loan">Loan Statement (LN-2025-0284)</option>
                            </select>
                        </div>

                        <div>
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                From Date
                            </label>
                            <input
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div>
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                To Date
                            </label>
                            <input
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                        <button
                            type="submit"
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                        >
                            <Eye className="w-4 h-4" />
                            Preview
                        </button>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-[#0F294A] dark:text-white transition-colors"
                        >
                            <Printer className="w-4 h-4" />
                            Print
                        </button>
                    </div>
                </form>

                {/* Printable Statement Preview Card */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F294A] text-white">
                                <Bus className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    Utimo Matatu SACCO Ltd.
                                </h2>
                                <p className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400">
                                    {current.label}
                                </p>
                                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                                    Member: Grace Wanjiku Mwangi (UTM-01042)
                                </p>
                            </div>
                        </div>

                        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5 sm:text-right">
                            <p>
                                <strong>Period:</strong> {formatDisplayDate(activePreview.from)} –{" "}
                                {formatDisplayDate(activePreview.to)}
                            </p>
                            <p>
                                <strong>Currency:</strong> Kenya Shillings (KSh)
                            </p>
                            <p>
                                <strong>Generated:</strong> 25 Dec 2026
                            </p>
                        </div>
                    </div>

                    {/* Summary KPI Grid */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-3.5">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Opening Balance
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {current.openingBalance.toLocaleString()}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-3.5">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Total Credits
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#006D30] dark:text-green-400">
                                KSh {current.totalCredits.toLocaleString()}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-3.5">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Total Debits
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {current.totalDebits.toLocaleString()}
                            </p>
                        </div>

                        <div className="rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA] dark:bg-blue-950/40 p-3.5">
                            <p className="text-[11px] font-semibold text-[#002E6A] dark:text-blue-300">
                                {current.closingLabel}
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {current.closingBalance.toLocaleString()}
                            </p>
                        </div>
                    </div>

                    {/* Statement Ledger Table */}
                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                        <table className="w-full min-w-[560px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Date</th>
                                    <th className="px-4 py-3 font-semibold">Reference</th>
                                    <th className="px-4 py-3 font-semibold">Description</th>
                                    <th className="px-4 py-3 font-semibold text-right">Credit (KSh)</th>
                                    <th className="px-4 py-3 font-semibold text-right">Debit (KSh)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {current.rows.map((row) => (
                                    <tr
                                        key={row.ref}
                                        className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                    >
                                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                            {row.date}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {row.ref}
                                        </td>
                                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                            {row.description}
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#006D30] dark:text-green-400">
                                            {row.credit > 0 ? row.credit.toLocaleString() : "—"}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                            {row.debit > 0 ? row.debit.toLocaleString() : "—"}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Read-only Disclaimer Footer */}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                        This statement reflects recorded transactions posted as of 25 Dec 2026. For
                        missing or disputed entries, please{" "}
                        <Link
                            to="/member/help"
                            className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline print:text-inherit"
                        >
                            contact SACCO support
                        </Link>
                        .
                    </p>
                </section>
            </div>
        </MemberLayout>
    );
}