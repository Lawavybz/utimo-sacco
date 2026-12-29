import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    Download,
    Loader2,
    Printer,
    Search,
    UserPlus,
    Users,
    X,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const STATUS_OPTIONS = [
    { value: "ACTIVE", label: "Active" },
    { value: "PENDING", label: "Pending" },
    { value: "SUSPENDED", label: "Suspended" },
    { value: "INACTIVE", label: "Inactive" },
    { value: "EXITED", label: "Exited" },
];

const STATUS_LABELS = {
    ACTIVE: "Active",
    PENDING: "Pending",
    SUSPENDED: "Suspended",
    INACTIVE: "Inactive",
    EXITED: "Exited",
};

const STATUS_BADGES = {
    ACTIVE:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    PENDING:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    SUSPENDED:
        "bg-[#FEE2E2] text-[#7F1D1D] dark:bg-red-950/70 dark:text-red-300",
    INACTIVE:
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
    EXITED:
        "bg-[#E2E8F0] text-[#334155] dark:bg-slate-800 dark:text-slate-400",
};

const formatKsh = (amount) =>
    `KSh ${Number(amount || 0).toLocaleString("en-KE", {
        minimumFractionDigits: Number(amount || 0) % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    })}`;

const formatDate = (isoDate) => {
    if (!isoDate) return "—";
    const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

function escapeCsvCell(value) {
    const text = String(value ?? "");
    if (text.includes(",") || text.includes('"') || text.includes("\n")) {
        return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getErrorMessage(err, fallback = "Something went wrong.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (typeof err.detail === "string") return err.detail;
    if (typeof err.message === "string") return err.message;
    return fallback;
}

export default function AllMembersPage() {
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [branchFilter, setBranchFilter] = useState("");
    const [yearFilter, setYearFilter] = useState("");
    const [page, setPage] = useState(1);
    const pageSize = 15;

    const [members, setMembers] = useState([]);
    const [branches, setBranches] = useState([]);
    const [joinYears, setJoinYears] = useState([]);
    const [total, setTotal] = useState(0);
    const [overallTotal, setOverallTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [exporting, setExporting] = useState(false);

    const [selectedMember, setSelectedMember] = useState(null);
    const [editingMember, setEditingMember] = useState(null);
    const [editForm, setEditForm] = useState(null);
    const [saving, setSaving] = useState(false);
    const [editError, setEditError] = useState("");

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
            setPage(1);
        }, 250);
        return () => clearTimeout(timer);
    }, [search]);

    const buildQuery = useCallback(
        (overridePage, overridePageSize) => {
            const params = new URLSearchParams({
                page: String(overridePage),
                page_size: String(overridePageSize),
            });
            if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
            if (statusFilter) params.set("status", statusFilter);
            if (branchFilter) params.set("branch_id", branchFilter);
            if (yearFilter) params.set("join_year", yearFilter);
            return params.toString();
        },
        [debouncedSearch, statusFilter, branchFilter, yearFilter]
    );

    const loadMembers = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest(
                `/api/admin/members?${buildQuery(page, pageSize)}`
            );
            setMembers(data.items || []);
            setTotal(data.total || 0);
            setOverallTotal(data.overall_total || 0);
            setTotalPages(data.total_pages || 1);
            setBranches(data.branches || []);
            setJoinYears(data.join_years || []);
        } catch (err) {
            setError(getErrorMessage(err, "Failed to load members."));
        } finally {
            setLoading(false);
        }
    }, [buildQuery, page]);

    useEffect(() => {
        loadMembers();
    }, [loadMembers]);

    const fetchAllFiltered = async () => {
        const data = await apiRequest(
            `/api/admin/members?${buildQuery(1, 500)}`
        );
        return data.items || [];
    };

    const handleExportCsv = async () => {
        setExporting(true);
        setError("");
        try {
            const rows = await fetchAllFiltered();
            const headers = [
                "Member No.",
                "Full Name",
                "Branch / Group",
                "Phone",
                "Email",
                "Join Date",
                "Status",
                "Savings Balance",
                "Share Balance",
            ];
            const metaLines = [
                ["Organization", "Utimo SACCO Ltd"],
                ["Report", "Member Directory Export"],
                ["Generated", new Date().toLocaleString("en-GB")],
                ["Total Exported", String(rows.length)],
            ].map((row) => row.map(escapeCsvCell).join(","));

            const dataLines = [
                headers.map(escapeCsvCell).join(","),
                ...rows.map((m) =>
                    [
                        m.member_number,
                        m.full_name,
                        m.branch_name,
                        m.phone_e164,
                        m.email || "",
                        m.joined_on || "",
                        STATUS_LABELS[m.status] || m.status,
                        m.savings_balance,
                        m.share_balance,
                    ]
                        .map(escapeCsvCell)
                        .join(",")
                ),
            ];

            const csvContent =
                "\uFEFF" + [...metaLines, "", ...dataLines].join("\r\n");
            const blob = new Blob([csvContent], {
                type: "text/csv;charset=utf-8;",
            });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `utimo-sacco-members-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (err) {
            setError(getErrorMessage(err, "Failed to export member list."));
        } finally {
            setExporting(false);
        }
    };

    const handlePrint = async () => {
        setExporting(true);
        setError("");
        try {
            const rows = await fetchAllFiltered();
            const bodyHtml =
                rows.length === 0
                    ? `<tr><td colspan="7" class="empty">No members match your current filters.</td></tr>`
                    : rows
                        .map(
                            (m) => `
                            <tr>
                                <td class="label">${escapeHtml(m.member_number)}</td>
                                <td><strong>${escapeHtml(m.full_name)}</strong><br/><span class="sub">${escapeHtml(m.branch_name)}</span></td>
                                <td class="nowrap">${escapeHtml(m.phone_e164)}</td>
                                <td class="nowrap">${escapeHtml(formatDate(m.joined_on))}</td>
                                <td>${escapeHtml(STATUS_LABELS[m.status] || m.status)}</td>
                                <td class="num">${escapeHtml(formatKsh(m.savings_balance))}</td>
                                <td class="num">${escapeHtml(formatKsh(m.share_balance))}</td>
                            </tr>`
                        )
                        .join("");

            const html = `<!doctype html>
<html>
<head>
    <meta charset="utf-8" />
    <title>Utimo SACCO — Member Directory</title>
    <style>
        @page { size: A4 landscape; margin: 14mm; }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #0F294A; background: #fff; font-size: 11px; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0F294A; padding-bottom: 10px; margin-bottom: 14px; }
        .eyebrow { margin: 0 0 3px; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #1D5BB8; }
        h1 { margin: 0; font-size: 18px; }
        .meta { text-align: right; color: #475569; font-size: 10px; line-height: 1.5; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #F1F5F9; color: #334155; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.05em; text-align: left; padding: 8px; border-top: 1px solid #CBD5E1; border-bottom: 1px solid #CBD5E1; }
        td { padding: 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
        .label { font-weight: 600; white-space: nowrap; }
        .sub { color: #64748B; font-size: 10px; }
        .nowrap { white-space: nowrap; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .empty { text-align: center; color: #64748B; padding: 20px; }
        tr { page-break-inside: avoid; }
    </style>
</head>
<body>
    <div class="header">
        <div>
            <p class="eyebrow">Utimo SACCO Ltd &mdash; Official Report</p>
            <h1>All Registered Members</h1>
        </div>
        <div class="meta">
            <div>Generated: ${escapeHtml(new Date().toLocaleString("en-GB"))}</div>
            <div>Members Shown: ${rows.length}</div>
        </div>
    </div>
    <table>
        <thead>
            <tr>
                <th>Member No.</th>
                <th>Member Name</th>
                <th>Phone</th>
                <th>Join Date</th>
                <th>Status</th>
                <th class="num">Savings Balance</th>
                <th class="num">Share Balance</th>
            </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
    </table>
</body>
</html>`;

            const iframe = document.createElement("iframe");
            iframe.style.position = "fixed";
            iframe.style.right = "0";
            iframe.style.bottom = "0";
            iframe.style.width = "0";
            iframe.style.height = "0";
            iframe.style.border = "0";
            document.body.appendChild(iframe);

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(html);
            doc.close();

            iframe.onload = () => {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
                setTimeout(() => document.body.removeChild(iframe), 1000);
            };
        } catch (err) {
            setError(getErrorMessage(err, "Failed to prepare printable list."));
        } finally {
            setExporting(false);
        }
    };

    const openEditModal = (member) => {
        setEditingMember(member);
        setEditError("");
        setEditForm({
            first_name: member.first_name || "",
            middle_name: member.middle_name || "",
            last_name: member.last_name || "",
            phone_e164: member.phone_e164 || "",
            email: member.email || "",
            branch_id: member.branch_id ? String(member.branch_id) : "",
            occupation_type: member.occupation_type || "",
            status: member.status || "ACTIVE",
        });
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editingMember || !editForm) return;
        setSaving(true);
        setEditError("");
        try {
            await apiRequest(`/api/admin/members/${editingMember.member_id}`, {
                method: "PATCH",
                body: JSON.stringify({
                    first_name: editForm.first_name.trim(),
                    middle_name: editForm.middle_name.trim() || null,
                    last_name: editForm.last_name.trim(),
                    phone_e164: editForm.phone_e164.trim(),
                    email: editForm.email.trim() || null,
                    branch_id: editForm.branch_id ? Number(editForm.branch_id) : null,
                    occupation_type: editForm.occupation_type.trim() || null,
                    status: editForm.status,
                }),
            });
            setEditingMember(null);
            setEditForm(null);
            await loadMembers();
        } catch (err) {
            setEditError(getErrorMessage(err, "Failed to update member."));
        } finally {
            setSaving(false);
        }
    };

    const startRow = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const endRow = Math.min(page * pageSize, total);

    const headerActions = (
        <>
            <button
                type="button"
                onClick={handleExportCsv}
                disabled={exporting || loading}
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1E3A5F]"
            >
                <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                {exporting ? "Exporting..." : "Export Filtered"}
            </button>
            <button
                type="button"
                onClick={handlePrint}
                disabled={exporting || loading}
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1E3A5F]"
            >
                <Printer className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                Print List
            </button>
            <Link
                to="/admin/members/register"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#004395] sm:text-sm"
            >
                <UserPlus className="h-4 w-4" />
                Register Member
            </Link>
        </>
    );

    return (
        <StaffLayout
            title="All Members"
            icon={Users}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Members", path: "/admin/members" },
                { label: "All Members" },
            ]}
            subtitle={`Directory of ${overallTotal.toLocaleString("en-KE")} registered SACCO members, savings balances, and share capital`}
            headerActions={headerActions}
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {/* Filters Card */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Search Members
                            </span>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Member no., name, or phone..."
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none transition-colors focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]"
                                />
                            </div>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Membership Status
                            </span>
                            <select
                                value={statusFilter}
                                onChange={(e) => {
                                    setStatusFilter(e.target.value);
                                    setPage(1);
                                }}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="">All Statuses</option>
                                {STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Member Group
                            </span>
                            <select
                                value={branchFilter}
                                onChange={(e) => {
                                    setBranchFilter(e.target.value);
                                    setPage(1);
                                }}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="">All Groups</option>
                                {branches.map((b) => (
                                    <option key={b.branch_id} value={String(b.branch_id)}>
                                        {b.branch_name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Join Date
                            </span>
                            <select
                                value={yearFilter}
                                onChange={(e) => {
                                    setYearFilter(e.target.value);
                                    setPage(1);
                                }}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="">Any Time</option>
                                {joinYears.map((y) => (
                                    <option key={y} value={String(y)}>
                                        {y}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                </section>

                {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                        {error}
                    </div>
                )}

                {/* Members Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Member No.</th>
                                    <th className="px-5 py-3.5">Member Name</th>
                                    <th className="px-5 py-3.5">Phone</th>
                                    <th className="px-5 py-3.5">Join Date</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Savings Balance</th>
                                    <th className="px-5 py-3.5 text-right">Share Balance</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-12 text-center text-sm text-[#475569] dark:text-[#95ACD4]"
                                        >
                                            <span className="inline-flex items-center gap-2">
                                                <Loader2 className="h-4 w-4 animate-spin text-[#1D5BB8]" />
                                                Loading members...
                                            </span>
                                        </td>
                                    </tr>
                                ) : members.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-10 text-center text-sm text-[#475569] dark:text-[#95ACD4]"
                                        >
                                            No members match your current filters.
                                        </td>
                                    </tr>
                                ) : (
                                    members.map((member) => (
                                        <tr
                                            key={member.member_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {member.member_number}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {member.full_name}
                                                </p>
                                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {member.branch_name}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {member.phone_e164}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {formatDate(member.joined_on)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGES[member.status] ||
                                                        STATUS_BADGES.INACTIVE
                                                        }`}
                                                >
                                                    {STATUS_LABELS[member.status] || member.status}
                                                </span>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(member.savings_balance)}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(member.share_balance)}
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedMember(member)}
                                                    className="font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                >
                                                    View
                                                </button>
                                                <span className="mx-2 text-[#CBD5E1]">|</span>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(member)}
                                                    className="font-medium text-[#475569] hover:text-[#0F294A] hover:underline dark:text-[#95ACD4] dark:hover:text-white"
                                                >
                                                    Edit
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Bar */}
                    <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E2E8F0] px-5 py-3.5 text-xs text-[#475569] sm:flex-row dark:border-[#1E3A5F] dark:text-[#95ACD4]">
                        <p className="tabular-nums">
                            Showing {startRow} to {endRow} of {total.toLocaleString("en-KE")}{" "}
                            members
                        </p>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1 || loading}
                                className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-[#0F294A] hover:bg-[#EFF4FF] disabled:cursor-not-allowed disabled:text-[#94A3B8] disabled:hover:bg-transparent dark:border-white/10 dark:text-white dark:hover:bg-[#183152]"
                            >
                                Previous
                            </button>
                            <span className="tabular-nums rounded-md bg-[#1D5BB8] px-3 py-1.5 font-semibold text-white">
                                {page} / {totalPages}
                            </span>
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                disabled={page >= totalPages || loading}
                                className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-[#0F294A] hover:bg-[#EFF4FF] disabled:cursor-not-allowed disabled:text-[#94A3B8] disabled:hover:bg-transparent dark:border-white/10 dark:text-white dark:hover:bg-[#183152]"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </section>
            </div>

            {/* Member Quick-View Modal */}
            {selectedMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3A5F]">
                            <div>
                                <p className="tabular-nums text-xs font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                    {selectedMember.member_number}
                                </p>
                                <h3 className="text-lg font-semibold text-[#0F294A] dark:text-white">
                                    {selectedMember.full_name}
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    {selectedMember.branch_name}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedMember(null)}
                                aria-label="Close modal"
                                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:text-sm">
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">Phone</p>
                                <p className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {selectedMember.phone_e164}
                                </p>
                            </div>
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">National ID</p>
                                <p className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {selectedMember.national_id_last4
                                        ? `•••• ${selectedMember.national_id_last4}`
                                        : "—"}
                                </p>
                            </div>
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">Email</p>
                                <p className="break-all font-medium text-[#0F294A] dark:text-white">
                                    {selectedMember.email || "—"}
                                </p>
                            </div>
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">Join Date</p>
                                <p className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {formatDate(selectedMember.joined_on)}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#EFF4FF] p-3 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Savings Balance
                                </p>
                                <p className="tabular-nums mt-0.5 text-base font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(selectedMember.savings_balance)}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#EFF4FF] p-3 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Share Capital
                                </p>
                                <p className="tabular-nums mt-0.5 text-base font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(selectedMember.share_balance)}
                                </p>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedMember(null)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:text-white dark:hover:bg-[#183152]"
                            >
                                Close
                            </button>
                            <Link
                                to="/admin/loans/applications"
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                View Loans
                            </Link>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Member Modal */}
            {editingMember && editForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleSaveEdit}
                        className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3A5F]">
                            <div>
                                <p className="tabular-nums text-xs font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                    {editingMember.member_number}
                                </p>
                                <h3 className="text-lg font-semibold text-[#0F294A] dark:text-white">
                                    Edit Member
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingMember(null);
                                    setEditForm(null);
                                }}
                                aria-label="Close modal"
                                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {editError && (
                            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                                {editError}
                            </div>
                        )}

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    First Name
                                </span>
                                <input
                                    type="text"
                                    required
                                    value={editForm.first_name}
                                    onChange={(e) =>
                                        setEditForm((f) => ({ ...f, first_name: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Middle Name
                                </span>
                                <input
                                    type="text"
                                    value={editForm.middle_name}
                                    onChange={(e) =>
                                        setEditForm((f) => ({ ...f, middle_name: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Last Name
                                </span>
                                <input
                                    type="text"
                                    required
                                    value={editForm.last_name}
                                    onChange={(e) =>
                                        setEditForm((f) => ({ ...f, last_name: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Phone
                                </span>
                                <input
                                    type="text"
                                    required
                                    value={editForm.phone_e164}
                                    onChange={(e) =>
                                        setEditForm((f) => ({ ...f, phone_e164: e.target.value }))
                                    }
                                    className="tabular-nums h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block sm:col-span-2">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Email
                                </span>
                                <input
                                    type="email"
                                    value={editForm.email}
                                    onChange={(e) =>
                                        setEditForm((f) => ({ ...f, email: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Member Group
                                </span>
                                <select
                                    value={editForm.branch_id}
                                    onChange={(e) =>
                                        setEditForm((f) => ({ ...f, branch_id: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option value="">Unassigned</option>
                                    {branches.map((b) => (
                                        <option key={b.branch_id} value={String(b.branch_id)}>
                                            {b.branch_name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Status
                                </span>
                                <select
                                    value={editForm.status}
                                    onChange={(e) =>
                                        setEditForm((f) => ({ ...f, status: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    {STATUS_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingMember(null);
                                    setEditForm(null);
                                }}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:text-white dark:hover:bg-[#183152]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {saving ? "Saving..." : "Save Changes"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}