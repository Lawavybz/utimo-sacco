import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Gavel, LayoutGrid, RefreshCw, Undo2 } from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest, getDisplayUser, getStoredUser } from "../../api/client";

function getGreeting() {
    const hour = Number(
        new Intl.DateTimeFormat("en-KE", {
            timeZone: "Africa/Nairobi",
            hour: "numeric",
            hour12: false,
        }).format(new Date())
    );
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

function formatFullDate() {
    return new Intl.DateTimeFormat("en-KE", {
        timeZone: "Africa/Nairobi",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(new Date());
}

function formatSittingPeriod() {
    return new Intl.DateTimeFormat("en-KE", {
        timeZone: "Africa/Nairobi",
        month: "long",
        year: "numeric",
    }).format(new Date());
}

function formatShortDate(value) {
    if (!value) return "—";
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-KE", {
        timeZone: "Africa/Nairobi",
        day: "2-digit",
        month: "short",
        year: "numeric",
    }).format(dt);
}

function formatRecommendationBadge(recommendation, recommendedAmount) {
    const rec = String(recommendation || "").toUpperCase();
    if (rec === "RECOMMEND_APPROVAL") {
        return {
            label: "Recommend Approval",
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        };
    }
    if (rec === "RECOMMEND_ADJUSTMENT") {
        const amtLabel =
            recommendedAmount != null
                ? ` (${Math.round(Number(recommendedAmount) / 1000).toLocaleString()}k)`
                : "";
        return {
            label: `Recommend Adjust${amtLabel}`,
            className:
                "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
        };
    }
    if (rec === "RECOMMEND_DECLINE") {
        return {
            label: "Recommend Decline",
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        };
    }
    if (rec === "RETURN_FOR_INFORMATION") {
        return {
            label: "Return for Info",
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    return {
        label: "Pending Appraisal",
        className:
            "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    };
}

function formatRiskBadge(riskTier, defaultProbability) {
    const tier = String(riskTier || "").toUpperCase();
    const pd =
        defaultProbability != null
            ? ` · ${(Number(defaultProbability) * 100).toFixed(1)}%`
            : "";

    if (tier === "LOW") {
        return {
            label: `Low${pd}`,
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        };
    }
    if (tier === "MEDIUM") {
        return {
            label: `Moderate${pd}`,
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    if (tier === "HIGH") {
        return {
            label: `High${pd}`,
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        };
    }
    if (defaultProbability != null) {
        return {
            label: `Unclassified${pd}`,
            className:
                "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
        };
    }
    return {
        label: "Not Run",
        className:
            "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
    };
}

function formatDecisionBadge(outcome) {
    const val = String(outcome || "").toUpperCase();
    if (val === "APPROVED") {
        return {
            label: "Approved",
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        };
    }
    if (val === "ADJUSTED") {
        return {
            label: "Adjusted",
            className:
                "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
        };
    }
    if (val === "DECLINED") {
        return {
            label: "Declined",
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        };
    }
    if (val === "RETURNED_FOR_CLARIFICATION") {
        return {
            label: "Returned",
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    return {
        label: val || "Recorded",
        className:
            "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    };
}

function formatDecisionNote(d) {
    const dateText = formatShortDate(d.recorded_at);
    if (d.outcome === "APPROVED") {
        const amt =
            d.approved_amount != null
                ? `KSh ${Number(d.approved_amount).toLocaleString()}`
                : "Approved amount";
        return `Approved ${amt} · ${dateText}`;
    }
    if (d.outcome === "ADJUSTED") {
        const amt =
            d.approved_amount != null
                ? `KSh ${Number(d.approved_amount).toLocaleString()}`
                : "adjusted terms";
        return `Adjusted to ${amt} · ${dateText}`;
    }
    if (d.outcome === "DECLINED") {
        return `Application declined · ${dateText}`;
    }
    if (d.outcome === "RETURNED_FOR_CLARIFICATION") {
        return `Returned for officer clarification · ${dateText}`;
    }
    return `Decision recorded · ${dateText}`;
}

export default function CommitteeDashboardPage() {
    const displayUser = getDisplayUser({
        name: "Committee Member",
        role: "Credit Committee",
        initials: "CC",
    });
    const storedUser = getStoredUser() || {};
    const staffNumber = storedUser.staff_number || storedUser.staff_code || "";

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [counts, setCounts] = useState({
        ready: 0,
        returned: 0,
        decided: 0,
        high_risk_waiting: 0,
        unread_notifications: 0,
    });
    const [readyCases, setReadyCases] = useState([]);
    const [recentDecisions, setRecentDecisions] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);

    const loadDashboard = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [dashData, notifData] = await Promise.all([
                apiRequest("/api/committee/dashboard"),
                apiRequest("/api/committee/notifications"),
            ]);

            const c = dashData?.counts || {};
            setCounts({
                ready: Number(c.ready || 0),
                returned: Number(c.returned || 0),
                decided: Number(c.decided || 0),
                high_risk_waiting: Number(c.high_risk_waiting || 0),
                unread_notifications: Number(c.unread_notifications || 0),
            });
            setReadyCases(Array.isArray(dashData?.ready_cases) ? dashData.ready_cases : []);
            setRecentDecisions(
                Array.isArray(dashData?.recent_decisions) ? dashData.recent_decisions : []
            );

            const notifItems = Array.isArray(notifData?.items) ? notifData.items : [];
            setNotifications(notifItems.slice(0, 4));
            setUnreadCount(Number(notifData?.unread_count ?? c.unread_notifications ?? 0));
        } catch (err) {
            setError(err?.message || "Failed to load Committee Dashboard data.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const handleRefresh = async () => {
        await loadDashboard();
        window.dispatchEvent(new Event("utimo:committee-counts-updated"));
    };

    const kpiCards = [
        {
            label: "Applications Awaiting Review",
            value: loading ? "—" : String(counts.ready),
            sub:
                counts.high_risk_waiting > 0
                    ? `${counts.high_risk_waiting} flagged high risk`
                    : "Appraisals submitted for final decision",
            subClass:
                counts.high_risk_waiting > 0
                    ? "text-[#BF0715] dark:text-red-400 font-semibold"
                    : "text-slate-500 dark:text-slate-400",
            icon: Gavel,
        },
        {
            label: "Returned for Clarification",
            value: loading ? "—" : String(counts.returned),
            sub: "Awaiting officer follow-up",
            subClass: "text-[#1D5BB8] dark:text-blue-400 font-semibold",
            icon: Undo2,
        },
        {
            label: "Decisions Recorded This Period",
            value: loading ? "—" : String(counts.decided),
            sub: `${formatSittingPeriod()} sitting`,
            subClass: "text-[#006D30] dark:text-green-400 font-semibold",
            icon: CheckCircle2,
        },
    ];

    return (
        <CommitteeLayout
            title="Committee Dashboard"
            icon={LayoutGrid}
            breadcrumbs={[{ label: "Committee Dashboard", path: "/committee" }]}
        >
            <div className="space-y-6">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load committee dashboard"
                        message={error}
                        onRetry={handleRefresh}
                    />
                )}

                {/* Greeting */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-bold text-[#0F294A] dark:text-white tracking-tight">
                            {getGreeting()}, {displayUser.name}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                            {formatFullDate()} · Credit Committee Sitting Desk
                            {staffNumber ? ` (${staffNumber})` : ""}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleRefresh}
                            disabled={loading}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#0F294A] dark:text-white transition-colors disabled:opacity-60"
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                        <Link
                            to="/committee/queue"
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                        >
                            <Gavel className="h-4 w-4" />
                            Open Decision Queue
                        </Link>
                    </div>
                </div>

                {/* 3 KPI Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {kpiCards.map((card) => {
                        const Icon = card.icon;
                        return (
                            <div
                                key={card.label}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                        {card.label}
                                    </span>
                                    <Icon className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                </div>
                                <p className="mt-2.5 text-3xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                    {card.value}
                                </p>
                                <p className={`mt-1 text-xs ${card.subClass}`}>{card.sub}</p>
                            </div>
                        );
                    })}
                </div>

                {/* Next to Review Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Next to Review
                        </h3>
                        <Link
                            to="/committee/queue"
                            className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                        >
                            View all
                        </Link>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Application Ref</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold text-right">Requested</th>
                                    <th className="px-4 py-3 font-semibold">Officer Recommendation</th>
                                    <th className="px-4 py-3 font-semibold">Risk Assessment</th>
                                    <th className="px-4 py-3 font-semibold">Submitted</th>
                                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                                        >
                                            Loading applications awaiting review...
                                        </td>
                                    </tr>
                                ) : readyCases.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                                        >
                                            No loan applications are currently awaiting committee review.
                                        </td>
                                    </tr>
                                ) : (
                                    readyCases.map((row, index) => {
                                        const recBadge = formatRecommendationBadge(
                                            row.recommendation,
                                            row.recommended_amount
                                        );
                                        const riskBadge = formatRiskBadge(
                                            row.risk_tier,
                                            row.default_probability
                                        );
                                        const isPrimary = index === 0;
                                        return (
                                            <tr
                                                key={row.application_number}
                                                className="hover:bg-slate-50 dark:hover:bg-slate-800/30"
                                            >
                                                <td className="px-4 py-3 font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400 whitespace-nowrap">
                                                    <Link
                                                        to={`/committee/cases/${row.application_number}`}
                                                        className="hover:underline"
                                                    >
                                                        {row.application_number}
                                                    </Link>
                                                </td>
                                                <td className="px-4 py-3 font-medium text-[#0F294A] dark:text-white">
                                                    {row.member_name} ({row.member_number})
                                                </td>
                                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                    KSh {Number(row.requested_amount || 0).toLocaleString()}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${recBadge.className}`}
                                                    >
                                                        {recBadge.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${riskBadge.className}`}
                                                    >
                                                        {riskBadge.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                                    {formatShortDate(row.updated_at)}
                                                </td>
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    <Link
                                                        to={`/committee/cases/${row.application_number}`}
                                                        className={`inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${isPrimary
                                                                ? "bg-[#1D5BB8] hover:bg-[#004395] text-white"
                                                                : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F294A] dark:text-white"
                                                            }`}
                                                    >
                                                        Review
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

                {/* Bottom 2-column grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Recent Decision Activity
                            </h3>
                            <Link
                                to="/committee/history"
                                className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                            >
                                Full history
                            </Link>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {loading ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    Loading recent decisions...
                                </p>
                            ) : recentDecisions.length === 0 ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    No committee decisions recorded yet.
                                </p>
                            ) : (
                                recentDecisions.map((d) => {
                                    const badge = formatDecisionBadge(d.outcome);
                                    return (
                                        <div
                                            key={d.committee_decision_id}
                                            className="py-3 flex items-center justify-between gap-2"
                                        >
                                            <div>
                                                <Link
                                                    to={`/committee/cases/${d.application_number}`}
                                                    className="text-xs font-bold text-[#0F294A] dark:text-white hover:text-[#1D5BB8] dark:hover:text-blue-400 hover:underline"
                                                >
                                                    {d.application_number} · {d.member_name}
                                                </Link>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                    {formatDecisionNote(d)}
                                                </p>
                                            </div>
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${badge.className}`}
                                            >
                                                {badge.label}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Committee Notifications
                            </h3>
                            <span className="rounded-full bg-[#E6F0FA] dark:bg-blue-950/60 px-2.5 py-0.5 text-[10px] font-semibold text-[#002E6A] dark:text-blue-300">
                                {unreadCount} New
                            </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {loading ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    Loading notifications...
                                </p>
                            ) : notifications.length === 0 ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    No notifications right now.
                                </p>
                            ) : (
                                notifications.map((n) => (
                                    <div key={n.notification_id} className="py-3">
                                        {n.target_path ? (
                                            <Link
                                                to={n.target_path}
                                                className="text-xs font-bold text-[#0F294A] dark:text-white hover:text-[#1D5BB8] dark:hover:text-blue-400 hover:underline"
                                            >
                                                {n.title}
                                            </Link>
                                        ) : (
                                            <p className="text-xs font-bold text-[#0F294A] dark:text-white">
                                                {n.title}
                                            </p>
                                        )}
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            {n.message} · {formatShortDate(n.created_at)}
                                        </p>
                                    </div>
                                ))
                            )}
                        </div>
                    </section>
                </div>
            </div>
        </CommitteeLayout>
    );
}