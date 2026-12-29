import { useCallback, useEffect, useState } from "react";
import {
    CheckCircle2,
    Clock,
    ExternalLink,
    FileText,
    Loader2,
    UserCheck,
    X,
    XCircle,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const API_BASE =
    import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const STATUS_LABELS = {
    SUBMITTED: "Pending",
    UNDER_REVIEW: "Under Review",
    MORE_INFO_NEEDED: "More Info",
    APPROVED: "Approved",
    DECLINED: "Declined",
    WITHDRAWN: "Withdrawn",
};

const STATUS_BADGE = {
    SUBMITTED:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    UNDER_REVIEW:
        "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300",
    MORE_INFO_NEEDED:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    APPROVED:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    DECLINED:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    WITHDRAWN:
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
};

const KYC_BADGE = {
    Verified:
        "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300",
    "Action Required":
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    "Awaiting KYC":
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
};

const DOC_TYPE_LABELS = {
    NATIONAL_ID: "National ID (Front/Back)",
    PASSPORT_PHOTO: "Passport Photo",
    KRA_PIN: "KRA PIN / PSV Badge",
};

const formatDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

function getErrorMessage(err, fallback = "Something went wrong.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (typeof err.detail === "string") return err.detail;
    if (typeof err.message === "string") return err.message;
    return fallback;
}

export default function MembershipApplicationsPage() {
    const [applications, setApplications] = useState([]);
    const [pendingCount, setPendingCount] = useState(0);
    const [filter, setFilter] = useState("All");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [successMsg, setSuccessMsg] = useState("");

    const [activeApp, setActiveApp] = useState(null);
    const [decisionNote, setDecisionNote] = useState("");
    const [modalBusy, setModalBusy] = useState(false);
    const [modalError, setModalError] = useState("");

    const loadApplications = useCallback(async (selectedFilter = filter) => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (selectedFilter === "Pending") params.set("status", "PENDING");
            else if (selectedFilter === "Approved") params.set("status", "APPROVED");
            else if (selectedFilter === "Declined") params.set("status", "DECLINED");

            const qs = params.toString();
            const data = await apiRequest(
                `/api/admin/membership-applications${qs ? `?${qs}` : ""}`
            );
            const items = data.items || [];
            setApplications(items);
            setPendingCount(data.pending_count || 0);
            setActiveApp((prev) =>
                prev
                    ? items.find(
                          (a) =>
                              a.membership_application_id ===
                              prev.membership_application_id
                      ) || prev
                    : null
            );
        } catch (err) {
            setError(getErrorMessage(err, "Failed to load membership applications."));
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useEffect(() => {
        loadApplications(filter);
    }, [filter, loadApplications]);

    const openDocument = async (appId, docId) => {
        setModalError("");
        try {
            const token =
                localStorage.getItem("utimo_token") ||
                localStorage.getItem("access_token") ||
                localStorage.getItem("token");
            const res = await fetch(
                `${API_BASE}/api/admin/membership-applications/${appId}/documents/${docId}/file`,
                {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                }
            );
            if (!res.ok) {
                throw new Error("Could not open document file.");
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank", "noopener,noreferrer");
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) {
            setModalError(getErrorMessage(err, "Could not open document."));
        }
    };

    const handleDocStatus = async (appId, docId, verificationStatus) => {
        setModalBusy(true);
        setModalError("");
        try {
            await apiRequest(
                `/api/admin/membership-applications/${appId}/documents/${docId}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ verification_status: verificationStatus }),
                }
            );
            await loadApplications(filter);
        } catch (err) {
            setModalError(getErrorMessage(err, "Failed to update document status."));
        } finally {
            setModalBusy(false);
        }
    };

    const handleDecision = async (decision) => {
        if (!activeApp) return;
        setModalBusy(true);
        setModalError("");
        setSuccessMsg("");
        try {
            const res = await apiRequest(
                `/api/admin/membership-applications/${activeApp.membership_application_id}/decision`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        decision,
                        reason: decisionNote.trim() || null,
                    }),
                }
            );
            if (decision === "APPROVE") {
                setSuccessMsg(
                    `${activeApp.full_name} approved as ${res.member_number}. Login credentials were emailed to ${res.sent_to}.`
                );
            } else {
                setSuccessMsg(
                    `Application ${activeApp.application_number} updated to ${res.status}.`
                );
            }
            setActiveApp(null);
            setDecisionNote("");
            await loadApplications(filter);
        } catch (err) {
            setModalError(getErrorMessage(err, "Could not record decision."));
        } finally {
            setModalBusy(false);
        }
    };

    const isActionable =
        activeApp &&
        !["APPROVED", "DECLINED", "WITHDRAWN"].includes(activeApp.status);
    const allDocsVerified =
        activeApp?.documents?.length > 0 &&
        activeApp.documents.every((d) => d.verification_status === "VERIFIED");

    return (
        <StaffLayout
            title="Membership Applications"
            icon={UserCheck}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Members", path: "/admin/members" },
                { label: "Membership Applications" },
            ]}
            subtitle={`${pendingCount} applicant${pendingCount === 1 ? "" : "s"} awaiting KYC review or approval`}
        >
            <div className="space-y-5">
                {successMsg && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-sm text-[#00210A] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#006D30]" />
                        <span>{successMsg}</span>
                    </div>
                )}

                {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                        {error}
                    </div>
                )}

                {/* Filter Pills */}
                <div className="flex flex-wrap items-center gap-2">
                    {["All", "Pending", "Approved", "Declined"].map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setFilter(tab)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                filter === tab
                                    ? "bg-[#1D5BB8] text-white"
                                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#EFF4FF] dark:border-white/15 dark:bg-[#0F294A] dark:text-[#C8D6EE]"
                            }`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>

                {/* Applications Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Application ID</th>
                                    <th className="px-5 py-3.5">Applicant</th>
                                    <th className="px-5 py-3.5">Member Group</th>
                                    <th className="px-5 py-3.5">Submitted</th>
                                    <th className="px-5 py-3.5">KYC Status</th>
                                    <th className="px-5 py-3.5">Decision</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-12 text-center text-sm text-[#475569] dark:text-[#95ACD4]"
                                        >
                                            <span className="inline-flex items-center gap-2">
                                                <Loader2 className="h-4 w-4 animate-spin text-[#1D5BB8]" />
                                                Loading applications...
                                            </span>
                                        </td>
                                    </tr>
                                ) : applications.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-sm text-[#475569] dark:text-[#95ACD4]"
                                        >
                                            No membership applications found for this filter.
                                        </td>
                                    </tr>
                                ) : (
                                    applications.map((app) => (
                                        <tr
                                            key={app.membership_application_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {app.application_number}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {app.full_name}
                                                </p>
                                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {app.phone_e164}
                                                </p>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {app.branch_name}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {formatDate(app.submitted_at)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        KYC_BADGE[app.kyc_status] ||
                                                        KYC_BADGE["Awaiting KYC"]
                                                    }`}
                                                >
                                                    {app.kyc_status === "Verified" ? (
                                                        <CheckCircle2 className="h-3 w-3" />
                                                    ) : (
                                                        <Clock className="h-3 w-3" />
                                                    )}
                                                    {app.kyc_status}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        STATUS_BADGE[app.status] ||
                                                        STATUS_BADGE.SUBMITTED
                                                    }`}
                                                >
                                                    {STATUS_LABELS[app.status] || app.status}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveApp(app);
                                                        setDecisionNote(app.decision_reason || "");
                                                        setModalError("");
                                                    }}
                                                    className="font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                >
                                                    Review KYC
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {/* Review Modal */}
            {activeApp && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <div className="w-full max-w-xl rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3A5F]">
                            <div>
                                <p className="tabular-nums text-xs font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                    {activeApp.application_number}
                                    {activeApp.resulting_member_number
                                        ? ` · ${activeApp.resulting_member_number}`
                                        : ""}
                                </p>
                                <h3 className="text-lg font-semibold text-[#0F294A] dark:text-white">
                                    {activeApp.full_name}
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    {activeApp.branch_name} &middot; {activeApp.phone_e164} &middot;{" "}
                                    {activeApp.email}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveApp(null)}
                                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {modalError && (
                            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                                {modalError}
                            </div>
                        )}

                        <div className="mt-4 space-y-4">
                            <div>
                                <p className="mb-2 text-xs font-semibold text-[#0F294A] dark:text-white">
                                    Uploaded Documents
                                </p>
                                <ul className="space-y-2">
                                    {activeApp.documents.map((doc) => (
                                        <li
                                            key={doc.document_id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs dark:border-white/10 dark:bg-[#183152]"
                                        >
                                            <div className="flex min-w-0 items-center gap-2">
                                                <FileText className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                                <div className="min-w-0">
                                                    <p className="truncate font-semibold text-[#0F294A] dark:text-white">
                                                        {DOC_TYPE_LABELS[doc.document_type] ||
                                                            doc.document_type}
                                                    </p>
                                                    <p className="truncate text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                        {doc.original_filename} &middot;{" "}
                                                        {doc.verification_status}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openDocument(
                                                            activeApp.membership_application_id,
                                                            doc.document_id
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#0F294A] hover:bg-[#F1F5F9] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                                                >
                                                    <ExternalLink className="h-3 w-3" />
                                                    View
                                                </button>
                                                {isActionable && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={modalBusy}
                                                            onClick={() =>
                                                                handleDocStatus(
                                                                    activeApp.membership_application_id,
                                                                    doc.document_id,
                                                                    "VERIFIED"
                                                                )
                                                            }
                                                            className={`rounded px-2 py-1 text-[11px] font-semibold ${
                                                                doc.verification_status ===
                                                                "VERIFIED"
                                                                    ? "bg-[#006D30] text-white"
                                                                    : "bg-[#DCFCE7] text-[#00210A] hover:opacity-90"
                                                            }`}
                                                        >
                                                            Verify
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={modalBusy}
                                                            onClick={() =>
                                                                handleDocStatus(
                                                                    activeApp.membership_application_id,
                                                                    doc.document_id,
                                                                    "REJECTED"
                                                                )
                                                            }
                                                            className={`rounded px-2 py-1 text-[11px] font-semibold ${
                                                                doc.verification_status ===
                                                                "REJECTED"
                                                                    ? "bg-[#BF0715] text-white"
                                                                    : "bg-[#FEE2E2] text-[#93000B] hover:opacity-90"
                                                            }`}
                                                        >
                                                            Reject
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {isActionable ? (
                                <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        Review Note / Decision Reason
                                    </span>
                                    <textarea
                                        rows={2}
                                        value={decisionNote}
                                        onChange={(e) => setDecisionNote(e.target.value)}
                                        placeholder="Optional note for approval, or reason for decline..."
                                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                    />
                                </label>
                            ) : (
                                activeApp.decision_reason && (
                                    <div className="rounded-lg bg-[#EFF4FF] p-3 text-xs text-[#0F294A] dark:bg-[#183152] dark:text-[#C8D6EE]">
                                        <span className="font-semibold">Decision Note: </span>
                                        {activeApp.decision_reason}
                                    </div>
                                )
                            )}
                        </div>

                        {isActionable && (
                            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                    {allDocsVerified
                                        ? "All KYC docs verified. Approving emails login details to the member."
                                        : "Verify all documents to enable approval."}
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={modalBusy}
                                        onClick={() => handleDecision("DECLINE")}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-[#FEE2E2] px-3.5 py-2 text-xs font-semibold text-[#93000B] hover:opacity-90 disabled:opacity-60"
                                    >
                                        <XCircle className="h-4 w-4" />
                                        Decline
                                    </button>
                                    <button
                                        type="button"
                                        disabled={modalBusy || !allDocsVerified}
                                        onClick={() => handleDecision("APPROVE")}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#006D30] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        {modalBusy ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <CheckCircle2 className="h-4 w-4" />
                                        )}
                                        Approve Member
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </StaffLayout>
    );
}