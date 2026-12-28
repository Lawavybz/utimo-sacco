import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bus, Calendar, Eye, FileText, Loader2, Printer } from "lucide-react";
import MemberLayout from "../../components/MemberLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest, getStoredUser } from "../../api/client";

const STATEMENT_OPTIONS = [
    { value: "ALL", label: "All Posted Transactions Statement" },
    { value: "CONTRIBUTION", label: "Daily Contributions Statement" },
    { value: "SHARE_PURCHASE", label: "Share Capital Purchases Statement" },
    { value: "LOAN_REPAYMENT", label: "Loan Repayments Statement" },
    { value: "WITHDRAWAL", label: "Withdrawals Statement" },
];

const INFLOW_TYPES = new Set(["CONTRIBUTION", "SHARE_PURCHASE", "DIVIDEND"]);

function formatDisplayDate(isoDate) {
    if (!isoDate) return "—";
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function humanize(val) {
    if (!val) return "—";
    return String(val)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function MemberStatementsPage() {
    const storedUser = getStoredUser();
    const todayIso = new Date().toISOString().slice(0, 10);
    const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000)
        .toISOString()
        .slice(0, 10);

    const [statementType, setStatementType] = useState("ALL");
    const [fromDate, setFromDate] = useState(ninetyDaysAgo);
    const [toDate, setToDate] = useState(todayIso);
    const [rows, setRows] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [activeMeta, setActiveMeta] = useState({
        type: "ALL",
        from: ninetyDaysAgo,
        to: todayIso,
        generatedAt: todayIso,
    });

    const fetchStatement = async (type, from, to) => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({ limit: "200", offset: "0" });
            if (from) params.set("from_date", from);
            if (to) params.set("to_date", to);
            if (type && type !== "ALL") params.set("transaction_type", type);

            const res = await apiRequest(`/api/members/me/statements?${params.toString()}`);
            setRows(res.items || []);
            setTotalCount(res.total ?? (res.items || []).length);
            setActiveMeta({
                type,
                from,
                to,
                generatedAt: new Date().toISOString().slice(0, 10),
            });
        } catch (err) {
            setError(err.message || "Could not load statement records.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStatement("ALL", ninetyDaysAgo, todayIso);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handlePreview = (e) => {
        e.preventDefault();
        fetchStatement(statementType, fromDate, toDate);
    };

    const totals = useMemo(() => {
        let credits = 0;
        let debits = 0;
        rows.forEach((r) => {
            const amt = Number(r.amount || 0);
            if (INFLOW_TYPES.has(r.transaction_type)) {
                credits += amt;
            } else {
                debits += amt;
            }
        });
        return {
            credits,
            debits,
            net: credits - debits,
        };
    }, [rows]);

    const currentLabel =
        STATEMENT_OPTIONS.find((o) => o.value === activeMeta.type)?.label ||
        "Posted Transactions Statement";

    return (
        <MemberLayout
            title="Statements"
            icon={FileText}
            breadcrumbs={[
                { label: "Home", path: "/member" },
                { label: "Statements" },
            ]}
            subtitle="Read-only printable statements generated from posted ledger records"
        >
            <div className="max-w-4xl space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Statement Error"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {/* Filter Controls */}
                <form
                    onSubmit={handlePreview}
                    className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900 print:hidden"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="sm:col-span-1">
                            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                Statement Type
                            </label>
                            <select
                                value={statementType}
                                onChange={(e) => setStatementType(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            >
                                {STATEMENT_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                From Date
                            </label>
                            <input
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                To Date
                            </label>
                            <input
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                        <button
                            type="submit"
                            disabled={loading}
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#004395] disabled:opacity-50 sm:flex-none"
                        >
                            {loading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Eye className="h-4 w-4" />
                            )}
                            Preview
                        </button>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F294A] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                        >
                            <Printer className="h-4 w-4" />
                            Print
                        </button>
                    </div>
                </form>

                {/* Printable Statement Preview Card */}
                <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
                    {/* Header */}
                    <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800">
                        <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F294A] text-white">
                                <Bus className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    Utimo Matatu SACCO Ltd.
                                </h2>
                                <p className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400">
                                    {currentLabel}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                    Member: {storedUser?.display_name || "Member"}
                                    {storedUser?.member_number ? ` (${storedUser.member_number})` : ""}
                                </p>
                            </div>
                        </div>

                        <div className="space-y-0.5 text-xs text-slate-600 sm:text-right dark:text-slate-300">
                            <p>
                                <strong>Period:</strong> {formatDisplayDate(activeMeta.from)} –{" "}
                                {formatDisplayDate(activeMeta.to)}
                            </p>
                            <p>
                                <strong>Scope:</strong> Posted Records Only
                            </p>
                            <p>
                                <strong>Currency:</strong> KES &middot; <strong>As of:</strong>{" "}
                                {formatDisplayDate(activeMeta.generatedAt)}
                            </p>
                        </div>
                    </div>

                    {/* Summary KPI Grid */}
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Posted Entries
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                {totalCount}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Total Credits
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#006D30] dark:text-green-400">
                                KSh {totals.credits.toLocaleString("en-KE")}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Total Debits / Repayments
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {totals.debits.toLocaleString("en-KE")}
                            </p>
                        </div>

                        <div className="rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA] p-3.5 dark:bg-blue-950/40">
                            <p className="text-[11px] font-semibold text-[#002E6A] dark:text-blue-300">
                                Net Period Movement
                            </p>
                            <p className="mt-1 text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {totals.net.toLocaleString("en-KE")}
                            </p>
                        </div>
                    </div>

                    {/* Statement Ledger Table */}
                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                        <table className="w-full min-w-[560px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Date</th>
                                    <th className="px-4 py-3 font-semibold">Reference</th>
                                    <th className="px-4 py-3 font-semibold">Description</th>
                                    <th className="px-4 py-3 text-right font-semibold">Credit (KSh)</th>
                                    <th className="px-4 py-3 text-right font-semibold">Debit (KSh)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                                            Loading statement records...
                                        </td>
                                    </tr>
                                ) : rows.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            No posted transactions found for this period and filter.
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map((row) => {
                                        const isCredit = INFLOW_TYPES.has(row.transaction_type);
                                        const amt = Number(row.amount || 0);
                                        return (
                                            <tr
                                                key={row.financial_transaction_id}
                                                className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30"
                                            >
                                                <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">
                                                    {formatDisplayDate(row.transaction_date)}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {row.transaction_number}
                                                </td>
                                                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                                    {row.description || humanize(row.transaction_type)}
                                                    {row.vehicle_registration
                                                        ? ` · ${row.vehicle_registration}`
                                                        : ""}
                                                </td>
                                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#006D30] dark:text-green-400">
                                                    {isCredit ? amt.toLocaleString("en-KE") : "—"}
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                                    {!isCredit ? amt.toLocaleString("en-KE") : "—"}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Read-only Disclaimer Footer */}
                    <p className="border-t border-slate-100 pt-2 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        This statement reflects posted transactions as of{" "}
                        {formatDisplayDate(activeMeta.generatedAt)}. For missing or disputed
                        entries, please{" "}
                        <Link
                            to="/member/help"
                            className="font-semibold text-[#1D5BB8] hover:underline dark:text-blue-400 print:text-inherit"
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