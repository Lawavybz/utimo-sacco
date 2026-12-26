import { useState } from "react";
import { Bell, CheckCheck, AlertTriangle, Clock, RotateCcw } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const INITIAL = [
    {
        id: 1,
        title: "2 unmatched bank entries on KCB Corporate",
        body: "KSh 15,000 variance detected for December 2026 reconciliation period.",
        time: "26 Dec 2026 · 11:58 EAT",
        type: "alert",
        read: false,
    },
    {
        id: 2,
        title: "Pending reversal approval: ADJ-2026-0192",
        body: "Duplicate Paybill posting SAV-2026-4418 (KSh 15,000) awaiting supervisor sign-off.",
        time: "26 Dec 2026 · 10:50 EAT",
        type: "reversal",
        read: false,
    },
    {
        id: 3,
        title: "Co-op Collections API sync completed",
        body: "Latest feed updated with 14 daily Route 105 fleet remittances.",
        time: "26 Dec 2026 · 11:45 EAT",
        type: "info",
        read: true,
    },
];

export default function FinanceNotificationsPage() {
    const [items, setItems] = useState(INITIAL);

    return (
        <FinanceLayout title="Notifications">
            <div className="mb-4 flex justify-end">
                <button
                    type="button"
                    onClick={() => setItems((prev) => prev.map((n) => ({ ...n, read: true })))}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                    <CheckCheck className="h-4 w-4" />
                    Mark All Read
                </button>
            </div>

            <div className="space-y-3">
                {items.map((n) => {
                    const Icon =
                        n.type === "alert"
                            ? AlertTriangle
                            : n.type === "reversal"
                                ? RotateCcw
                                : Bell;
                    return (
                        <div
                            key={n.id}
                            onClick={() =>
                                setItems((prev) =>
                                    prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
                                )
                            }
                            className={`cursor-pointer rounded-xl border p-5 transition-colors ${n.read
                                    ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                                    : "border-blue-200 bg-[#E6F0FA]/50 dark:border-blue-900/60 dark:bg-blue-950/30"
                                }`}
                        >
                            <div className="flex items-start gap-3">
                                <div
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${n.read
                                            ? "bg-slate-100 text-slate-500 dark:bg-slate-800"
                                            : "bg-[#1D5BB8] text-white"
                                        }`}
                                >
                                    <Icon className="h-4 w-4" />
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                            {n.title}
                                        </h3>
                                        {!n.read && <span className="h-2 w-2 rounded-full bg-[#1D5BB8]" />}
                                    </div>
                                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                        {n.body}
                                    </p>
                                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                        <Clock className="h-3 w-3" />
                                        {n.time}
                                    </p>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </FinanceLayout>
    );
}