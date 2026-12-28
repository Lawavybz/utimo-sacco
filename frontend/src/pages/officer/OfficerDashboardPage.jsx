import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Briefcase,
    ClipboardList,
    FileEdit,
    Hourglass,
    LayoutGrid,
    MailOpen,
    Send,
} from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest, getDisplayUser } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

function formatToday() {
    return new Date().toLocaleDateString("en-KE", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

function formatUpdated(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}

function formatStatusLabel(status) {
    const map = {
        DRAFT: "Draft",
        SUBMITTED: "Submitted",
        PENDING_REVIEW: "Pending Review",
        UNDER_REVIEW: "Under Review",
        MORE_INFO_NEEDED: "More Info Needed",
        APPRAISAL_DRAFT: "Appraisal Draft",
        AWAITING_COMMITTEE: "Awaiting Committee",
        RETURNED_FOR_APPRAISAL: "Returned for Appraisal",
        APPROVED: "Approved",
        ADJUSTED: "Adjusted",
        DECLINED: "Declined",
        WITHDRAWN: "Withdrawn",
        CLOSED: "Closed",
    };
    return map[status] || status || "—";
}

function statusBadgeStyle(status) {
    switch (status) {
        case "UNDER_REVIEW":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        case "MORE_INFO_NEEDED":
        case "RETURNED_FOR_APPRAISAL":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "APPRAISAL_DRAFT":
            return "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-300";
        case "AWAITING_COMMITTEE":
        case "APPROVED":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "DECLINED":
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

function getNextAction(app) {
    const ref = app.application_number || app.loan_application_id;
    switch (app.status) {
        case "UNDER_REVIEW":
            return { label: "Complete Appraisal", to: `/officer/applications/${ref}` };
        case "MORE_INFO_NEEDED":
            return { label: "Verify Document", to: `/officer/applications/${ref}` };
        case "APPRAISAL_DRAFT":
            return { label: "Resume Draft", to: `/officer/applications/${ref}/appraisal` };
        case "RETURNED_FOR_APPRAISAL":
            return { label: "Revise Appraisal", to: `/officer/applications/${ref}/appraisal` };
        case "SUBMITTED":
        case "PENDING_REVIEW":
            return { label: "Open Review", to: `/officer/applications/${ref}` };
        case "AWAITING_COMMITTEE":
        case "APPROVED":
        case "DECLINED":
        case "CLOSED":
            return { label: "View History", to: `/officer/applications/${ref}/history` };
        default:
            return { label: "Open", to: `/officer/applications/${ref}` };
    }
}

export default function OfficerDashboardPage() {
    const toast = useToast();
    const user = useMemo(() => getDisplayUser({ name: "Credit Officer" }), []);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [dashboard, setDashboard] = useState({
        counts: {
            queue: 0,
            more_info_needed: 0,
            awaiting_committee: 0,
            active_loans: 0,
            arrears: 0,
            risk_alerts: 0,
            unread_notifications: 0,
            by_status: {},
        },
        recent_applications: [],
    });

    const fetchDashboard = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/officer/dashboard");
            setDashboard({
                counts: {
                    queue: data?.counts?.queue ?? 0,
                    more_info_needed: data?.counts?.more_info_needed ?? 0,
                    awaiting_committee: data?.counts?.awaiting_committee ?? 0,
                    active_loans: data?.counts?.active_loans ?? 0,
                    arrears: data?.counts?.arrears ?? 0,
                    risk_alerts: data?.counts?.risk_alerts ?? 0,
                    unread_notifications: data?.counts?.unread_notifications ?? 0,
                    by_status: data?.counts?.by_status ?? {},
                },
                recent_applications: Array.isArray(data?.recent_applications)
                    ? data.recent_applications
                    : [],
            });
        } catch (err) {
            const msg = err?.message || "Failed to load credit officer dashboard.";
            setError(msg);
            toast.error("Dashboard load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchDashboard();
    }, [fetchDashboard]);

    const counts = dashboard.counts;
    const byStatus = counts.by_status || {};
    const awaitingReviewCount =
        (byStatus.SUBMITTED || 0) +
        (byStatus.PENDING_REVIEW || 0) +
        (byStatus.UNDER_REVIEW || 0);
    const appraisalDraftCount = byStatus.APPRAISAL_DRAFT || 0;

    const kpiCards = useMemo(
        () => [
            {
                label: "Applications Assigned",
                value: String(counts.queue),
                sub: "Active in your queue",
                subClass: "text-slate-500 dark:text-slate-400",
                icon: Briefcase,
            },
            {
                label: "Awaiting Review",
                value: String(awaitingReviewCount),
                sub: "Ready for appraisal",
                subClass: "text-[#1D5BB8] dark:text-blue-400 font-semibold",
                icon: ClipboardList,
            },
            {
                label: "Waiting for Member Info",
                value: String(counts.more_info_needed),
                sub:
                    counts.more_info_needed > 0
                        ? `${counts.more_info_needed} pending member response`
                        : "No pending responses",
                subClass: "text-[#9B4500] dark:text-amber-400 font-semibold",
                icon: Hourglass,
            },
            {
                label: "Appraisal Drafts",
                value: String(appraisalDraftCount),
                sub: "In-progress write-ups",
                subClass: "text-slate-500 dark:text-slate-400",
                icon: FileEdit,
            },
            {
                label: "Awaiting Committee",
                value: String(counts.awaiting_committee),
                sub: "Submitted for decision",
                subClass: "text-[#006D30] dark:text-green-400 font-semibold",
                icon: Send,
            },
        ],
        [
            counts.queue,
            counts.more_info_needed,
            counts.awaiting_committee,
            awaitingReviewCount,
            appraisalDraftCount,
        ]
    );

    const needsAttentionItems = useMemo(() => {
        const items = [];
        dashboard.recent_applications.forEach((app) => {
            const ref = app.application_number || String(app.loan_application_id);
            const amount = Number(app.requested_amount || 0).toLocaleString();
            const memberLabel = `${app.member_name || "Member"}${app.member_number ? ` (${app.member_number})` : ""
                }`;

            if (app.status === "MORE_INFO_NEEDED") {
                items.push({
                    ref,
                    badge: "More Info Needed",
                    badgeStyle:
                        "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
                    description: `${memberLabel} — review uploaded documents or follow up on requested info.`,
                    actionLabel: "Review",
                    to: `/officer/applications/${ref}`,
                });
            } else if (app.status === "RETURNED_FOR_APPRAISAL") {
                items.push({
                    ref,
                    badge: "Returned",
                    badgeStyle:
                        "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
                    description: `${memberLabel} — returned by committee for appraisal revision.`,
                    actionLabel: "Revise",
                    to: `/officer/applications/${ref}/appraisal`,
                });
            } else if (app.status === "UNDER_REVIEW") {
                items.push({
                    ref,
                    badge: "In Review",
                    badgeStyle:
                        "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
                    description: `${app.product_name || "Loan"} (KSh ${amount}) ready to complete appraisal.`,
                    actionLabel: "Appraise",
                    to: `/officer/applications/${ref}`,
                });
            } else if (
                app.status === "SUBMITTED" ||
                app.status === "PENDING_REVIEW"
            ) {
                items.push({
                    ref,
                    badge: "New Submission",
                    badgeStyle:
                        "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
                    description: `${memberLabel} submitted ${app.product_name || "loan"} for KSh ${amount}.`,
                    actionLabel: "Open",
                    to: `/officer/applications/${ref}`,
                });
            }
        });
        return items.slice(0, 5);
    }, [dashboard.recent_applications]);

    const firstMoreInfoApp = useMemo(
        () =>
            dashboard.recent_applications.find(
                (app) => app.status === "MORE_INFO_NEEDED"
            ),
        [dashboard.recent_applications]
    );

    const reviewResponseLink = firstMoreInfoApp
        ? `/officer/applications/${firstMoreInfoApp.application_number ||
        firstMoreInfoApp.loan_application_id
        }`
        : "/officer/queue";

    return (
        <OfficerLayout
            title="Credit Dashboard"
            icon={LayoutGrid}
            breadcrumbs={[{ label: "Credit Dashboard", path: "/officer" }]}
        >
            <div className="space-y-6">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load dashboard"
                        message={error}
                        onRetry={fetchDashboard}
                    />
                )}

                {/* Greeting Banner */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-bold text-[#0F294A] dark:text-white tracking-tight">
                            {getGreeting()}, {user.name}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                            {formatToday()} · Assigned Desk: Credit Officer Portal
                            {user.staff_code ? ` (${user.staff_code})` : ""}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                        <Link
                            to="/officer/queue"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                        >
                            <ClipboardList className="h-4 w-4" />
                            Open Appraisal Queue
                        </Link>
                        <Link
                            to={reviewResponseLink}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0F294A] dark:text-white transition-colors"
                        >
                            <MailOpen className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                            Review Member Response
                        </Link>
                    </div>
                </div>

                {/* 5 KPI Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    {kpiCards.map((card) => {
                        const Icon = card.icon;
                        return (
                            <div
                                key={card.label}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-col justify-between"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug">
                                        {card.label}
                                    </span>
                                    <Icon className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                </div>
                                <p className="mt-3 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                    {loading ? "—" : card.value}
                                </p>
                                <p className={`mt-1 text-[11px] ${card.subClass}`}>
                                    {card.sub}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {/* Needs Attention + Recent Activity */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Needs Attention */}
                    <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Needs Attention
                            </h3>
                            <span className="rounded-full bg-[#FEF3C7] dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#9B4500] dark:text-amber-300">
                                {needsAttentionItems.length}{" "}
                                {needsAttentionItems.length === 1 ? "Item" : "Items"}
                            </span>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {loading ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    Loading attention items...
                                </p>
                            ) : needsAttentionItems.length === 0 ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    All caught up — no items need immediate attention.
                                </p>
                            ) : (
                                needsAttentionItems.map((item) => (
                                    <div
                                        key={`${item.ref}-${item.badge}`}
                                        className="py-3 first:pt-1 last:pb-0"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                    {item.ref}
                                                </span>
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${item.badgeStyle}`}
                                                >
                                                    {item.badge}
                                                </span>
                                            </div>
                                            <Link
                                                to={item.to}
                                                className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline shrink-0"
                                            >
                                                {item.actionLabel}
                                            </Link>
                                        </div>
                                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                            {item.description}
                                        </p>
                                    </div>
                                ))
                            )}
                        </div>
                    </section>

                    {/* Recent Application Activity */}
                    <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Recent Application Activity
                            </h3>
                            <Link
                                to="/officer/queue"
                                className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                            >
                                View full queue
                            </Link>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-left text-xs">
                                <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">Reference</th>
                                        <th className="px-4 py-3 font-semibold">Member</th>
                                        <th className="px-4 py-3 font-semibold text-right">Amount</th>
                                        <th className="px-4 py-3 font-semibold">Status</th>
                                        <th className="px-4 py-3 font-semibold">Updated</th>
                                        <th className="px-4 py-3 font-semibold">Next Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loading ? (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                                            >
                                                Loading recent applications...
                                            </td>
                                        </tr>
                                    ) : dashboard.recent_applications.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                                            >
                                                No recent application activity yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        dashboard.recent_applications.map((row) => {
                                            const ref =
                                                row.application_number ||
                                                String(row.loan_application_id);
                                            const next = getNextAction(row);
                                            return (
                                                <tr
                                                    key={ref}
                                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                                >
                                                    <td className="px-4 py-3 font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                        {ref}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <p className="font-medium text-[#0F294A] dark:text-white">
                                                            {row.member_name || "—"}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                                            {row.member_number || "—"}
                                                        </p>
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                        KSh {Number(row.requested_amount || 0).toLocaleString()}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span
                                                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${statusBadgeStyle(
                                                                row.status
                                                            )}`}
                                                        >
                                                            {formatStatusLabel(row.status)}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                                                        {formatUpdated(row.updated_at)}
                                                    </td>
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        <Link
                                                            to={next.to}
                                                            className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                                        >
                                                            {next.label}
                                                        </Link>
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
        </OfficerLayout>
    );
}