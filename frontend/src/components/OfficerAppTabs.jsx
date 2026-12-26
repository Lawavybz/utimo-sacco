import { Link, NavLink } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function OfficerAppTabs({ appId = "APP-2026-0891" }) {
    const base = `/officer/applications/${appId}`;
    const tabs = [
        { label: "Overview, History & Policy", to: base, end: true },
        { label: "Risk Assessment", to: `${base}/risk` },
        { label: "Appraisal & Recommendation", to: `${base}/appraisal` },
        { label: "Request More Info", to: `${base}/request-info` },
        { label: "Activity History", to: `${base}/history` },
    ];

    return (
        <div className="space-y-3 mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                    to="/officer/queue"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Queue
                </Link>
                <span className="text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400">
                    Ref: {appId}
                </span>
            </div>

            <nav
                aria-label="Application workspace tabs"
                className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800"
            >
                {tabs.map((tab) => (
                    <NavLink
                        key={tab.to}
                        to={tab.to}
                        end={tab.end}
                        className={({ isActive }) =>
                            `whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${isActive
                                ? "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-300"
                                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-[#0F294A] dark:hover:text-white"
                            }`
                        }
                    >
                        {tab.label}
                    </NavLink>
                ))}
            </nav>
        </div>
    );
}