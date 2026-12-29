import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Download, PiggyBank, RefreshCw, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const STATUS_CLASS = {
    Active:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Pending:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Frozen:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    Closed:
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
};

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

const formatDate = (iso) => {
    if (!iso) return "No deposits yet";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const escapeCsvCell = (value) => {
    const str = String(value ?? "");
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

export default function SavingsAccountsPage() {
    const [accounts, setAccounts] = useState([]);
    const [accountTypes, setAccountTypes] = useState([]);
    const [kpis, setKpis] = useState({
        total_balance: 0,
        total_accounts: 0,
        active_accounts: 0,
        active_percent: 0,
        average_balance: 0,
    });
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All Types");
    const [statusFilter, setStatusFilter] = useState("All Statuses");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadAccounts = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (typeFilter !== "All Types") params.set("account_type", typeFilter);
            if (statusFilter !== "All Statuses") params.set("status", statusFilter);
            const qs = params.toString();
            const res = await apiRequest(
                `/api/admin/savings/accounts${qs ? `?${qs}` : ""}`
            );
            setAccounts(res?.items || []);
            if (res?.kpis) setKpis(res.kpis);
            if (res?.account_types) setAccountTypes(res.account_types);
        } catch (err) {
            setError(err?.message || "Failed to load savings accounts.");
        } finally {
            setLoading(false);
        }
    }, [search, typeFilter, statusFilter]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadAccounts();
        }, 180);
        return () => clearTimeout(timer);
    }, [loadAccounts]);

    const handleExportCsv = () => {
        const headers = [
            "Account No.",
            "Member No.",
            "Member Name",
            "Account Type",
            "Last Deposit",
            "Status",
            "Balance (KSh)",
        ];
        const lines = [
            ["Utimo SACCO — Member Savings Accounts"],
            [`Exported: ${new Date().toLocaleString("en-KE")}`],
            [],
            headers,
            ...accounts.map((acc) => [
                acc.account_number,
                acc.member_number,
                acc.member_name,
                acc.type_label,
                formatDate(acc.last_deposit),
                acc.status,
                acc.balance,
            ]),
        ];
        const csv = "\uFEFF" + lines.map((r) => r.map(escapeCsvCell).join(",")).join("\r\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `utimo-savings-accounts-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    return (
        <StaffLayout
            title="Savings Accounts"
            icon={PiggyBank}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Accounts" },
            ]}
            subtitle="Read-only portfolio overview of member savings balances and account statuses"
            headerActions={
                <>
                    <button
                        type="button"
                        onClick={loadAccounts}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={accounts.length === 0}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                        Export CSV
                    </button>
                </>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] sm:text-sm dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* KPI Strip */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {[
                        {
                            label: "Total Savings Balance",
                            value: loading ? "—" : formatKsh(kpis.total_balance),
                            meta: `Across ${kpis.total_accounts.toLocaleString("en-KE")} accounts`,
                        },
                        {
                            label: "Active Accounts",
                            value: loading ? "—" : kpis.active_accounts.toLocaleString("en-KE"),
                            meta: `${kpis.active_percent.toFixed(1)}% of total accounts`,
                        },
                        {
                            label: "Average Member Balance",
                            value: loading ? "—" : formatKsh(kpis.average_balance),
                            meta: "Per active saving member",
                        },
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
                            <option value="All Types">All Types</option>
                            {accountTypes.map((t) => (
                                <option key={t.value} value={t.value}>
                                    {t.label}
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                        >
                            <option value="All Statuses">All Statuses</option>
                            <option value="ACTIVE">Active</option>
                            <option value="PENDING">Pending</option>
                            <option value="FROZEN">Frozen</option>
                            <option value="CLOSED">Closed</option>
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
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            Loading savings accounts...
                                        </td>
                                    </tr>
                                ) : accounts.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No savings accounts match your current filters.
                                        </td>
                                    </tr>
                                ) : (
                                    accounts.map((acc) => (
                                        <tr
                                            key={acc.account_number}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {acc.account_number}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {acc.member_name}
                                                </p>
                                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {acc.member_number}
                                                </p>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {acc.type_label}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {formatDate(acc.last_deposit)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[acc.status] || STATUS_CLASS.Closed
                                                        }`}
                                                >
                                                    {acc.status}
                                                </span>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(acc.balance)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}