import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Loader2, UserPlus, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const STATUS_BADGE = {
    UNDER_REVIEW: "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300",
    APPRAISAL_DRAFT: "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300",
    SUBMITTED: "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    PENDING_REVIEW: "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    MORE_INFO_NEEDED: "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    AWAITING_COMMITTEE: "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/70 dark:text-blue-300",
    APPROVED: "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    ADJUSTED: "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    DECLINED: "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    RETURNED_FOR_APPRAISAL: "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) => `KSh ${Number(v || 0).toLocaleString("en-KE")}`;
const formatDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" });
};

export default function LoanApplicationsPage() {
    const toast = useToast();
    const [applications, setApplications] = useState([]);
    const [officers, setOfficers] = useState([]);
    const [products, setProducts] = useState([]);
    const [unassignedCount, setUnassignedCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [statusFilter, setStatusFilter] = useState("ALL");
    const [productFilter, setProductFilter] = useState("");
    const [officerFilter, setOfficerFilter] = useState("");
    const [daysFilter, setDaysFilter] = useState("30");
    const [search, setSearch] = useState("");

    const [assigning, setAssigning] = useState(null);
    const [selectedOfficerId, setSelectedOfficerId] = useState("");
    const [assignReason, setAssignReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const loadAll = async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (statusFilter !== "ALL") params.set("status", statusFilter);
            if (productFilter) params.set("loan_product_id", productFilter);
            if (officerFilter) params.set("officer_user_id", officerFilter);
            if (daysFilter && daysFilter !== "0") params.set("days", daysFilter);
            if (search.trim()) params.set("search", search.trim());

            const [appsRes, offRes, polRes] = await Promise.all([
                apiRequest(`/api/admin/loans/applications?${params.toString()}`),
                apiRequest("/api/admin/loans/credit-officers"),
                apiRequest("/api/admin/loans/policies"),
            ]);
            setApplications(appsRes.items || []);
            setUnassignedCount(appsRes.unassigned_count || 0);
            setOfficers(offRes.items || []);
            setProducts(polRes.items || []);
        } catch (err) {
            setError(err.message || "Failed to load loan applications.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, [statusFilter, productFilter, officerFilter, daysFilter]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return applications;
        return applications.filter(
            (a) =>
                a.application_number.toLowerCase().includes(q) ||
                a.member_name.toLowerCase().includes(q) ||
                a.member_number.toLowerCase().includes(q)
        );
    }, [applications, search]);

    const openAssignModal = (app) => {
        setAssigning(app);
        setSelectedOfficerId(
            app.assigned_officer_user_id ? String(app.assigned_officer_user_id) : ""
        );
        setAssignReason("");
    };

    const handleAssignSubmit = async (e) => {
        e.preventDefault();
        if (!assigning || !selectedOfficerId || submitting) return;
        setSubmitting(true);
        try {
            const res = await apiRequest(
                `/api/admin/loans/applications/${assigning.loan_application_id}/assign`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        officer_user_id: Number(selectedOfficerId),
                        reason: assignReason.trim() || undefined,
                    }),
                }
            );
            toast.success(
                "Officer Assigned",
                `${assigning.application_number} assigned to ${res.officer_name}.`
            );
            setAssigning(null);
            await loadAll();
        } catch (err) {
            toast.error("Assignment Failed", err.message || "Could not assign officer.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <StaffLayout
            title="Loan Applications"
            icon={ClipboardList}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Loan Applications" },
            ]}
            subtitle={`Oversee incoming loan requests and dispatch applications to Credit Officers (${unassignedCount} unassigned)`}
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                {/* Filter Bar */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Status
                            </span>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="ALL">All Statuses</option>
                                <option value="SUBMITTED">Submitted</option>
                                <option value="PENDING_REVIEW">Pending Review</option>
                                <option value="UNDER_REVIEW">Under Appraisal</option>
                                <option value="AWAITING_COMMITTEE">Awaiting Committee</option>
                                <option value="APPROVED">Approved</option>
                                <option value="ADJUSTED">Adjusted</option>
                                <option value="DECLINED">Declined</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Loan Product
                            </span>
                            <select
                                value={productFilter}
                                onChange={(e) => setProductFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="">All Products</option>
                                {products.map((p) => (
                                    <option key={p.loan_product_id} value={String(p.loan_product_id)}>
                                        {p.product_name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Assigned Credit Officer
                            </span>
                            <select
                                value={officerFilter}
                                onChange={(e) => setOfficerFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="">All Officers</option>
                                <option value="UNASSIGNED">Unassigned Only</option>
                                {officers.map((o) => (
                                    <option key={o.user_id} value={String(o.user_id)}>
                                        {o.display_name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Submission Date
                            </span>
                            <select
                                value={daysFilter}
                                onChange={(e) => setDaysFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="30">Last 30 Days</option>
                                <option value="90">This Quarter</option>
                                <option value="0">All Time</option>
                            </select>
                        </label>
                    </div>
                </section>

                {/* Queue Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[920px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Application Ref</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5 text-right">Requested Amount</th>
                                    <th className="px-5 py-3.5">Product</th>
                                    <th className="px-5 py-3.5">Submitted</th>
                                    <th className="px-5 py-3.5">Credit Officer</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={8} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                                            Loading loan applications...
                                        </td>
                                    </tr>
                                ) : filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            No loan applications match your filters.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((app) => (
                                        <tr
                                            key={app.loan_application_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {app.application_number}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {app.member_name}
                                                </p>
                                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {app.member_number}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(app.requested_amount)}
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {app.product_name}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {formatDate(app.submitted_at)}
                                            </td>
                                            <td className="px-5 py-4">
                                                {app.officer_name ? (
                                                    <span className="text-[#475569] dark:text-[#C8D6EE]">
                                                        {app.officer_name}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#331200] dark:bg-amber-950/70 dark:text-amber-300">
                                                        Unassigned
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        STATUS_BADGE[app.status] ||
                                                        "bg-slate-100 text-slate-700"
                                                    }`}
                                                >
                                                    {app.status_label}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                <div className="inline-flex items-center gap-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => openAssignModal(app)}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-xs font-medium text-[#0F294A] hover:bg-[#EFF4FF] hover:text-[#1D5BB8] dark:border-white/15 dark:text-[#EBF1FF] dark:hover:bg-[#183152]"
                                                    >
                                                        <UserPlus className="h-3.5 w-3.5" />
                                                        {app.assigned_officer_user_id ? "Reassign" : "Assign"}
                                                    </button>
                                                    <Link
                                                        to={`/admin/loans/appraisal?id=${app.loan_application_id}`}
                                                        className="font-semibold text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                    >
                                                        View
                                                    </Link>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {assigning && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleAssignSubmit}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Assign Credit Officer
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    {assigning.application_number} · {assigning.member_name}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAssigning(null)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Credit Officer
                                </span>
                                <select
                                    required
                                    value={selectedOfficerId}
                                    onChange={(e) => setSelectedOfficerId(e.target.value)}
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option value="">Select active officer...</option>
                                    {officers.map((o) => (
                                        <option key={o.user_id} value={String(o.user_id)}>
                                            {o.display_name} {o.staff_number ? `(${o.staff_number})` : ""}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Dispatch Note (Optional)
                                </span>
                                <textarea
                                    rows={3}
                                    value={assignReason}
                                    onChange={(e) => setAssignReason(e.target.value)}
                                    placeholder="e.g. Prioritise appraisal before Friday committee sitting."
                                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setAssigning(null)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting || !selectedOfficerId}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395] disabled:opacity-60"
                            >
                                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Assign &amp; Notify Officer
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}
