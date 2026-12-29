import { useCallback, useEffect, useState } from "react";
import { Download, FileClock, Loader2, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

function formatTimestamp(iso) {
    if (!iso) return "—";
    try {
        return new Date(iso).toLocaleString("en-KE", {
            timeZone: "Africa/Nairobi",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return iso;
    }
}

function exportCsv(rows) {
    const headers = ["Log ID", "Timestamp", "Actor", "Role", "Action Code", "Action", "Target Ref", "Module"];
    const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
        headers.join(","),
        ...rows.map((log) =>
            [
                log.id,
                log.timestamp,
                log.actor,
                log.role,
                log.action_code,
                log.action,
                log.target,
                log.module,
            ]
                .map(escape)
                .join(",")
        ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `utimo-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

export default function AuditLogPage() {
    const [search, setSearch] = useState("");
    const [moduleFilter, setModuleFilter] = useState("All Modules");
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (moduleFilter !== "All Modules") params.set("module", moduleFilter);
            const qs = params.toString();
            const res = await apiRequest(
                `/api/admin/settings/audit-logs${qs ? `?${qs}` : ""}`
            );
            setItems(res?.items || []);
        } catch (err) {
            setError(err?.message || "Failed to load audit logs.");
        } finally {
            setLoading(false);
        }
    }, [search, moduleFilter]);

    useEffect(() => {
        const timer = setTimeout(fetchLogs, 200);
        return () => clearTimeout(timer);
    }, [fetchLogs]);

    return (
        <StaffLayout
            title="Audit Log"
            icon={FileClock}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Settings", path: "/admin/settings/profile" },
                { label: "Audit Log" },
            ]}
            subtitle="Chronological record of security, member, loan, accounting, and settings actions"
            headerActions={
                <button
                    type="button"
                    disabled={items.length === 0}
                    onClick={() => exportCsv(items)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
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
                        <option>Transactions</option>
                        <option>Accounting</option>
                        <option>Members</option>
                        <option>Settings</option>
                        <option>Auth</option>
                        <option>System</option>
                    </select>
                </div>

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-sm text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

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
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                                            Loading audit log...
                                        </td>
                                    </tr>
                                ) : items.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No audit log entries match your current filters.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((log) => (
                                        <tr
                                            key={log.id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {log.id}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                                {formatTimestamp(log.timestamp)}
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
                                                <p>{log.action}</p>
                                                <p className="text-[11px] font-mono text-[#64748B] dark:text-[#95ACD4]">
                                                    {log.action_code}
                                                </p>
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
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}