import { useState } from "react";
import { Bell, CheckCheck, Clock, FileText, AlertTriangle } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import CommitteeLayout from "../../components/CommitteeLayout";

const INITIAL_NOTICES = [
    {
        id: 1,
        title: "Case escalated for committee review: APP-2026-0852",
        body: "Daniel Kiprop (CR-014) submitted an appraisal recommending adjustment to KSh 520,000 for Peter Kamau Njoroge (UTM-00642).",
        time: "23 Dec 2026 · 17:15 EAT",
        category: "Escalation",
        read: false,
    },
    {
        id: 2,
        title: "Clarification response received: APP-2026-0844",
        body: "Updated guarantor signed consent uploaded and verified. Ready for committee reconsideration.",
        time: "22 Dec 2026 · 11:40 EAT",
        category: "Update",
        read: false,
    },
    {
        id: 3,
        title: "Decision logged successfully: DEC-2026-0415",
        body: "Approval for Esther Nyambura (UTM-00719) — KSh 300,000 has been archived and routed to Finance.",
        time: "24 Dec 2026 · 09:05 EAT",
        category: "Audit",
        read: true,
    },
];

export default function CommitteeNotificationsPage() {
    const [notices, setNotices] = useState(INITIAL_NOTICES);

    const markAllRead = () => {
        setNotices((prev) => prev.map((n) => ({ ...n, read: true })));
    };

    return (
        <CommitteeLayout title="Notifications">
            <div>
                <PageHeader
                    title="Notifications"
                    subtitle="Escalations, clarification returns, and audit confirmations for your committee queue."
                    actions={
                        <button
                            type="button"
                            onClick={markAllRead}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                        >
                            <CheckCheck className="h-4 w-4" />
                            Mark All Read
                        </button>
                    }
                />

                <div className="space-y-3">
                    {notices.map((notice) => {
                        const Icon =
                            notice.category === "Escalation"
                                ? AlertTriangle
                                : notice.category === "Update"
                                    ? FileText
                                    : Bell;
                        return (
                            <div
                                key={notice.id}
                                onClick={() =>
                                    setNotices((prev) =>
                                        prev.map((n) =>
                                            n.id === notice.id ? { ...n, read: true } : n
                                        )
                                    )
                                }
                                className={`cursor-pointer rounded-xl border p-5 transition-colors ${notice.read
                                    ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                                    : "border-blue-200 bg-[#E6F0FA]/50 dark:border-blue-900/60 dark:bg-blue-950/30"
                                    }`}
                            >
                                <div className="flex items-start gap-3">
                                    <div
                                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${notice.read
                                            ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                            : "bg-[#1D5BB8] text-white"
                                            }`}
                                    >
                                        <Icon className="h-4 w-4" />
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                {notice.title}
                                            </h3>
                                            {!notice.read && (
                                                <span className="h-2 w-2 rounded-full bg-[#1D5BB8]" />
                                            )}
                                        </div>
                                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                            {notice.body}
                                        </p>
                                        <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                            <Clock className="h-3 w-3" />
                                            {notice.time}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </CommitteeLayout>
    );
}