import { useState } from "react";
import { Download, FileClock, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const AUDIT_LOGS = [
    { id: "AUD-9018", timestamp: "25 Dec 2026, 10:42", actor: "Samuel Kiprop", role: "Senior Credit Officer", action: "Saved loan appraisal notes", target: "APP-2026-0891", module: "Loans" },
    { id: "AUD-9017", timestamp: "25 Dec 2026, 09:18", actor: "Samuel Kiprop", role: "Senior Credit Officer", action: "Submitted committee recommendation", target: "APP-2026-0887", module: "Loans" },
    { id: "AUD-9016", timestamp: "25 Dec 2026, 08:02", actor: "Beatrice Njeri", role: "Administrator", action: "Signed in to Admin Console (2FA)", target: "ADM-001", module: "Auth" },
    { id: "AUD-9015", timestamp: "24 Dec 2026, 16:05", actor: "Mercy Akinyi", role: "Teller / Cashier", action: "Posted savings deposit (KSh 25,000)", target: "DEP-2026-4418", module: "Savings" },
    { id: "AUD-9014", timestamp: "24 Dec 2026, 14:30", actor: "Beatrice Njeri", role: "Administrator", action: "Dispatched arrears reminder SMS", target: "LN-2025-0312", module: "Loans" },
    { id: "AUD-9013", timestamp: "23 Dec 2026, 11:12", actor: "Credit Committee", role: "Committee", action: "Declined loan application", target: "APP-2026-0879", module: "Loans" },
];

export default function AuditLogPage() {
    const [search, setSearch] = useState("");
    const [moduleFilter, setModuleFilter] = useState("All Modules");

    const filtered = AUDIT_LOGS.filter((log) => {
        const q = search.trim().toLowerCase();
        const matchQ =
            !q ||
            log.actor.toLowerCase().includes(q) ||
            log.action.toLowerCase().includes(q) ||
            log.target.toLowerCase().includes(q);
        const matchMod =
            moduleFilter === "All Modules" || log.module === moduleFilter;
        return matchQ && matchMod;
    });

    return (
        <StaffLayout
            title="Audit Log"
            icon={FileClock}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Settings", path: "/admin/settings/profile" },
                { label: "Audit Log" },
            ]}
            subtitle="Chronological record of security, member, loan, and accounting actions"
            headerActions={
                <button
                    type="button"
                    onClick={() => window.alert("Exported audit log to CSV.")}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Export Audit Log
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search actor, action, or ref..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>
                    <select
                        value={moduleFilter}
                        onChange={(e) => setModuleFilter(e.target.value)}
                        className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                    >
                        <option>All Modules</option>
                        <option>Loans</option>
                        <option>Savings</option>
                        <option>Auth</option>
                    </select>
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Log ID</th>
                                    <th className="px-5 py-3.5">Timestamp</th>
                                    <th className="px-5 py-3.5">Actor</th>
                                    <th className="px-5 py-3.5">Action</th>
                                    <th className="px-5 py-3.5">Target Ref</th>
                                    <th className="px-5 py-3.5">Module</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((log) => (
                                    <tr
                                        key={log.id}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {log.id}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                            {log.timestamp}
                                        </td>
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {log.actor}
                                            </p>
                                            <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                {log.role}
                                            </p>
                                        </td>
                                        <td className="px-5 py-4 text-[#0F294A] dark:text-[#EBF1FF]">
                                            {log.action}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-medium text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {log.target}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span className="inline-flex rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-300">
                                                {log.module}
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