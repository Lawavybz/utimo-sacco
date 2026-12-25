import { useState } from "react";
import { Calculator, CheckCircle2, Download, Percent } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const TOTAL_SHARES_VALUE = 28500000;
const TOTAL_DEPOSITS_VALUE = 114350400;

const PAYOUT_HISTORY = [
    { year: "FY 2025", dividendRate: "12.0%", rebateRate: "8.5%", payout: 13139784, status: "Disbursed" },
    { year: "FY 2024", dividendRate: "11.5%", rebateRate: "8.0%", payout: 11842600, status: "Disbursed" },
    { year: "FY 2023", dividendRate: "10.8%", rebateRate: "7.5%", payout: 10390200, status: "Disbursed" },
];

const formatKsh = (v) => `KSh ${Math.round(v).toLocaleString("en-KE")}`;

export default function DividendsPage() {
    const [dividendRate, setDividendRate] = useState(12.5);
    const [rebateRate, setRebateRate] = useState(9.0);

    const shareDividendTotal = (TOTAL_SHARES_VALUE * Number(dividendRate || 0)) / 100;
    const interestRebateTotal = (TOTAL_DEPOSITS_VALUE * Number(rebateRate || 0)) / 100;
    const projectedTotal = shareDividendTotal + interestRebateTotal;

    return (
        <StaffLayout
            title="Dividends & Rebates"
            icon={Percent}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Dividends" },
            ]}
            subtitle="Model FY 2026 dividend payouts and review prior annual disbursements"
            headerActions={
                <button
                    type="button"
                    onClick={() => window.alert("Exported dividend schedule to CSV.")}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Export Schedule
                </button>
            }
        >
            <div className="space-y-6">
                {/* Interactive Dividend Estimator */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="mb-4 flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]">
                            <Calculator className="h-[18px] w-[18px]" />
                        </div>
                        <div>
                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                FY 2026 Payout Estimator
                            </h2>
                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                Adjust proposed AGM rates to preview total member distribution
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Share Dividend Rate (%)
                                </span>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    max="30"
                                    value={dividendRate}
                                    onChange={(e) => setDividendRate(e.target.value)}
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-semibold text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Deposit Interest Rebate (%)
                                </span>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    max="30"
                                    value={rebateRate}
                                    onChange={(e) => setRebateRate(e.target.value)}
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-semibold text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
                            <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Share Dividends
                                </p>
                                <p className="tabular-nums mt-1 text-lg font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(shareDividendTotal)}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#F8FAFC] p-4 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Deposit Rebates
                                </p>
                                <p className="tabular-nums mt-1 text-lg font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(interestRebateTotal)}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#E6F0FA] p-4 dark:bg-[#1D5BB8]/25">
                                <p className="text-xs font-medium text-[#002E6A] dark:text-[#95ACD4]">
                                    Total Projected Payout
                                </p>
                                <p className="tabular-nums mt-1 text-lg font-bold text-[#1D5BB8] dark:text-white">
                                    {formatKsh(projectedTotal)}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Prior Years Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="border-b border-[#E2E8F0] px-5 py-4 dark:border-[#1E3A5F]">
                        <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                            Historical Annual Payouts
                        </h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Financial Year</th>
                                    <th className="px-5 py-3.5">Dividend Rate</th>
                                    <th className="px-5 py-3.5">Rebate Rate</th>
                                    <th className="px-5 py-3.5 text-right">Total Disbursed</th>
                                    <th className="px-5 py-3.5">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {PAYOUT_HISTORY.map((row) => (
                                    <tr
                                        key={row.year}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {row.year}
                                        </td>
                                        <td className="tabular-nums px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {row.dividendRate}
                                        </td>
                                        <td className="tabular-nums px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {row.rebateRate}
                                        </td>
                                        <td className="tabular-nums px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(row.payout)}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300">
                                                <CheckCircle2 className="h-3 w-3" />
                                                {row.status}
                                            </span>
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