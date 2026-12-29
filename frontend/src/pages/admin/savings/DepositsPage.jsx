import { useCallback, useEffect, useState } from "react";
import {
    AlertCircle,
    ArrowDownLeft,
    BarChart3,
    Landmark,
    RefreshCw,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const PERIOD_OPTIONS = [
    { days: 7, label: "7 Days" },
    { days: 30, label: "30 Days" },
    { days: 90, label: "90 Days" },
];

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

const formatShortDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

export default function DepositsPage() {
    const [days, setDays] = useState(30);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadSummary = useCallback(async (windowDays) => {
        setLoading(true);
        setError("");
        try {
            const res = await apiRequest(
                `/api/admin/savings/deposits/summary?days=${windowDays}`
            );
            setData(res);
        } catch (err) {
            setError(err?.message || "Failed to load deposit summary.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadSummary(days);
    }, [days, loadSummary]);

    const kpis = data?.kpis || {
        today_total: 0,
        today_count: 0,
        month_total: 0,
        shares_month_total: 0,
        period_total: 0,
        period_count: 0,
        average_deposit: 0,
    };
    const byChannel = data?.by_channel || [];
    const dailyTrend = data?.daily_trend || [];
    const maxDayTotal = dailyTrend.reduce(
        (max, d) => Math.max(max, Number(d.total || 0)),
        1
    );

    return (
        <StaffLayout
            title="Deposits Overview"
            icon={ArrowDownLeft}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Deposits" },
            ]}
            subtitle="Executive inflow summary by channel and period — daily postings are handled by Finance"
            headerActions={
                <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-white p-0.5 dark:border-white/15 dark:bg-[#183152]">
                        {PERIOD_OPTIONS.map((opt) => (
                            <button
                                key={opt.days}
                                type="button"
                                onClick={() => setDays(opt.days)}
                                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                    days === opt.days
                                        ? "bg-[#1D5BB8] text-white"
                                        : "text-[#475569] hover:text-[#0F294A] dark:text-[#C8D6EE] dark:hover:text-white"
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => loadSummary(days)}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <RefreshCw
                            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </button>
                </div>
            }
        >
            <div className="space-y-5">
                {error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] sm:text-sm dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* Role Separation Banner */}
                <div className="flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF4FF] px-4 py-3 text-xs text-[#0F294A] sm:text-[13px] dark:border-[#1D5BB8]/40 dark:bg-[#183152]/70 dark:text-[#EBF1FF]">
                    <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    <p>
                        This view provides aggregated inflow analytics for governance and
                        liquidity planning. Individual M-Pesa, bank, and cash teller postings
                        are recorded by the <span className="font-semibold">Finance &amp; Accounts Desk</span>.
                    </p>
                </div>

                {/* KPI Strip */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                        {
                            label: "Inflows Today",
                            value: loading ? "—" : formatKsh(kpis.today_total),
                            meta: `${kpis.today_count.toLocaleString("en-KE")} posted entries`,
                        },
                        {
                            label: "Month-to-Date",
                            value: loading ? "—" : formatKsh(kpis.month_total),
                            meta: `Includes ${formatKsh(kpis.shares_month_total)} share capital`,
                        },
                        {
                            label: `Last ${days} Days`,
                            value: loading ? "—" : formatKsh(kpis.period_total),
                            meta: `${kpis.period_count.toLocaleString("en-KE")} contributions & shares`,
                        },
                        {
                            label: "Average Posting",
                            value: loading ? "—" : formatKsh(kpis.average_deposit),
                            meta: `Across last ${days} days`,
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

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Collections by Channel */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-4 flex items-center justify-between">
                            <div>
                                <h2 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Inflows by Channel
                                </h2>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Posted share over the last {days} days
                                </p>
                            </div>
                        </div>

                        {loading ? (
                            <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#95ACD4]">
                                Loading channel breakdown...
                            </p>
                        ) : byChannel.length === 0 ? (
                            <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#95ACD4]">
                                No posted inflows in this period.
                            </p>
                        ) : (
                            <div className="space-y-4">
                                {byChannel.map((ch) => (
                                    <div key={ch.channel} className="space-y-1.5">
                                        <div className="flex items-center justify-between text-xs sm:text-[13px]">
                                            <span className="font-semibold text-[#0F294A] dark:text-white">
                                                {ch.label}
                                            </span>
                                            <span className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(ch.total)}
                                            </span>
                                        </div>
                                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E6F0FA] dark:bg-[#183152]">
                                            <div
                                                className="h-full rounded-full bg-[#1D5BB8] transition-all"
                                                style={{
                                                    width: `${Math.max(ch.share_percent, 2)}%`,
                                                }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                            <span>
                                                {ch.count.toLocaleString("en-KE")}{" "}
                                                {ch.count === 1 ? "entry" : "entries"}
                                            </span>
                                            <span className="tabular-nums font-medium">
                                                {ch.share_percent.toFixed(1)}%
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Daily Inflow Summary */}
                    <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs lg:col-span-7 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-[#1E3A5F]">
                            <div className="flex items-center gap-2">
                                <BarChart3 className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                <h2 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Daily Collection Totals
                                </h2>
                            </div>
                            <span className="text-xs text-[#64748B] dark:text-[#95ACD4]">
                                Aggregated by day
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-[13px]">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                        <th className="px-5 py-3">Date</th>
                                        <th className="px-5 py-3 text-right">Entries</th>
                                        <th className="px-5 py-3 text-right">Savings</th>
                                        <th className="px-5 py-3 text-right">Shares</th>
                                        <th className="px-5 py-3 text-right">Day Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                    {loading ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-5 py-8 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                            >
                                                Loading daily totals...
                                            </td>
                                        </tr>
                                    ) : dailyTrend.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-5 py-8 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                            >
                                                No daily collection records found in the selected window.
                                            </td>
                                        </tr>
                                    ) : (
                                        dailyTrend.map((day) => {
                                            const barWidth = Math.max(
                                                4,
                                                Math.round((day.total / maxDayTotal) * 100)
                                            );
                                            return (
                                                <tr
                                                    key={day.date}
                                                    className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                                >
                                                    <td className="whitespace-nowrap px-5 py-3">
                                                        <p className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                                            {formatShortDate(day.date)}
                                                        </p>
                                                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-[#E6F0FA] dark:bg-[#183152]">
                                                            <div
                                                                className="h-full rounded-full bg-[#1D5BB8]"
                                                                style={{ width: `${barWidth}%` }}
                                                            />
                                                        </div>
                                                    </td>
                                                    <td className="tabular-nums px-5 py-3 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                        {day.count}
                                                    </td>
                                                    <td className="tabular-nums whitespace-nowrap px-5 py-3 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                        {formatKsh(day.savings_total)}
                                                    </td>
                                                    <td className="tabular-nums whitespace-nowrap px-5 py-3 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                        {formatKsh(day.shares_total)}
                                                    </td>
                                                    <td className="tabular-nums whitespace-nowrap px-5 py-3 text-right font-semibold text-[#006D30] dark:text-emerald-400">
                                                        {formatKsh(day.total)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>
        </StaffLayout>
    );
}