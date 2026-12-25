import { Landmark, Smartphone, Wallet } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const ACCOUNTS = [
    {
        name: "Co-operative Bank — Main Operating",
        number: "01134589021000",
        category: "Bank Account",
        balance: 28450000,
        updated: "25 Dec 2026, 09:00",
        icon: Landmark,
    },
    {
        name: "KCB Bank — Loan Disbursement",
        number: "1290483210",
        category: "Bank Account",
        balance: 14920000,
        updated: "25 Dec 2026, 08:45",
        icon: Landmark,
    },
    {
        name: "M-Pesa Paybill Float (542100)",
        number: "PAYBILL-542100",
        category: "Mobile Money",
        balance: 6340000,
        updated: "25 Dec 2026, 10:42",
        icon: Smartphone,
    },
    {
        name: "Branch Petty Cash",
        number: "CASH-HQ-01",
        category: "Cash on Hand",
        balance: 185000,
        updated: "24 Dec 2026, 17:00",
        icon: Wallet,
    },
];

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function CashAndBankPage() {
    const totalLiquidity = ACCOUNTS.reduce((sum, a) => sum + a.balance, 0);

    return (
        <StaffLayout
            title="Cash & Bank"
            icon={Landmark}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Accounting", path: "/admin/accounting/cash-bank" },
                { label: "Cash & Bank" },
            ]}
            subtitle="Live balances across SACCO bank accounts, M-Pesa Paybill float, and petty cash"
        >
            <div className="space-y-5">
                <section className="rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA] p-5 dark:border-[#60A5FA]/30 dark:bg-[#183152]">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#002E6A] dark:text-[#95ACD4]">
                        Total Available Liquidity
                    </p>
                    <p className="tabular-nums mt-1 text-3xl font-bold text-[#0F294A] dark:text-white">
                        {formatKsh(totalLiquidity)}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] dark:text-[#C8D6EE]">
                        Combined across {ACCOUNTS.length} treasury accounts
                    </p>
                </section>

                <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {ACCOUNTS.map((acc) => {
                        const Icon = acc.icon;
                        return (
                            <div
                                key={acc.number}
                                className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {acc.category}
                                        </span>
                                        <h3 className="mt-0.5 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                            {acc.name}
                                        </h3>
                                        <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                            {acc.number}
                                        </p>
                                    </div>
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]">
                                        <Icon className="h-5 w-5" />
                                    </div>
                                </div>

                                <div className="mt-4 border-t border-[#E2E8F0] pt-4 dark:border-[#1E3A5F]">
                                    <p className="tabular-nums text-2xl font-bold text-[#0F294A] dark:text-white">
                                        {formatKsh(acc.balance)}
                                    </p>
                                    <p className="tabular-nums mt-1 text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                        Last synced: {acc.updated}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </section>
            </div>
        </StaffLayout>
    );
}