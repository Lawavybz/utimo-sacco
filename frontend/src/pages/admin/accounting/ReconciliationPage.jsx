import { useState } from "react";
import { AlertTriangle, CheckCircle2, Scale } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_RECON = [
    {
        account: "Co-operative Bank — Main Operating",
        systemBalance: 28450000,
        statementBalance: 28450000,
        status: "Matched",
        lastCheck: "25 Dec 2026",
    },
    {
        account: "KCB Bank — Loan Disbursement",
        systemBalance: 14920000,
        statementBalance: 14905000,
        status: "Variance",
        lastCheck: "24 Dec 2026",
    },
    {
        account: "M-Pesa Paybill Float (542100)",
        systemBalance: 6340000,
        statementBalance: 6340000,
        status: "Matched",
        lastCheck: "25 Dec 2026",
    },
];

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function ReconciliationPage() {
    const [rows, setRows] = useState(INITIAL_RECON);

    const markMatched = (account) => {
        setRows((prev) =>
            prev.map((r) =>
                r.account === account
                    ? {
                        ...r,
                        statementBalance: r.systemBalance,
                        status: "Matched",
                        lastCheck: "25 Dec 2026",
                    }
                    : r
            )
        );
    };

    return (
        <StaffLayout
            title="Reconciliation"
            icon={Scale}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Accounting", path: "/admin/accounting/cash-bank" },
                { label: "Reconciliation" },
            ]}
            subtitle="Compare internal SACCO ledger balances against bank and M-Pesa statements"
        >
            <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-[13px]">
                        <thead>
                            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                <th className="px-5 py-3.5">Account</th>
                                <th className="px-5 py-3.5 text-right">System Balance</th>
                                <th className="px-5 py-3.5 text-right">Statement Balance</th>
                                <th className="px-5 py-3.5 text-right">Variance</th>
                                <th className="px-5 py-3.5">Status</th>
                                <th className="px-5 py-3.5 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                            {rows.map((r) => {
                                const diff = r.systemBalance - r.statementBalance;
                                return (
                                    <tr
                                        key={r.account}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {r.account}
                                            </p>
                                            <p className="tabular-nums text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                Checked: {r.lastCheck}
                                            </p>
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-medium text-[#0F294A] dark:text-white">
                                            {formatKsh(r.systemBalance)}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right text-[#475569] dark:text-[#C8D6EE]">
                                            {formatKsh(r.statementBalance)}
                                        </td>
                                        <td
                                            className={`tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold ${diff === 0
                                                    ? "text-[#006D30] dark:text-emerald-400"
                                                    : "text-[#BF0715] dark:text-rose-400"
                                                }`}
                                        >
                                            {formatKsh(diff)}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${r.status === "Matched"
                                                        ? "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300"
                                                        : "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300"
                                                    }`}
                                            >
                                                {r.status === "Matched" ? (
                                                    <CheckCircle2 className="h-3 w-3" />
                                                ) : (
                                                    <AlertTriangle className="h-3 w-3" />
                                                )}
                                                {r.status}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                            {r.status === "Variance" ? (
                                                <button
                                                    type="button"
                                                    onClick={() => markMatched(r.account)}
                                                    className="rounded-lg bg-[#1D5BB8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#004395]"
                                                >
                                                    Mark Reconciled
                                                </button>
                                            ) : (
                                                <span className="text-xs text-[#94A3B8]">Balanced</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </StaffLayout>
    );
}