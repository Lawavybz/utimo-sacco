import { useEffect, useMemo, useState } from "react";
import {
    Bus,
    Info,
    Loader2,
    PiggyBank,
    Receipt,
    RefreshCw,
    Search,
    Wallet,
    X,
} from "lucide-react";
import MemberLayout from "../../components/MemberLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

function formatDateTime(dateStr) {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function formatDate(dateStr) {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function humanize(value) {
    if (!value) return "—";
    return String(value)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

const DUE_BADGE = {
    PAID: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/70 dark:text-emerald-300",
    PARTIALLY_PAID: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/70 dark:text-amber-300",
    DUE: "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/70 dark:text-red-300",
    WAIVED: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/70 dark:text-sky-300",
    EXEMPT: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/70 dark:text-sky-300",
};

const INFLOW_TYPES = new Set(["CONTRIBUTION", "SHARE_PURCHASE", "DIVIDEND"]);

export default function MemberSavingsPage() {
    const [accounts, setAccounts] = useState([]);
    const [dailyDues, setDailyDues] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("ALL");
    const [selectedTx, setSelectedTx] = useState(null);

    const loadData = async () => {
        setLoading(true);
        setError("");
        try {
            const [savingsRes, stmtRes] = await Promise.all([
                apiRequest("/api/members/me/savings?limit=30"),
                apiRequest("/api/members/me/statements?limit=50"),
            ]);
            setAccounts(savingsRes.accounts || []);
            setDailyDues(savingsRes.recent_daily_dues || []);
            setTransactions(stmtRes.items || []);
        } catch (err) {
            setError(err.message || "Could not load your savings and contribution records.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return transactions.filter((t) => {
            const matchQ =
                !q ||
                (t.transaction_number || "").toLowerCase().includes(q) ||
                (t.transaction_type || "").toLowerCase().includes(q) ||
                (t.description || "").toLowerCase().includes(q) ||
                (t.vehicle_registration || "").toLowerCase().includes(q);
            const matchType = typeFilter === "ALL" || t.transaction_type === typeFilter;
            return matchQ && matchType;
        });
    }, [transactions, search, typeFilter]);

    return (
        <MemberLayout
            title="My Savings & Share Capital"
            icon={PiggyBank}
            breadcrumbs={[
                { label: "Home", path: "/member" },
                { label: "My Savings & Share Capital" },
            ]}
            subtitle="Read-only posted balances, per-vehicle daily dues, and transaction history"
            onSearch={setSearch}
            headerActions={
                <button
                    type="button"
                    onClick={loadData}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
        >
            <div className="space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to Load Records"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {loading && accounts.length === 0 ? (
                    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-8 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <Loader2 className="h-6 w-6 animate-spin text-[#1D5BB8]" />
                        <p className="mt-2 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Loading your accounts and daily dues...
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Account Summary Cards (from v_member_account_balances) */}
                        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {accounts.length === 0 ? (
                                <div className="sm:col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5 text-xs text-[#475569] dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                                    No savings or share capital accounts are linked to your profile yet.
                                </div>
                            ) : (
                                accounts.map((acc) => {
                                    const isShare = acc.account_type === "SHARE_CAPITAL";
                                    const Icon = isShare ? Wallet : PiggyBank;
                                    return (
                                        <div
                                            key={acc.member_account_id}
                                            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                                        {acc.product_name} ({acc.account_number})
                                                    </p>
                                                    <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] sm:text-3xl dark:text-white">
                                                        {formatKsh(acc.current_balance)}
                                                    </p>
                                                    <p className="mt-1 text-xs text-[#475569] dark:text-[#95ACD4]">
                                                        {humanize(acc.status)} · {humanize(acc.account_type)} · Opened {formatDate(acc.opened_on)}
                                                    </p>
                                                </div>
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]">
                                                    <Icon className="h-5 w-5" />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </section>

                        {/* Read-Only Notice */}
                        <div className="flex items-start gap-2.5 rounded-xl border border-[#1D5BB8]/25 bg-[#E6F0FA] p-3.5 text-xs text-[#002E6A] sm:text-[13px] dark:border-[#60A5FA]/30 dark:bg-[#183152] dark:text-[#EBF1FF]">
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                            <p>
                                Balances and entries below are read-only posted records updated by
                                Utimo SACCO staff or approved payment channels. Ordinary savings
                                deposits and share capital purchases are tracked separately.
                            </p>
                        </div>

                        {/* Per-Vehicle Recent Daily Dues & Waivers */}
                        <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-5 py-4 dark:border-[#1E3A5F]">
                                <Bus className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Recent Daily Vehicle Dues &amp; Waivers
                                </h3>
                            </div>
                            {dailyDues.length === 0 ? (
                                <p className="px-5 py-6 text-xs text-[#475569] dark:text-[#95ACD4]">
                                    No daily vehicle dues have been generated yet.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-[13px]">
                                        <thead>
                                            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                                <th className="px-5 py-3">Due Date</th>
                                                <th className="px-5 py-3">Vehicle</th>
                                                <th className="px-5 py-3 text-right">Expected</th>
                                                <th className="px-5 py-3 text-right">Paid</th>
                                                <th className="px-5 py-3">Status</th>
                                                <th className="px-5 py-3">Waiver / Note</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                            {dailyDues.map((d) => (
                                                <tr
                                                    key={d.vehicle_daily_due_id}
                                                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                                >
                                                    <td className="tabular-nums whitespace-nowrap px-5 py-3 text-[#475569] dark:text-[#C8D6EE]">
                                                        {formatDate(d.due_date)}
                                                    </td>
                                                    <td className="tabular-nums whitespace-nowrap px-5 py-3 font-semibold text-[#0F294A] dark:text-white">
                                                        {d.registration_number}
                                                    </td>
                                                    <td className="tabular-nums whitespace-nowrap px-5 py-3 text-right text-[#0F294A] dark:text-white">
                                                        {formatKsh(d.amount_due)}
                                                    </td>
                                                    <td className="tabular-nums whitespace-nowrap px-5 py-3 text-right font-semibold text-[#006D30] dark:text-emerald-400">
                                                        {formatKsh(d.amount_paid)}
                                                    </td>
                                                    <td className="whitespace-nowrap px-5 py-3">
                                                        <span
                                                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${DUE_BADGE[d.status] ||
                                                                "bg-slate-100 text-slate-700"
                                                                }`}
                                                        >
                                                            {humanize(d.status)}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-3 text-xs text-[#475569] dark:text-[#95ACD4]">
                                                        {d.waiver_reason
                                                            ? `${humanize(d.waiver_reason)}${d.waiver_note ? ` — ${d.waiver_note}` : ""}`
                                                            : "—"}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>

                        {/* Search & Filter */}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="relative w-full sm:w-72">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search ref, type, or vehicle..."
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                                />
                            </div>
                            <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                                className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                            >
                                <option value="ALL">All Posted Types</option>
                                <option value="CONTRIBUTION">Daily Contribution</option>
                                <option value="SHARE_PURCHASE">Share Purchase</option>
                                <option value="LOAN_REPAYMENT">Loan Repayment</option>
                                <option value="WITHDRAWAL">Withdrawal</option>
                                <option value="DIVIDEND">Dividend</option>
                            </select>
                        </div>

                        {/* Transaction History Table */}
                        <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[740px] border-collapse text-left text-xs sm:text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                            <th className="px-5 py-3.5">Date &amp; Time</th>
                                            <th className="px-5 py-3.5">Type &amp; Channel</th>
                                            <th className="px-5 py-3.5">Vehicle</th>
                                            <th className="px-5 py-3.5">Reference</th>
                                            <th className="px-5 py-3.5 text-right">Amount</th>
                                            <th className="px-5 py-3.5 text-right">Receipt</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                        {filtered.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={6}
                                                    className="px-5 py-8 text-center text-xs text-[#475569] dark:text-[#95ACD4]"
                                                >
                                                    No posted transactions match your filter.
                                                </td>
                                            </tr>
                                        ) : (
                                            filtered.map((tx) => {
                                                const isIn = INFLOW_TYPES.has(tx.transaction_type);
                                                return (
                                                    <tr
                                                        key={tx.financial_transaction_id}
                                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                                    >
                                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                                            {formatDateTime(tx.transaction_date)}
                                                        </td>
                                                        <td className="px-5 py-4">
                                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                                {humanize(tx.transaction_type)}
                                                            </p>
                                                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                                {humanize(tx.channel)}
                                                            </p>
                                                        </td>
                                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                            {tx.vehicle_registration || "—"}
                                                        </td>
                                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-medium text-[#1D5BB8] dark:text-[#60A5FA]">
                                                            {tx.transaction_number}
                                                        </td>
                                                        <td
                                                            className={`tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold ${isIn
                                                                ? "text-[#006D30] dark:text-emerald-400"
                                                                : "text-[#0F294A] dark:text-white"
                                                                }`}
                                                        >
                                                            {isIn ? "+" : "-"} {formatKsh(tx.amount)}
                                                        </td>
                                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => setSelectedTx(tx)}
                                                                className="inline-flex items-center gap-1 font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                            >
                                                                <Receipt className="h-3.5 w-3.5" />
                                                                View
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </>
                )}
            </div>

            {/* Receipt Modal */}
            {selectedTx && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E3A5F]">
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1D5BB8] dark:text-[#60A5FA]">
                                    Posted Receipt
                                </p>
                                <h3 className="tabular-nums text-base font-bold text-[#0F294A] dark:text-white">
                                    {selectedTx.transaction_number}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedTx(null)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <dl className="mt-4 space-y-2.5 text-xs sm:text-sm">
                            <div className="flex justify-between gap-2">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Date</dt>
                                <dd className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {formatDateTime(selectedTx.transaction_date)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Type</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {humanize(selectedTx.transaction_type)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Vehicle</dt>
                                <dd className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {selectedTx.vehicle_registration || "—"}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Channel</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {humanize(selectedTx.channel)}
                                </dd>
                            </div>
                            {selectedTx.external_reference && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">Ext. Ref</dt>
                                    <dd className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                        {selectedTx.external_reference}
                                    </dd>
                                </div>
                            )}
                            <div className="flex justify-between border-t border-[#E2E8F0] pt-3 dark:border-[#1E3A5F]">
                                <dt className="font-semibold text-[#0F294A] dark:text-white">
                                    Amount ({selectedTx.currency})
                                </dt>
                                <dd className="tabular-nums text-base font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(selectedTx.amount)}
                                </dd>
                            </div>
                        </dl>
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                Print Receipt
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </MemberLayout>
    );
}