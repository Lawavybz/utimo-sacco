import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Landmark, Loader2, RefreshCw, Smartphone, Wallet } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatDateTime = (iso) => {
    if (!iso) return "No posted entries yet";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const iconForType = (accountType) => {
    if (accountType === "MPESA_PAYBILL" || accountType === "MPESA_TILL") return Smartphone;
    if (accountType === "CASH_DRAWER") return Wallet;
    return Landmark;
};

export default function CashAndBankPage() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [data, setData] = useState({ total_liquidity: 0, account_count: 0, accounts: [] });

    const loadData = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiRequest("/api/admin/accounting/cash-bank");
            setData({
                total_liquidity: Number(res?.total_liquidity || 0),
                account_count: Number(res?.account_count || 0),
                accounts: Array.isArray(res?.accounts) ? res.accounts : [],
            });
        } catch (err) {
            setError(err?.message || "Failed to load cash & bank balances.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    return (
        <StaffLayout
            title="Cash & Bank"
            icon={Landmark}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Accounting", path: "/admin/accounting/cash-bank" },
                { label: "Cash & Bank" },
            ]}
            subtitle="Live read-only balances across SACCO bank accounts, M-Pesa Paybill float, and petty cash"
            headerActions={
                <button
                    type="button"
                    onClick={loadData}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] shadow-xs hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-white/15 dark:bg-[#0F294A] dark:text-white cursor-pointer"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
        >
            <div className="space-y-5">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-[#BF0715] dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                        {error}
                    </div>
                )}

                <section className="rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA] p-5 dark:border-[#60A5FA]/30 dark:bg-[#183152]">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#002E6A] dark:text-[#95ACD4]">
                        Total Available Liquidity
                    </p>
                    <p className="tabular-nums mt-1 text-3xl font-bold text-[#0F294A] dark:text-white">
                        {loading ? "—" : formatKsh(data.total_liquidity)}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] dark:text-[#C8D6EE]">
                        Combined across {data.account_count} active treasury account{data.account_count === 1 ? "" : "s"} (managed by Finance &amp; Accounts)
                    </p>
                </section>

                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#475569] dark:text-[#95ACD4]">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading treasury balances...
                    </div>
                ) : data.accounts.length === 0 ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569] dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        No active bank or cash accounts configured yet.
                    </div>
                ) : (
                    <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {data.accounts.map((acc) => {
                            const Icon = iconForType(acc.account_type);
                            return (
                                <div
                                    key={acc.bank_cash_account_id}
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
                                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                                            <p className="tabular-nums text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                Last posted: {formatDateTime(acc.last_synced_at)}
                                            </p>
                                            {acc.unmatched_count > 0 && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                                                    <AlertTriangle className="h-3 w-3" />
                                                    {acc.unmatched_count} unmatched
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </section>
                )}
            </div>
        </StaffLayout>
    );
}