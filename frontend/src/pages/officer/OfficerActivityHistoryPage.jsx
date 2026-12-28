import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Clock, History } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatTimestamp(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    });
}

function formatAssessmentStatus(raw, isCurrent) {
    const val = String(raw || "").toUpperCase();
    if (val === "FAILED" || val === "ERROR") return "Failed";
    if (val === "STALE") return "Stale";
    return isCurrent ? "Current" : "Historical";
}

export default function OfficerActivityHistoryPage() {
    const { id = "" } = useParams();
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [events, setEvents] = useState([]);
    const [assessments, setAssessments] = useState([]);

    const fetchHistory = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest(
                `/api/officer/applications/${encodeURIComponent(id)}/history`
            );
            const rawEvents = Array.isArray(data?.events)
                ? data.events
                : Array.isArray(data?.activity)
                    ? data.activity
                    : Array.isArray(data?.status_history)
                        ? data.status_history
                        : Array.isArray(data?.items)
                            ? data.items
                            : [];
            const rawAssessments = Array.isArray(data?.risk_assessments)
                ? data.risk_assessments
                : Array.isArray(data?.assessments)
                    ? data.assessments
                    : Array.isArray(data?.assessment_history)
                        ? data.assessment_history
                        : [];

            setEvents(
                rawEvents.map((ev, idx) => ({
                    key: ev.event_id ?? ev.history_id ?? ev.id ?? `${ev.created_at || idx}-${idx}`,
                    title: ev.title || ev.event_type || ev.to_status || "Status Update",
                    time: formatTimestamp(ev.created_at || ev.timestamp || ev.changed_at),
                    detail:
                        ev.detail ||
                        ev.description ||
                        ev.reason ||
                        (ev.from_status && ev.to_status
                            ? `Status changed from ${ev.from_status} to ${ev.to_status}${ev.actor_name ? ` by ${ev.actor_name}` : ""
                            }.`
                            : ev.actor_name
                                ? `Action recorded by ${ev.actor_name}.`
                                : "Activity logged."),
                }))
            );

            setAssessments(
                rawAssessments.map((row, idx) => {
                    const prob =
                        row.default_probability != null
                            ? ` (${(Number(row.default_probability) * 100).toFixed(1)}%)`
                            : "";
                    const tierText = row.risk_tier ? `${row.risk_tier}${prob}` : "—";
                    return {
                        key: row.risk_assessment_id ?? row.assessment_id ?? row.id ?? `${row.assessed_at || idx}-${idx}`,
                        time: formatTimestamp(row.created_at || row.assessed_at || row.timestamp),
                        model: row.model_version || "—",
                        tier: tierText,
                        status: formatAssessmentStatus(row.assessment_status || row.status, idx === 0),
                    };
                })
            );
        } catch (err) {
            const msg = err?.message || "Failed to load activity history.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [id, toast]);

    useEffect(() => {
        fetchHistory();
    }, [fetchHistory]);

    return (
        <OfficerLayout
            title="Activity & Assessment History"
            icon={History}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: id, path: `/officer/applications/${id}` },
                { label: "Activity History", path: `/officer/applications/${id}/history` },
            ]}
        >
            <div className="space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load history"
                        message={error}
                        onRetry={fetchHistory}
                    />
                )}

                <OfficerAppTabs appId={id} />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Chronological Timeline */}
                    <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Chronological Application Activity
                        </h2>
                        <div className="space-y-3">
                            {loading ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    Loading activity timeline...
                                </p>
                            ) : events.length === 0 ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    No activity records logged yet for this application.
                                </p>
                            ) : (
                                events.map((ev) => (
                                    <div
                                        key={ev.key}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 p-4 space-y-1"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="text-xs font-bold text-[#0F294A] dark:text-white">
                                                {ev.title}
                                            </p>
                                            <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                                <Clock className="h-3 w-3" />
                                                {ev.time}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                            {ev.detail}
                                        </p>
                                    </div>
                                ))
                            )}
                        </div>
                    </section>

                    {/* Assessment Run History */}
                    <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden h-fit">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                            <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Assessment Run History
                            </h2>
                            <span className="rounded-full bg-[#F1F5F9] dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-[#334155] dark:text-slate-300">
                                Read-Only Audit
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[380px] text-left text-xs">
                                <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">Timestamp</th>
                                        <th className="px-4 py-3 font-semibold">Model</th>
                                        <th className="px-4 py-3 font-semibold">Risk Tier</th>
                                        <th className="px-4 py-3 font-semibold">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loading ? (
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                                            >
                                                Loading assessment runs...
                                            </td>
                                        </tr>
                                    ) : assessments.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                                            >
                                                No risk assessment runs recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        assessments.map((row) => (
                                            <tr key={row.key}>
                                                <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                                    {row.time}
                                                </td>
                                                <td className="px-4 py-3 tabular-nums font-medium text-[#0F294A] dark:text-white">
                                                    {row.model}
                                                </td>
                                                <td className="px-4 py-3 font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                    {row.tier}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${row.status === "Current"
                                                            ? "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300"
                                                            : row.status === "Failed"
                                                                ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300"
                                                                : row.status === "Stale"
                                                                    ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300"
                                                                    : "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300"
                                                            }`}
                                                    >
                                                        {row.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))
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