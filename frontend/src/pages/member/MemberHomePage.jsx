import { Link } from "react-router-dom";
import {
    AlertCircle,
    Calendar,
    CreditCard,
    FileText,
    HelpCircle,
    Home,
    List,
    PiggyBank,
    PlusCircle,
    TrendingUp,
    Wallet,
} from "lucide-react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import MemberLayout from "../../components/MemberLayout";

const DAILY_CONTRIBUTIONS = [
    { day: "2", amount: 2000 },
    { day: "5", amount: 2500 },
    { day: "9", amount: 2000 },
    { day: "12", amount: 2000 },
    { day: "15", amount: 3000 },
    { day: "18", amount: 2000 },
    { day: "21", amount: 2500 },
    { day: "23", amount: 2500 },
    { day: "25", amount: 0 },
];

const SAVINGS_TREND = [
    { month: "Jul", balance: 391200 },
    { month: "Aug", balance: 408000 },
    { month: "Sep", balance: 425500 },
    { month: "Oct", balance: 446000 },
    { month: "Nov", balance: 466700 },
    { month: "Dec", balance: 485200 },
];

const SUMMARY_CARDS = [
    {
        label: "Savings Balance",
        value: "KSh 485,200",
        meta: "As of 25 Dec 2026, 10:42",
        icon: PiggyBank,
        to: "/member/savings",
    },
    {
        label: "Share Balance",
        value: "KSh 120,000",
        meta: "1,200 shares @ KSh 100",
        icon: Wallet,
        to: "/member/savings",
    },
    {
        label: "Contributions Today",
        value: "No contribution recorded today",
        meta: "Last checked 25 Dec 2026, 10:42",
        icon: Calendar,
        smallValue: true,
        to: "/member/savings",
    },
    {
        label: "Contributions This Month",
        value: "KSh 18,500",
        meta: "9 recorded entries in Dec 2026",
        metaClass: "text-[#006D30] dark:text-emerald-400",
        icon: TrendingUp,
        to: "/member/savings",
    },
    {
        label: "Active Loan Balance",
        value: "KSh 142,800",
        meta: "Facility LN-2025-0284",
        icon: CreditCard,
        to: "/member/loans/active",
    },
    {
        label: "Next Repayment",
        value: "KSh 14,500",
        meta: "Due 05 Jan 2027",
        metaClass: "text-[#9B4500] dark:text-amber-300",
        icon: Calendar,
        to: "/member/loans/active",
    },
];

const RECENT_TXNS = [
    { label: "Daily Savings Contribution", date: "23 Dec 2026", ref: "TXN-88412", amount: "+KSh 2,500", positive: true },
    { label: "Daily Savings Contribution", date: "21 Dec 2026", ref: "TXN-88190", amount: "+KSh 2,500", positive: true },
    { label: "Loan Repayment (LN-2025-0284)", date: "05 Dec 2026", ref: "TXN-86504", amount: "KSh 14,500", positive: false },
];

const NOTICES = [
    {
        title: "2026 Annual General Meeting (AGM) Notice",
        summary: "Scheduled for 18 Jan 2027 at Nairobi Charter Hall",
        date: "22 Dec",
    },
    {
        title: "Route 105 PSV Sticker & Insurance Renewal",
        summary: "Submit renewed certificates before 10 Jan 2027",
        date: "19 Dec",
    },
];

export default function MemberHomePage() {
    return (
        <MemberLayout
            title="Home"
            icon={Home}
            breadcrumbs={[{ label: "Member Home" }]}
            subtitle="Friday, 25 December 2026 · Member UTM-01042 (Route 105)"
        >
            <div className="space-y-5">
                {/* Greeting */}
                <div className="-mt-2">
                    <h2 className="text-xl font-bold text-[#0F294A] sm:text-2xl dark:text-white">
                        Hello, Grace Wanjiku
                    </h2>
                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                        Balances updated as of 25 Dec 2026, 10:42 (read-only posted records)
                    </p>
                </div>

                {/* Summary Cards */}
                <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                    {SUMMARY_CARDS.map((card) => {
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

                {/* Quick Actions (NO Deposit/Pay button!) */}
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
                        Transactions
                    </Link>
                    <Link
                        to="/member/help"
                        className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-3 text-xs font-semibold text-[#0F294A] hover:bg-[#EFF4FF] sm:text-sm dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-white"
                    >
                        <HelpCircle className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                        Contact SACCO
                    </Link>
                </section>

                {/* Charts Row */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-3 flex items-start justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Daily Contributions (KSh)
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Dec 2026 &middot; Recorded staff &amp; approved-channel entries
                                </p>
                            </div>
                            <span className="tabular-nums rounded-full bg-[#EFF4FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#002E6A] dark:bg-[#183152] dark:text-[#60A5FA]">
                                KSh 18,500
                            </span>
                        </div>
                        <div className="h-52 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={DAILY_CONTRIBUTIONS} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" strokeOpacity={0.6} />
                                    <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} />
                                    <YAxis axisLine={false} tickLine={false} tickFormatter={(v) => (v === 0 ? "0" : `${v / 1000}k`)} tick={{ fill: "#64748B", fontSize: 11 }} />
                                    <Tooltip formatter={(val) => [`KSh ${val.toLocaleString("en-KE")}`, "Contribution"]} />
                                    <Bar dataKey="amount" fill="#1D5BB8" radius={[4, 4, 0, 0]} maxBarSize={24} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-3 flex items-start justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Savings Balance Over Time (KSh)
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Jul – Dec 2026 monthly end snapshots
                                </p>
                            </div>
                            <span className="tabular-nums rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:bg-emerald-950/70 dark:text-emerald-300">
                                +KSh 94,000
                            </span>
                        </div>
                        <div className="h-52 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={SAVINGS_TREND} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" strokeOpacity={0.6} />
                                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} />
                                    <YAxis axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} tick={{ fill: "#64748B", fontSize: 11 }} />
                                    <Tooltip formatter={(val) => [`KSh ${val.toLocaleString("en-KE")}`, "Balance"]} />
                                    <Line type="monotone" dataKey="balance" stroke="#1D5BB8" strokeWidth={2.5} dot={{ r: 3.5, fill: "#0F294A" }} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </section>

                {/* Loan Status + Notices + Recent Transactions */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Loan Application Status
                            </h3>
                            <Link
                                to="/member/loans/applications"
                                className="text-xs font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                            >
                                View All
                            </Link>
                        </div>

                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-white/10 dark:bg-[#183152]">
                            <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                    APP-2026-0891 · Development Loan
                                </p>
                                <span className="shrink-0 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300">
                                    Under Review
                                </span>
                            </div>
                            <p className="tabular-nums mt-1 text-xs text-[#475569] dark:text-[#C8D6EE]">
                                KSh 450,000 · Submitted 23 Dec 2026
                            </p>
                            <p className="mt-1.5 text-xs font-medium text-[#1D5BB8] dark:text-[#60A5FA]">
                                Next step: Credit officer verification in progress
                            </p>
                        </div>

                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[#FEF3C7] p-3.5 text-xs text-[#331200] dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B4500]" />
                            <div>
                                <p className="font-semibold">Upcoming Repayment Reminder</p>
                                <p className="tabular-nums mt-0.5">
                                    KSh 14,500 for loan LN-2025-0284 is due on 05 Jan 2027.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Recent SACCO Notices
                                </h3>
                                <Link
                                    to="/member/notices"
                                    className="text-xs font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                >
                                    All Notices
                                </Link>
                            </div>
                            <ul className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {NOTICES.map((n) => (
                                    <li key={n.title} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1">
                                        <div>
                                            <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                {n.title}
                                            </p>
                                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {n.summary}
                                            </p>
                                        </div>
                                        <span className="shrink-0 text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                            {n.date}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Recent Recorded Transactions
                                </h3>
                                <Link
                                    to="/member/savings"
                                    className="text-xs font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                >
                                    Full History
                                </Link>
                            </div>
                            <ul className="divide-y divide-[#E2E8F0] text-xs sm:text-[13px] dark:divide-[#1E3A5F]">
                                {RECENT_TXNS.map((t) => (
                                    <li key={t.ref} className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1">
                                        <div>
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {t.label}
                                            </p>
                                            <p className="tabular-nums text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                {t.date} · Ref: {t.ref}
                                            </p>
                                        </div>
                                        <span
                                            className={`tabular-nums shrink-0 font-semibold ${t.positive
                                                    ? "text-[#006D30] dark:text-emerald-400"
                                                    : "text-[#0F294A] dark:text-white"
                                                }`}
                                        >
                                            {t.amount}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </section>
            </div>
        </MemberLayout>
    );
}