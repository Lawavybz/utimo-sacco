import { useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

const INITIAL = [
    { id: 1, title: "Member Responded — APP-2026-0840", body: "Grace Wanjiku uploaded her renewed PSV Insurance Certificate.", time: "26 Dec, 08:10", to: "/officer/applications/APP-2026-0840", unread: true },
    { id: 2, title: "Stale Risk Assessment — APP-2026-0874", body: "New savings deposit posted since last scoring run (9 days ago).", time: "25 Dec, 16:00", to: "/officer/applications/APP-2026-0874/risk", unread: true },
    { id: 3, title: "Scoring Failed — APP-2026-0869", body: "ML service timed out on 24 Dec. Retry or document manual appraisal.", time: "24 Dec, 09:35", to: "/officer/applications/APP-2026-0869/risk", unread: true },
    { id: 4, title: "New Assignment — APP-2026-0891", body: "Development Loan (KSh 450,000) assigned to your Route 105 desk.", time: "23 Dec, 16:05", to: "/officer/applications/APP-2026-0891", unread: true },
];

export default function OfficerNotificationsPage() {
    const [items, setItems] = useState(INITIAL);
    const unreadCount = items.filter((i) => i.unread).length;

    return (
        <OfficerLayout
            title="Notifications"
            icon={Bell}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Notifications", path: "/officer/notifications" },
            ]}
            headerActions={
                unreadCount > 0 && (
                    <button
                        type="button"
                        onClick={() => setItems((prev) => prev.map((i) => ({ ...i, unread: false })))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#0F294A] dark:text-white"
                    >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read ({unreadCount})
                    </button>
                )
            }
        >
            <div className="space-y-3 max-w-3xl">
                {items.map((n) => (
                    <div
                        key={n.id}
                        className={`rounded-xl border p-4 transition-colors ${n.unread
                                ? "border-[#1D5BB8]/40 bg-[#E6F0FA]/30 dark:bg-blue-950/20"
                                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                            }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-[#0F294A] dark:text-white">{n.title}</p>
                            <span className="text-[11px] text-slate-500 whitespace-nowrap tabular-nums">{n.time}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.body}</p>
                        <Link
                            to={n.to}
                            className="mt-2 inline-block text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                        >
                            Open Application →
                        </Link>
                    </div>
                ))}
            </div>
        </OfficerLayout>
    );
}