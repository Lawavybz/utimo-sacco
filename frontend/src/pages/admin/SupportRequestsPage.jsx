import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
    CheckCircle2,
    Clock,
    LifeBuoy,
    Loader2,
    Lock,
    MessageSquare,
    Phone,
    RefreshCw,
    Search,
    Send,
    User,
} from "lucide-react";
import StaffLayout from "../../components/StaffLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const STATUS_META = {
    OPEN: {
        label: "Open",
        badge: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
    },
    IN_PROGRESS: {
        label: "In Progress",
        badge: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-950/60 dark:text-blue-300",
    },
    WAITING_FOR_MEMBER: {
        label: "Waiting for Member",
        badge: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    },
    RESOLVED: {
        label: "Resolved",
        badge: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/60 dark:text-emerald-300",
    },
    CLOSED: {
        label: "Closed",
        badge: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    },
};

const FILTER_TABS = [
    { key: "ALL", label: "All" },
    { key: "OPEN", label: "Open" },
    { key: "IN_PROGRESS", label: "In Progress" },
    { key: "WAITING_FOR_MEMBER", label: "Waiting" },
    { key: "RESOLVED", label: "Resolved" },
    { key: "CLOSED", label: "Closed" },
];

function formatCategory(cat) {
    return String(cat || "OTHER")
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export default function SupportRequestsPage() {
    const toast = useToast();
    const [searchParams, setSearchParams] = useSearchParams();
    const ticketParam = searchParams.get("ticket");

    const [summary, setSummary] = useState({
        total: 0,
        open: 0,
        in_progress: 0,
        waiting_for_member: 0,
        resolved: 0,
        closed: 0,
    });
    const [items, setItems] = useState([]);
    const [loadingList, setLoadingList] = useState(true);
    const [error, setError] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [search, setSearch] = useState("");

    const [selectedId, setSelectedId] = useState(ticketParam ? Number(ticketParam) : null);
    const [detail, setDetail] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const [replyText, setReplyText] = useState("");
    const [isInternal, setIsInternal] = useState(false);
    const [sending, setSending] = useState(false);
    const [updatingStatus, setUpdatingStatus] = useState(false);

    const loadList = useCallback(async () => {
        setLoadingList(true);
        setError("");
        try {
            const qs = new URLSearchParams();
            if (statusFilter !== "ALL") qs.set("status", statusFilter);
            if (search.trim()) qs.set("search", search.trim());
            const url = `/api/admin/support-requests${qs.toString() ? `?${qs.toString()}` : ""}`;
            const data = await apiRequest(url);
            const list = Array.isArray(data?.items) ? data.items : [];
            setSummary(
                data?.summary || {
                    total: 0,
                    open: 0,
                    in_progress: 0,
                    waiting_for_member: 0,
                    resolved: 0,
                    closed: 0,
                }
            );
            setItems(list);
            setSelectedId((prev) => {
                if (ticketParam) return Number(ticketParam);
                if (prev && list.some((i) => i.support_request_id === prev)) return prev;
                return list.length > 0 ? list[0].support_request_id : null;
            });
        } catch (err) {
            setError(err?.message || "Failed to load support requests.");
        } finally {
            setLoadingList(false);
        }
    }, [statusFilter, search, ticketParam]);

    const loadDetail = useCallback(async (id) => {
        if (!id) {
            setDetail(null);
            return;
        }
        setLoadingDetail(true);
        try {
            const data = await apiRequest(`/api/admin/support-requests/${id}`);
            setDetail(data);
        } catch (err) {
            toast.error("Ticket Load Failed", err?.message || "Could not open support request.");
        } finally {
            setLoadingDetail(false);
        }
    }, [toast]);

    useEffect(() => {
        loadList();
    }, [loadList]);

    useEffect(() => {
        if (ticketParam) {
            setSelectedId(Number(ticketParam));
        }
    }, [ticketParam]);

    useEffect(() => {
        if (selectedId) {
            loadDetail(selectedId);
        }
    }, [selectedId, loadDetail]);

    const selectTicket = (id) => {
        setSelectedId(id);
        setSearchParams({ ticket: String(id) });
    };

    const handleSendReply = async (e) => {
        e.preventDefault();
        if (!detail || !replyText.trim()) return;
        setSending(true);
        try {
            await apiRequest(`/api/admin/support-requests/${detail.support_request_id}/messages`, {
                method: "POST",
                body: JSON.stringify({
                    message: replyText.trim(),
                    is_internal: isInternal,
                }),
            });
            setReplyText("");
            toast.success(
                isInternal ? "Internal Note Saved" : "Reply Sent",
                isInternal
                    ? "Your internal note was added (not visible to the member)."
                    : "The member has been notified of your reply."
            );
            await Promise.all([loadDetail(detail.support_request_id), loadList()]);
        } catch (err) {
            toast.error("Send Failed", err?.message || "Could not send message.");
        } finally {
            setSending(false);
        }
    };

    const handleStatusChange = async (nextStatus) => {
        if (!detail || detail.status === nextStatus) return;
        setUpdatingStatus(true);
        try {
            await apiRequest(`/api/admin/support-requests/${detail.support_request_id}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status: nextStatus, assign_to_me: true }),
            });
            toast.success(
                "Status Updated",
                `${detail.request_number} marked as ${STATUS_META[nextStatus]?.label || nextStatus}.`
            );
            await Promise.all([loadDetail(detail.support_request_id), loadList()]);
        } catch (err) {
            toast.error("Update Failed", err?.message || "Could not update ticket status.");
        } finally {
            setUpdatingStatus(false);
        }
    };

    const kpis = useMemo(
        () => [
            { label: "Open Tickets", value: summary.open, tone: "text-[#9B4500] dark:text-amber-300" },
            { label: "In Progress", value: summary.in_progress, tone: "text-[#1D5BB8] dark:text-blue-300" },
            { label: "Waiting for Member", value: summary.waiting_for_member, tone: "text-indigo-700 dark:text-indigo-300" },
            { label: "Resolved", value: summary.resolved, tone: "text-[#006D30] dark:text-emerald-300" },
        ],
        [summary]
    );

    return (
        <StaffLayout
            title="Support Requests"
            icon={LifeBuoy}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Support Requests" },
            ]}
            subtitle="Respond to member support tickets, missing contribution reports, and inquiries"
            headerActions={
                <button
                    type="button"
                    onClick={() => {
                        loadList();
                        if (selectedId) loadDetail(selectedId);
                    }}
                    disabled={loadingList}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <RefreshCw className={`h-4 w-4 ${loadingList ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
        >
            <div className="space-y-5">
                {error && <AlertBanner type="error" title="Unable to load tickets" message={error} />}

                {/* KPI Strip */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    {kpis.map((k) => (
                        <div
                            key={k.label}
                            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                        >
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                {k.label}
                            </p>
                            <p className={`mt-1.5 text-2xl font-bold tabular-nums ${k.tone}`}>
                                {k.value}
                            </p>
                        </div>
                    ))}
                </div>

                {/* Split-Pane Inbox */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Left: Ticket Queue */}
                    <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-slate-800">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search ticket ref, subject, or member..."
                                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D5BB8] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                />
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {FILTER_TABS.map((t) => {
                                    const active = statusFilter === t.key;
                                    return (
                                        <button
                                            key={t.key}
                                            type="button"
                                            onClick={() => setStatusFilter(t.key)}
                                            className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                                active
                                                    ? "bg-[#0F294A] text-white dark:bg-[#1D5BB8]"
                                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                                            }`}
                                        >
                                            {t.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="max-h-[600px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                            {loadingList ? (
                                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Loading tickets...
                                </div>
                            ) : items.length === 0 ? (
                                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                                    No support requests match this filter.
                                </div>
                            ) : (
                                items.map((item) => {
                                    const meta = STATUS_META[item.status] || STATUS_META.OPEN;
                                    const isSelected = selectedId === item.support_request_id;
                                    return (
                                        <button
                                            key={item.support_request_id}
                                            type="button"
                                            onClick={() => selectTicket(item.support_request_id)}
                                            className={`w-full cursor-pointer p-4 text-left transition-colors ${
                                                isSelected
                                                    ? "bg-[#E6F0FA]/70 dark:bg-blue-950/30"
                                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <span className="text-xs font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                                    {item.request_number}
                                                </span>
                                                <span
                                                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                                                >
                                                    {meta.label}
                                                </span>
                                            </div>
                                            <p className="mt-1 truncate text-sm font-semibold text-[#0F294A] dark:text-white">
                                                {item.subject}
                                            </p>
                                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                                                {item.requester_name}
                                                {item.member_number ? ` · ${item.member_number}` : ""}
                                                {" · "}
                                                {formatCategory(item.category)}
                                            </p>
                                            {item.last_message && (
                                                <p className="mt-1.5 line-clamp-1 text-xs text-slate-600 dark:text-slate-300">
                                                    {item.last_message}
                                                </p>
                                            )}
                                            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                                                <span className="inline-flex items-center gap-1">
                                                    <MessageSquare className="h-3 w-3" />
                                                    {item.message_count}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <Clock className="h-3 w-3" />
                                                    {formatDateTime(item.updated_at)}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </section>

                    {/* Right: Conversation Thread & Reply */}
                    <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                        {!selectedId ? (
                            <div className="flex flex-1 flex-col items-center justify-center p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                                <LifeBuoy className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                                Select a support request from the left to view the conversation and reply.
                            </div>
                        ) : loadingDetail ? (
                            <div className="flex flex-1 items-center justify-center gap-2 p-12 text-sm text-slate-500">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Loading conversation...
                            </div>
                        ) : detail ? (
                            <>
                                {/* Ticket Header */}
                                <div className="border-b border-slate-200 p-5 dark:border-slate-800">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                                    {detail.request_number}
                                                </span>
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                        (STATUS_META[detail.status] || STATUS_META.OPEN).badge
                                                    }`}
                                                >
                                                    {(STATUS_META[detail.status] || STATUS_META.OPEN).label}
                                                </span>
                                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                                    {formatCategory(detail.category)}
                                                </span>
                                            </div>
                                            <h2 className="mt-1.5 text-base font-bold text-[#0F294A] dark:text-white">
                                                {detail.subject}
                                            </h2>
                                            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                                <span className="inline-flex items-center gap-1">
                                                    <User className="h-3.5 w-3.5" />
                                                    {detail.requester_name}
                                                    {detail.member_number ? ` (${detail.member_number})` : ""}
                                                </span>
                                                {detail.member_phone && (
                                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                                        <Phone className="h-3.5 w-3.5" />
                                                        {detail.member_phone}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <select
                                                value={detail.status}
                                                disabled={updatingStatus}
                                                onChange={(e) => handleStatusChange(e.target.value)}
                                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                            >
                                                <option value="OPEN">Open</option>
                                                <option value="IN_PROGRESS">In Progress</option>
                                                <option value="WAITING_FOR_MEMBER">Waiting for Member</option>
                                                <option value="RESOLVED">Resolved</option>
                                                <option value="CLOSED">Closed</option>
                                            </select>
                                            {detail.status !== "RESOLVED" && detail.status !== "CLOSED" && (
                                                <button
                                                    type="button"
                                                    disabled={updatingStatus}
                                                    onClick={() => handleStatusChange("RESOLVED")}
                                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#006D30] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005626] disabled:opacity-60"
                                                >
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    Resolve
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Messages Thread */}
                                <div className="max-h-[380px] flex-1 space-y-3 overflow-y-auto bg-[#F4F6F9]/60 p-5 dark:bg-slate-950/40">
                                    {(detail.messages || []).map((m) => {
                                        const isStaff = m.sender_type === "STAFF";
                                        return (
                                            <div
                                                key={m.support_request_message_id}
                                                className={`flex flex-col ${isStaff ? "items-end" : "items-start"}`}
                                            >
                                                <div
                                                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-xs ${
                                                        m.is_internal
                                                            ? "border border-amber-300 bg-[#FEF3C7] text-[#331200] dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100"
                                                            : isStaff
                                                            ? "bg-[#0F294A] text-white dark:bg-[#1D5BB8]"
                                                            : "border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                                    }`}
                                                >
                                                    {m.is_internal && (
                                                        <p className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#9B4500] dark:text-amber-300">
                                                            <Lock className="h-3 w-3" />
                                                            Internal Staff Note
                                                        </p>
                                                    )}
                                                    <p className="whitespace-pre-wrap leading-relaxed">
                                                        {m.message}
                                                    </p>
                                                </div>
                                                <p className="mt-1 px-1 text-[11px] text-slate-400">
                                                    {m.sender_name} · {formatDateTime(m.created_at)}
                                                </p>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Reply Composer */}
                                <form
                                    onSubmit={handleSendReply}
                                    className="border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                                >
                                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800">
                                            <button
                                                type="button"
                                                onClick={() => setIsInternal(false)}
                                                className={`cursor-pointer rounded-md px-3 py-1 transition-colors ${
                                                    !isInternal
                                                        ? "bg-[#0F294A] text-white dark:bg-[#1D5BB8]"
                                                        : "text-slate-600 dark:text-slate-300"
                                                }`}
                                            >
                                                Reply to Member
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setIsInternal(true)}
                                                className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-1 transition-colors ${
                                                    isInternal
                                                        ? "bg-[#9B4500] text-white"
                                                        : "text-slate-600 dark:text-slate-300"
                                                }`}
                                            >
                                                <Lock className="h-3 w-3" />
                                                Internal Note
                                            </button>
                                        </div>
                                        <span className="text-[11px] text-slate-400">
                                            {isInternal
                                                ? "Only visible to SACCO staff"
                                                : "Member receives an in-app notification"}
                                        </span>
                                    </div>
                                    <div className="flex gap-2">
                                        <textarea
                                            rows={2}
                                            value={replyText}
                                            onChange={(e) => setReplyText(e.target.value)}
                                            placeholder={
                                                isInternal
                                                    ? "Add a private investigation note for staff..."
                                                    : "Write a clear response to the member..."
                                            }
                                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                        />
                                        <button
                                            type="submit"
                                            disabled={sending || !replyText.trim()}
                                            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-end rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${
                                                isInternal
                                                    ? "bg-[#9B4500] hover:bg-[#7D3700]"
                                                    : "bg-[#0F294A] hover:bg-[#1D5BB8]"
                                            }`}
                                        >
                                            {sending ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <Send className="h-4 w-4" />
                                            )}
                                            {isInternal ? "Save Note" : "Send"}
                                        </button>
                                    </div>
                                </form>
                            </>
                        ) : null}
                    </section>
                </div>
            </div>
        </StaffLayout>
    );
}
