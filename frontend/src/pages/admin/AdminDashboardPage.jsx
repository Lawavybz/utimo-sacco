import { Link } from "react-router-dom";
import {
    AlertTriangle,
    ArrowRightLeft,
    BarChart3,
    ChevronRight,
    ClipboardCheck,
    FileSearch,
    Gavel,
    LayoutDashboard,
    Landmark,
    PiggyBank,
    UserCheck,
    UserPlus,
    Users,
    Wallet,
} from "lucide-react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import StaffLayout from "../../components/StaffLayout";

const KPI_CARDS = [
    {
        label: "Active Members",
        value: "1,284",
        meta: "+28 registered this month",
        metaClass: "text-[#006D30] dark:text-emerald-400",
        valueClass: "text-[#0F294A] dark:text-white",
        icon: Users,
        iconWrap: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]",
    },
    {
        label: "Total Savings & Shares",
        value: "KSh 142,850,400",
        meta: "+6.4% vs last quarter",
        metaClass: "text-[#006D30] dark:text-emerald-400",
        valueClass: "text-[#0F294A] dark:text-white",
        icon: PiggyBank,
        iconWrap: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]",
    },
    {
        label: "Outstanding Loans",
        value: "KSh 98,420,000",
        meta: "312 active loan facilities",
        metaClass: "text-[#475569] dark:text-[#95ACD4]",
        valueClass: "text-[#0F294A] dark:text-white",
        icon: Wallet,
        iconWrap: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]",
    },
    {
        label: "Overdue Loans",
        value: "KSh 4,185,600",
        meta: "9 accounts past due (4.25% PAR)",
        metaClass: "text-[#BF0715] dark:text-rose-400",
        valueClass: "text-[#BF0715] dark:text-rose-400",
        icon: AlertTriangle,
        iconWrap: "bg-[#FEE2E2] text-[#BF0715] dark:bg-rose-950/60 dark:text-rose-400",
    },
];

const PIPELINE_STATUS = [
    { label: "Pending Review", count: 12, percent: 14, barColor: "bg-[#9B4500]" },
    { label: "Under Appraisal", count: 7, percent: 8, barColor: "bg-[#006399]" },
    { label: "Awaiting Committee", count: 4, percent: 5, barColor: "bg-[#1D5BB8]" },
    { label: "Approved", count: 54, percent: 63, barColor: "bg-[#006D30]" },
    { label: "Declined", count: 9, percent: 10, barColor: "bg-[#BF0715]" },
];

const MONTHLY_TREND_DATA = [
    { month: "Jul", savings: 11.2, repayments: 9.4 },
    { month: "Aug", savings: 12.1, repayments: 9.8 },
    { month: "Sep", savings: 12.8, repayments: 10.6 },
    { month: "Oct", savings: 13.4, repayments: 11.1 },
    { month: "Nov", savings: 13.9, repayments: 11.8 },
    { month: "Dec", savings: 14.7, repayments: 12.4 },
];

const ATTENTION_QUEUES = [
    {
        title: "Pending Loan Applications & Committee",
        subtitle: "12 new reviews, 4 awaiting committee decision",
        to: "/admin/loans/applications",
        icon: Gavel,
        iconWrap: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]",
    },
    {
        title: "Overdue Repayments",
        subtitle: "9 accounts past due totaling KSh 4,185,600",
        to: "/admin/loans/overdue",
        icon: AlertTriangle,
        iconWrap: "bg-[#FEE2E2] text-[#BF0715] dark:bg-rose-950/60 dark:text-rose-400",
    },
    {
        title: "Membership Applications",
        subtitle: "5 applicants awaiting KYC verification",
        to: "/admin/members/applications",
        icon: UserCheck,
        iconWrap: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
    },
];

const QUICK_ACTIONS = [
    {
        title: "Register Member",
        subtitle: "Create new SACCO member profile",
        to: "/admin/members/register",
        icon: UserPlus,
    },
    {
        title: "Record Transaction",
        subtitle: "Post savings deposit or loan repayment",
        to: "/admin/transactions/new",
        icon: ArrowRightLeft,
    },
    {
        title: "Review Loan Applications",
        subtitle: "Inspect appraisals and risk estimates",
        to: "/admin/loans/applications",
        icon: ClipboardCheck,
    },
    {
        title: "Add Staff",
        subtitle: "Manage staff accounts and role limits",
        to: "/admin/staff/members",
        icon: Landmark,
    },
];

const RECENT_ACTIVITY = [
    {
        date: "25 Dec 2026, 10:42",
        activity: "Loan Appraisal Saved (KSh 450,000)",
        reference: "APP-2026-0891",
        member: "Grace Wanjiku Mwangi",
        link: "/admin/loans/appraisal",
        staff: "Samuel Kiprop",
        status: "Under Appraisal",
        statusClass:
            "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300",
    },
    {
        date: "25 Dec 2026, 09:18",
        activity: "Committee Recommendation Submitted",
        reference: "APP-2026-0887",
        member: "David Ochieng Otieno",
        link: "/admin/loans/committee",
        staff: "Samuel Kiprop",
        status: "Pending",
        statusClass:
            "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    },
    {
        date: "24 Dec 2026, 16:05",
        activity: "Monthly Savings Deposit (KSh 25,000)",
        reference: "UTM-01154",
        member: "Amina Hassan Mohamed",
        link: null,
        staff: "Mercy Akinyi",
        status: "Approved",
        statusClass:
            "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    },
    {
        date: "24 Dec 2026, 14:30",
        activity: "Arrears Reminder Dispatched (18 days)",
        reference: "LN-2025-0312",
        member: "Peter Kamau Njoroge",
        link: null,
        staff: "Beatrice Njeri",
        status: "Overdue",
        statusClass:
            "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    },
    {
        date: "23 Dec 2026, 11:12",
        activity: "Loan Application Declined",
        reference: "APP-2026-0879",
        member: "Johnstone Mutua Musyoka",
        link: null,
        staff: "Credit Committee",
        status: "Declined",
        statusClass:
            "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    },
];

function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

function CustomChartTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs shadow-md dark:border-[#1E3A5F] dark:bg-[#0F294A]">
            <p className="mb-1 font-semibold text-[#0F294A] dark:text-white">{label} 2026</p>
            {payload.map((entry) => (
                <p
                    key={entry.dataKey}
                    className="flex items-center justify-between gap-4 tabular-nums text-[#475569] dark:text-[#C8D6EE]"
                >
                    <span className="flex items-center gap-1.5">
                        <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: entry.color }}
                        />
                        {entry.name}
                    </span>
                    <span className="font-semibold text-[#0F294A] dark:text-white">
                        KSh {entry.value}M
                    </span>
                </p>
            ))}
        </div>
    );
}

export default function AdminDashboardPage() {
    const todayFormatted = new Date().toLocaleDateString("en-KE", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });

    const headerActions = (
        <>
            <Link
                to="/admin/reports/loans"
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1E3A5F]"
            >
                <BarChart3 className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                View Portfolio Report
            </Link>
            <Link
                to="/admin/loans/applications"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#004395] sm:text-sm"
            >
                <FileSearch className="h-4 w-4" />
                Review Loan Applications
            </Link>
        </>
    );

    return (
        <StaffLayout
            title="Admin Dashboard"
            icon={LayoutDashboard}
            breadcrumbs={[{ label: "Dashboard", path: "/admin/dashboard" }]}
            actions={null}
            headerActions={headerActions}
            subtitle={`${todayFormatted} — Portfolio and operational overview for Utimo SACCO`}
        >
            <div className="space-y-6">
                {/* Greeting Banner */}
                <div className="-mt-2">
                    <h2 className="text-xl font-semibold tracking-tight text-[#0F294A] sm:text-2xl dark:text-white">
                        {getGreeting()}, Beatrice
                    </h2>
                </div>

                {/* 1. Four KPI Cards */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {KPI_CARDS.map((card) => {
                        const Icon = card.icon;
                        return (
                            <div
                                key={card.label}
                                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-shadow hover:shadow-sm dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <p className="text-xs font-medium text-[#475569] sm:text-[13px] dark:text-[#95ACD4]">
                                        {card.label}
                                    </p>
                                    <div
                                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconWrap}`}
                                    >
                                        <Icon className="h-[18px] w-[18px]" />
                                    </div>
                                </div>

                                <div className="mt-4">
                                    <p
                                        className={`tabular-nums text-2xl font-bold leading-tight tracking-tight ${card.valueClass}`}
                                    >
                                        {card.value}
                                    </p>
                                    <p className={`mt-1.5 text-xs font-medium ${card.metaClass}`}>
                                        {card.meta}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </section>

                {/* 2. Loan Pipeline + Monthly Trend Chart */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Loan Application Status Pipeline */}
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-5 flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Loan Application Status
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Current quarter pipeline (86 applications)
                                </p>
                            </div>
                            <Link
                                to="/admin/loans/applications"
                                className="shrink-0 text-xs font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                            >
                                Open Queue
                            </Link>
                        </div>

                        <div className="space-y-4">
                            {PIPELINE_STATUS.map((item) => (
                                <div key={item.label} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs sm:text-[13px]">
                                        <span className="font-medium text-[#0F294A] dark:text-[#EBF1FF]">
                                            {item.label}
                                        </span>
                                        <span className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                            {item.count}{" "}
                                            <span className="font-normal text-[#475569] dark:text-[#95ACD4]">
                                                ({item.percent}%)
                                            </span>
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF4FF] dark:bg-[#183152]">
                                        <div
                                            className={`h-full rounded-full transition-all duration-500 ${item.barColor}`}
                                            style={{ width: `${item.percent}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Monthly Savings & Loan Repayment Trend */}
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Monthly Savings &amp; Loan Repayment Trend
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Jul – Dec 2026 (KSh Millions)
                                </p>
                            </div>
                            <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#C8D6EE]">
                                <span className="flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-sm bg-[#1D5BB8]" />
                                    Savings Deposits
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-sm bg-[#0F294A] dark:bg-[#60A5FA]" />
                                    Loan Repayments
                                </span>
                            </div>
                        </div>

                        <div className="h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={MONTHLY_TREND_DATA}
                                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                                    barGap={4}
                                >
                                    <CartesianGrid
                                        strokeDasharray="3 3"
                                        vertical={false}
                                        stroke="#E2E8F0"
                                        strokeOpacity={0.6}
                                    />
                                    <XAxis
                                        dataKey="month"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: "#64748B", fontSize: 12 }}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        tickFormatter={(v) => (v === 0 ? "0" : `${v}M`)}
                                        tick={{ fill: "#64748B", fontSize: 12 }}
                                    />
                                    <Tooltip
                                        content={<CustomChartTooltip />}
                                        cursor={{ fill: "rgba(29, 91, 184, 0.06)" }}
                                    />
                                    <Bar
                                        dataKey="savings"
                                        name="Savings Deposits"
                                        fill="#1D5BB8"
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={26}
                                    />
                                    <Bar
                                        dataKey="repayments"
                                        name="Loan Repayments"
                                        fill="#0F294A"
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={26}
                                    />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </section>

                {/* 3. Needs Attention + Quick Actions */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Needs Attention */}
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Needs Attention
                            </h3>
                            <span className="tabular-nums rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#9B4500] dark:bg-amber-950/70 dark:text-amber-300">
                                3 Queues
                            </span>
                        </div>

                        <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                            {ATTENTION_QUEUES.map((queue) => {
                                const Icon = queue.icon;
                                return (
                                    <Link
                                        key={queue.title}
                                        to={queue.to}
                                        className="group flex items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                                    >
                                        <div className="flex min-w-0 items-start gap-3">
                                            <div
                                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${queue.iconWrap}`}
                                            >
                                                <Icon className="h-[18px] w-[18px]" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-[#0F294A] transition-colors group-hover:text-[#1D5BB8] dark:text-white dark:group-hover:text-[#60A5FA]">
                                                    {queue.title}
                                                </p>
                                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {queue.subtitle}
                                                </p>
                                            </div>
                                        </div>
                                        <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D5BB8]" />
                                    </Link>
                                );
                            })}
                        </div>
                    </div>

                    {/* Quick Actions 2x2 Grid */}
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-4">
                            <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Quick Actions
                            </h3>
                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                Jump directly to common administrative tasks
                            </p>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {QUICK_ACTIONS.map((action) => {
                                const Icon = action.icon;
                                return (
                                    <Link
                                        key={action.title}
                                        to={action.to}
                                        className="group flex items-center gap-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-all hover:border-[#1D5BB8]/40 hover:bg-[#EFF4FF] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:hover:border-[#60A5FA]/40 dark:hover:bg-[#183152]"
                                    >
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1D5BB8] text-white shadow-xs transition-colors group-hover:bg-[#004395]">
                                            <Icon className="h-5 w-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                {action.title}
                                            </p>
                                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {action.subtitle}
                                            </p>
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* 4. Recent Activity Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="flex flex-col gap-2 border-b border-[#E2E8F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E3A5F]">
                        <div>
                            <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Recent Activity
                            </h3>
                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                Latest member, loan, and staff actions across the SACCO
                            </p>
                        </div>
                        <Link
                            to="/admin/settings/audit-log"
                            className="shrink-0 text-xs font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                        >
                            View Full Audit Log
                        </Link>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3">Date</th>
                                    <th className="px-5 py-3">Activity</th>
                                    <th className="px-5 py-3">Member / Loan Ref</th>
                                    <th className="px-5 py-3">Staff User</th>
                                    <th className="px-5 py-3">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {RECENT_ACTIVITY.map((row) => (
                                    <tr
                                        key={`${row.reference}-${row.date}`}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-3.5 text-[#475569] dark:text-[#95ACD4]">
                                            {row.date}
                                        </td>
                                        <td className="px-5 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                            {row.activity}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {row.link ? (
                                                <Link
                                                    to={row.link}
                                                    className="font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                >
                                                    <span className="tabular-nums">{row.reference}</span>{" "}
                                                    &middot; {row.member}
                                                </Link>
                                            ) : (
                                                <span className="text-[#475569] dark:text-[#C8D6EE]">
                                                    <span className="tabular-nums">{row.reference}</span>{" "}
                                                    &middot; {row.member}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5 text-[#475569] dark:text-[#C8D6EE]">
                                            {row.staff}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${row.statusClass}`}
                                            >
                                                {row.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}