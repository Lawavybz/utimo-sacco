import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" });
};

export default function IncomeExpensesPage() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [typeFilter, setTypeFilter] = useState("All");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [kpis, setKpis] = useState({ total_income: 0, total_expenses: 0, net_surplus: 0 });
    const [entries, setEntries] = useState([]);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (typeFilter !== "All") params.set("entry_type", typeFilter);
            if (dateFrom) params.set("date_from", dateFrom);
            if (dateTo) params.set("date_to", dateTo);
            const qs = params.toString();
            const res = await apiRequest(`/api/admin/accounting/income-expenses${qs ? `?${qs}` : ""}`);
            setKpis(res?.kpis || { total_income: 0, total_expenses: 0, net_surplus: 0 });
            setEntries(Array.isArray(res?.entries) ? res.entries : []);
        } catch (err) {
            setError(err?.message || "Failed to load income & expense ledger.");
        } finally {
            setLoading(false);
        }
    }, [typeFilter, dateFrom, dateTo]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    return (
        <StaffLayout
            title="Income & Expenses"
            icon={TrendingUp}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Accounting", path: "/admin/accounting/cash-bank" },
                { label: "Income & Expenses" },
            ]}
            subtitle="Read-only oversight of posted operational revenue, expenses, and net surplus from the General Ledger"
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

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Total Income
                            </p>
                            <TrendingUp className="h-4 w-4 text-[#006D30]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#006D30] dark:text-emerald-400">
                            {formatKsh(kpis.total_income)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Total Expenses
                            </p>
                            <TrendingDown className="h-4 w-4 text-[#BF0715]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#BF0715] dark:text-rose-400">
                            {formatKsh(kpis.total_expenses)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                            Net Surplus
                        </p>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                            {formatKsh(kpis.net_surplus)}
                        </p>
                    </div>
                </section>

                {/* Filter Bar */}
                <section className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="flex items-center gap-1.5">
                        {["All", "Income", "Expense"].map((tab) => (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setTypeFilter(tab)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${typeFilter === tab
                                        ? "bg-[#1D5BB8] text-white"
                                        : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0] dark:bg-[#183152] dark:text-[#C8D6EE]"
                                    }`}
                            >
                                {tab}
                            </button>
                        ))}
                    </div>
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                        <input
                            type="date"
                            value={dateFrom}
                            onChange={(e) => setDateFrom(e.target.value)}
                            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs dark:border-white/15 dark:bg-[#183152] dark:text-white"
                        />
                        <span className="text-xs text-[#64748B]">to</span>
                        <input
                            type="date"
                            value={dateTo}
                            onChange={(e) => setDateTo(e.target.value)}
                            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs dark:border-white/15 dark:bg-[#183152] dark:text-white"
                        />
                    </div>
                </section>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#475569] dark:text-[#95ACD4]">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading ledger entries...
                        </div>
                    ) : entries.length === 0 ? (
                        <div className="py-12 text-center text-sm text-[#475569] dark:text-[#95ACD4]">
                            No posted income or expense journal entries match these filters.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-[13px]">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                        <th className="px-5 py-3.5">Entry ID</th>
                                        <th className="px-5 py-3.5">Date</th>
                                        <th className="px-5 py-3.5">Category</th>
                                        <th className="px-5 py-3.5">Description</th>
                                        <th className="px-5 py-3.5">Type</th>
                                        <th className="px-5 py-3.5 text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                    {entries.map((entry) => (
                                        <tr
                                            key={entry.id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {entry.entry_number}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                                {formatDate(entry.date)}
                                            </td>
                                            <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                <div>{entry.category}</div>
                                                <div className="text-[11px] font-normal text-[#64748B] dark:text-[#95ACD4]">
                                                    {entry.account_code} · Posted by {entry.posted_by}
                                                </div>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {entry.description}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${entry.type === "Income"
                                                            ? "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300"
                                                            : "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300"
                                                        }`}
                                                >
                                                    {entry.type}
                                                </span>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(entry.amount)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>
        </StaffLayout>
    );
}