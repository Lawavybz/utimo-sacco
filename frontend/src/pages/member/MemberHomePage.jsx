import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle,
    Bus,
    Calendar,
    CreditCard,
    FileText,
    HelpCircle,
    Home,
    List,
    Loader2,
    PiggyBank,
    PlusCircle,
    RefreshCw,
    TrendingUp,
    Wallet,
} from "lucide-react";
import MemberLayout from "../../components/MemberLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";

function formatKES(amount) {
    const num = Number(amount || 0);
    return `KSh ${num.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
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

function formatFullDate(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-KE", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

function humanizeLabel(value) {
    if (!value) return "—";
    return String(value)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

const DUE_STATUS_BADGE = {
    PAID: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/70 dark:text-emerald-300",
    PARTIALLY_PAID: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/70 dark:text-amber-300",
    DUE: "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/70 dark:text-red-300",
    WAIVED: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/70 dark:text-sky-300",
    EXEMPT: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/70 dark:text-sky-300",
    NO_DUE_RECORDED: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-[#C8D6EE]",
};

export default function MemberHomePage() {
    const [summary, setSummary] = useState(null);
    const [recentTxns, setRecentTxns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadHomeData = async () => {
        setLoading(true);
        setError("");
        try {
            const [summaryRes, stmtRes] = await Promise.all([
                apiRequest("/api/members/me/summary"),
                apiRequest("/api/members/me/statements?limit=5"),
            ]);
            setSummary(summaryRes);
            setRecentTxns(stmtRes.items || []);
        } catch (err) {
            setError(err.message || "Could not load your member dashboard.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadHomeData();
    }, []);

    const member = summary?.member;
    const balances = summary?.balances || {
        normal_savings: 0,
        share_capital: 0,
        total_deposits: 0,
    };
    const loans = summary?.loans || {
        active_loan_count: 0,
        total_outstanding_principal: 0,
    };
    const todayInfo = summary?.today_contributions || {
        vehicle_count: 0,
        expected_total: 0,
        paid_total: 0,
        waived_vehicle_count: 0,
        has_contribution_today: false,
        message: "No contribution recorded today.",
    };
    const vehicles = summary?.vehicles || [];

    const subtitle = summary
        ? `${formatFullDate(summary.as_of_date)} · Member ${member?.member_number || ""}${member?.branch?.branch_name ? ` (${member.branch.branch_name})` : ""}`
        : "Loading your membership overview...";

    const summaryCards = [
        {
            label: "Normal Savings Balance",
            value: formatKES(balances.normal_savings),
            meta: `Posted ledger balance as of ${formatDate(summary?.as_of_date)}`,
            icon: PiggyBank,
            to: "/member/savings",
        },
        {
            label: "Share Capital",
            value: formatKES(balances.share_capital),
            meta: "Read-only posted share capital balance",
            icon: Wallet,
            to: "/member/savings",
        },
        {
            label: "Contributions Today",
            value: todayInfo.has_contribution_today
                ? formatKES(todayInfo.paid_total)
                : todayInfo.message,
            meta:
                todayInfo.vehicle_count > 0
                    ? `Expected: ${formatKES(todayInfo.expected_total)} across ${todayInfo.vehicle_count} vehicle${todayInfo.vehicle_count === 1 ? "" : "s"}${todayInfo.waived_vehicle_count > 0 ? ` · ${todayInfo.waived_vehicle_count} waived` : ""}`
                    : "No active vehicle linked yet",
            metaClass: todayInfo.has_contribution_today
                ? "text-[#006D30] dark:text-emerald-400"
                : todayInfo.waived_vehicle_count > 0
                    ? "text-[#006399] dark:text-sky-300"
                    : "text-[#9B4500] dark:text-amber-300",
            icon: Calendar,
            smallValue: !todayInfo.has_contribution_today,
            to: "/member/savings",
        },
        {
            label: "Total Deposits",
            value: formatKES(balances.total_deposits),
            meta: "Combined posted savings & share capital",
            icon: TrendingUp,
            to: "/member/savings",
        },
        {
            label: "Active Loan Principal",
            value: formatKES(loans.total_outstanding_principal),
            meta:
                loans.active_loan_count > 0
                    ? `${loans.active_loan_count} active facilit${loans.active_loan_count === 1 ? "y" : "ies"}`
                    : "No active loan facility",
            icon: CreditCard,
            to: "/member/loans/active",
        },
        {
            label: "Unread SACCO Notices",
            value: String(summary?.unread_notices_count ?? 0),
            meta: "Announcements & route alerts",
            icon: AlertCircle,
            to: "/member/notices",
        },
    ];

    return (
        <MemberLayout
            title="Home"
            icon={Home}
            breadcrumbs={[{ label: "Member Home" }]}
            subtitle={subtitle}
            headerActions={
                <button
                    type="button"
                    onClick={loadHomeData}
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
                        title="Unable to Load Dashboard"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {loading && !summary ? (
                    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-8 text-center dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <Loader2 className="h-6 w-6 animate-spin text-[#1D5BB8]" />
                        <p className="mt-2 text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                            Loading your live SACCO records...
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Greeting */}
                        <div className="-mt-2">
                            <h2 className="text-xl font-bold text-[#0F294A] sm:text-2xl dark:text-white">
                                Hello, {member?.first_name || member?.full_name || "Member"}
                            </h2>
                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                Read-only posted balances as of {formatDate(summary?.as_of_date)}. Deposits and loan repayments are posted by SACCO finance staff or approved channels.
                            </p>
                        </div>

                        {/* Summary Cards */}
                        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                            {summaryCards.map((card) => {
                                const Icon = card.icon;
                                return (
                                    <Link
                                        key={card.label}
                                        to={card.to}
                                        className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition-all hover:border-[#1D5BB8]/40 dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                                {card.label}
                                            </p>
                                            <Icon className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                        </div>
                                        <p
                                            className={`tabular-nums mt-2 font-bold text-[#0F294A] dark:text-white ${card.smallValue ? "text-base" : "text-xl sm:text-2xl"
                                                }`}
                                        >
                                            {card.value}
                                        </p>
                                        <p
                                            className={`mt-1 text-xs font-medium ${card.metaClass || "text-[#475569] dark:text-[#95ACD4]"
                                                }`}
                                        >
                                            {card.meta}
                                        </p>
                                    </Link>
                                );
                            })}
                        </section>

                        {/* Quick Actions (Read-only for payments: NO Deposit/Pay button) */}
                        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Link
                                to="/member/loans/apply"
                                className="flex items-center justify-center gap-2 rounded-xl bg-[#1D5BB8] px-3 py-3 text-xs font-semibold text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                            >
                                <PlusCircle className="h-4 w-4" />
                                Apply for a Loan
                            </Link>
                            <Link
                                to="/member/statements"
                                className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-3 text-xs font-semibold text-[#0F294A] hover:bg-[#EFF4FF] sm:text-sm dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-white"
                            >
                                <FileText className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                View Statement
                            </Link>
                            <Link
                                to="/member/savings"
                                className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-3 text-xs font-semibold text-[#0F294A] hover:bg-[#EFF4FF] sm:text-sm dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-white"
                            >
                                <List className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                Savings &amp; Dues
                            </Link>
                            <Link
                                to="/member/help"
                                className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-3 text-xs font-semibold text-[#0F294A] hover:bg-[#EFF4FF] sm:text-sm dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-white"
                            >
                                <HelpCircle className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                Contact SACCO
                            </Link>
                        </section>

                        {/* Per-Vehicle Today's Contribution Fleet Panel */}
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="mb-3 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Bus className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                    <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                        Linked Vehicles &amp; Today&apos;s Contribution ({vehicles.length})
                                    </h3>
                                </div>
                                <Link
                                    to="/member/profile"
                                    className="text-xs font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                >
                                    View Fleet
                                </Link>
                            </div>

                            {vehicles.length === 0 ? (
                                <p className="rounded-lg bg-[#F8FAFC] p-4 text-xs text-[#475569] dark:bg-[#183152] dark:text-[#95ACD4]">
                                    No vehicles are currently linked to your member record. Contact the SACCO office if this looks incorrect.
                                </p>
                            ) : (
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    {vehicles.map((v) => {
                                        const contrib = v.today_contribution;
                                        const badgeStyle =
                                            DUE_STATUS_BADGE[contrib?.status] ||
                                            DUE_STATUS_BADGE.NO_DUE_RECORDED;
                                        return (
                                            <div
                                                key={v.vehicle_id}
                                                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-white/10 dark:bg-[#183152]"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <p className="tabular-nums text-sm font-bold text-[#0F294A] dark:text-white">
                                                            {v.registration_number}
                                                        </p>
                                                        <p className="text-xs text-[#475569] dark:text-[#C8D6EE]">
                                                            {[v.make, v.model].filter(Boolean).join(" ") || "Matatu"} ({v.seating_capacity}-seater) · {humanizeLabel(v.relationship_type)}
                                                        </p>
                                                        <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                            {v.route?.route_name || "Route unassigned"} · Daily rate: {formatKES(v.daily_rate)}
                                                        </p>
                                                    </div>
                                                    <span
                                                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                                                    >
                                                        {contrib?.status === "NO_DUE_RECORDED"
                                                            ? "Not Recorded"
                                                            : humanizeLabel(contrib?.status)}
                                                    </span>
                                                </div>

                                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs dark:border-white/10">
                                                    <span className="tabular-nums text-[#475569] dark:text-[#C8D6EE]">
                                                        Expected: <strong className="text-[#0F294A] dark:text-white">{formatKES(contrib?.expected_amount)}</strong>
                                                    </span>
                                                    <span className="tabular-nums text-[#475569] dark:text-[#C8D6EE]">
                                                        Paid today: <strong className="text-[#006D30] dark:text-emerald-400">{formatKES(contrib?.amount_paid)}</strong>
                                                    </span>
                                                </div>

                                                {contrib?.waiver_reason && (
                                                    <p className="mt-2 rounded-lg bg-[#E0F2FE] px-2.5 py-1.5 text-[11px] font-medium text-[#006399] dark:bg-sky-950/60 dark:text-sky-300">
                                                        Waiver: {humanizeLabel(contrib.waiver_reason)}
                                                        {contrib.waiver_note ? ` — ${contrib.waiver_note}` : ""}
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>

                        {/* Recent Recorded Transactions */}
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Recent Posted Transactions
                                </h3>
                                <Link
                                    to="/member/statements"
                                    className="text-xs font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                >
                                    Full Statement
                                </Link>
                            </div>

                            {recentTxns.length === 0 ? (
                                <p className="rounded-lg bg-[#F8FAFC] p-4 text-xs text-[#475569] dark:bg-[#183152] dark:text-[#95ACD4]">
                                    No posted transactions found for your account yet.
                                </p>
                            ) : (
                                <ul className="divide-y divide-[#E2E8F0] text-xs sm:text-[13px] dark:divide-[#1E3A5F]">
                                    {recentTxns.map((t) => {
                                        const isPositive = [
                                            "CONTRIBUTION",
                                            "SHARE_PURCHASE",
                                            "DIVIDEND",
                                        ].includes(t.transaction_type);
                                        return (
                                            <li
                                                key={t.financial_transaction_id}
                                                className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                                            >
                                                <div>
                                                    <p className="font-semibold text-[#0F294A] dark:text-white">
                                                        {t.description || humanizeLabel(t.transaction_type)}
                                                    </p>
                                                    <p className="tabular-nums text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                        {formatDate(t.transaction_date)} · Ref: {t.transaction_number}
                                                        {t.vehicle_registration ? ` · ${t.vehicle_registration}` : ""}
                                                    </p>
                                                </div>
                                                <span
                                                    className={`tabular-nums shrink-0 font-semibold ${isPositive
                                                        ? "text-[#006D30] dark:text-emerald-400"
                                                        : "text-[#0F294A] dark:text-white"
                                                        }`}
                                                >
                                                    {isPositive ? "+" : ""}
                                                    {formatKES(t.amount)}
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>
                    </>
                )}
            </div>
        </MemberLayout>
    );
}