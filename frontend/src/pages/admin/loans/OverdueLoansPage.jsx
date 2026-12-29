import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BellRing, CheckCircle2, Loader2, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const formatKsh = (v) => `KSh ${Number(v || 0).toLocaleString("en-KE")}`;

const dpdBadge = (days) => {
    if (days >= 45)
        return "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300";
    if (days >= 20)
        return "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300";
    return "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300";
};

export default function OverdueLoansPage() {
    const toast = useToast();
    const [rows, setRows] = useState([]);
    const [summary, setSummary] = useState({ count: 0, total_arrears: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [sendingId, setSendingId] = useState(null);
    const [reminded, setReminded] = useState({});

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const data = await apiRequest("/api/admin/loans/overdue");
                if (active) {
                    setRows(data.items || []);
                    setSummary(data.summary || { count: 0, total_arrears: 0 });
                }
            } catch (err) {
                if (active) setError(err.message || "Failed to load overdue loans.");
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, []);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter(
            (row) =>
                row.loan_number.toLowerCase().includes(q) ||
                row.member_name.toLowerCase().includes(q) ||
                row.member_number.toLowerCase().includes(q)
        );
    }, [rows, search]);

    const sendReminder = async (row) => {
        if (sendingId) return;
        setSendingId(row.loan_id);
        try {
            await apiRequest(`/api/admin/loans/${row.loan_id}/remind`, {
                method: "POST",
                body: JSON.stringify({}),
            });
            setReminded((prev) => ({ ...prev, [row.loan_id]: true }));
            toast.success(
                "Reminder Sent",
                `Notification dispatched for ${row.loan_number}.`
            );
        } catch (err) {
            toast.error("Failed", err.message || "Could not send reminder.");
        } finally {
            setSendingId(null);
        }
    };

    return (
        <StaffLayout
            title="Overdue Loans"
            icon={AlertTriangle}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Overdue Loans" },
            ]}
            subtitle={`${summary.count} accounts past due totaling ${formatKsh(
                summary.total_arrears
            )}`}
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search overdue loan or member..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                    />
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Loan No.</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5 text-right">Arrears Amount</th>
                                    <th className="px-5 py-3.5">Days Past Due</th>
                                    <th className="px-5 py-3.5">Assigned Officer</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={6} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                                            Loading overdue loans...
                                        </td>
                                    </tr>
                                ) : filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            No overdue loans right now.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((row) => {
                                        const isSent = !!reminded[row.loan_id];
                                        const isSending = sendingId === row.loan_id;
                                        return (
                                            <tr
                                                key={row.loan_id}
                                                className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                            >
                                                <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#BF0715] dark:text-rose-400">
                                                    {row.loan_number}
                                                </td>
                                                <td className="px-5 py-4">
                                                    <p className="font-semibold text-[#0F294A] dark:text-white">
                                                        {row.member_name}
                                                    </p>
                                                    <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                        {row.phone_e164 || row.member_number}
                                                    </p>
                                                </td>
                                                <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#BF0715] dark:text-rose-400">
                                                    {formatKsh(row.arrears_amount)}
                                                </td>
                                                <td className="px-5 py-4">
                                                    <span
                                                        className={`tabular-nums inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${dpdBadge(
                                                            row.days_past_due
                                                        )}`}
                                                    >
                                                        {row.days_past_due} days
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                    {row.officer_name}
                                                </td>
                                                <td className="whitespace-nowrap px-5 py-4 text-right">
                                                    {isSent ? (
                                                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#006D30] dark:text-emerald-400">
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                            Reminder Sent
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={isSending}
                                                            onClick={() => sendReminder(row)}
                                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-[#EFF4FF] hover:text-[#1D5BB8] disabled:opacity-60 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                                        >
                                                            {isSending ? (
                                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                            ) : (
                                                                <BellRing className="h-3.5 w-3.5" />
                                                            )}
                                                            Send Reminder
                                                        </button>
                                                    )}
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
        </StaffLayout>
    );
}
