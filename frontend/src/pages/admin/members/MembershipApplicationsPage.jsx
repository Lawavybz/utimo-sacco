import { useState } from "react";
import {
    CheckCircle2,
    Clock,
    FileText,
    UserCheck,
    X,
    XCircle,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_APPLICATIONS = [
    {
        id: "M-APP-2026-041",
        name: "Samuel Njuguna Kariuki",
        phone: "+254 714 221 908",
        group: "Nairobi Teachers",
        submitted: "25 Dec 2026",
        kycStatus: "Awaiting KYC",
        status: "Pending",
        docs: ["National ID (Front/Back)", "Passport Photo", "Payslip"],
        note: "Waiting for HR employment confirmation letter.",
    },
    {
        id: "M-APP-2026-040",
        name: "Mercy Jelagat Kiprono",
        phone: "+254 728 504 112",
        group: "Eldoret Dairy",
        submitted: "24 Dec 2026",
        kycStatus: "Verified",
        status: "Pending",
        docs: ["National ID (Front/Back)", "Passport Photo", "KRA PIN"],
        note: "All KYC documents verified by intake desk.",
    },
    {
        id: "M-APP-2026-039",
        name: "Hassan Ali Omar",
        phone: "+254 705 883 241",
        group: "Mombasa Coastal",
        submitted: "23 Dec 2026",
        kycStatus: "Awaiting KYC",
        status: "Pending",
        docs: ["National ID (Front/Back)", "Passport Photo"],
        note: "KRA PIN certificate pending upload.",
    },
    {
        id: "M-APP-2026-038",
        name: "Linet Moraa Nyambane",
        phone: "+254 791 340 612",
        group: "Kisumu Traders",
        submitted: "22 Dec 2026",
        kycStatus: "Verified",
        status: "Pending",
        docs: ["National ID (Front/Back)", "Passport Photo", "Business Permit"],
        note: "Ready for final admin approval.",
    },
    {
        id: "M-APP-2026-037",
        name: "Brian Kibet Too",
        phone: "+254 723 998 145",
        group: "Kiambu Agribusiness",
        submitted: "21 Dec 2026",
        kycStatus: "Awaiting KYC",
        status: "Pending",
        docs: ["National ID (Front/Back)"],
        note: "Missing passport photo and KRA PIN.",
    },
];

const STATUS_BADGE = {
    Pending:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Approved:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Declined:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const KYC_BADGE = {
    Verified:
        "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300",
    "Awaiting KYC":
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
};

export default function MembershipApplicationsPage() {
    const [applications, setApplications] = useState(INITIAL_APPLICATIONS);
    const [filter, setFilter] = useState("All");
    const [activeApp, setActiveApp] = useState(null);

    const updateStatus = (id, newStatus) => {
        setApplications((prev) =>
            prev.map((app) => (app.id === id ? { ...app, status: newStatus } : app))
        );
        setActiveApp(null);
    };

    const pendingCount = applications.filter((a) => a.status === "Pending").length;
    const visibleApps =
        filter === "All"
            ? applications
            : applications.filter((a) => a.status === filter);

    return (
        <StaffLayout
            title="Membership Applications"
            icon={UserCheck}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Members", path: "/admin/members" },
                { label: "Membership Applications" },
            ]}
            subtitle={`${pendingCount} applicants awaiting KYC review or approval`}
        >
            <div className="space-y-5">
                {/* Filter Pills */}
                <div className="flex flex-wrap items-center gap-2">
                    {["All", "Pending", "Approved", "Declined"].map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setFilter(tab)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${filter === tab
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
                                {visibleApps.map((app) => (
                                    <tr
                                        key={app.id}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {app.id}
                                        </td>
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {app.name}
                                            </p>
                                            <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {app.phone}
                                            </p>
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {app.group}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {app.submitted}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${KYC_BADGE[app.kycStatus]
                                                    }`}
                                            >
                                                {app.kycStatus === "Verified" ? (
                                                    <CheckCircle2 className="h-3 w-3" />
                                                ) : (
                                                    <Clock className="h-3 w-3" />
                                                )}
                                                {app.kycStatus}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[app.status]
                                                    }`}
                                            >
                                                {app.status}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                            <button
                                                type="button"
                                                onClick={() => setActiveApp(app)}
                                                className="font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                            >
                                                Review KYC
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {/* Review Modal */}
            {activeApp && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3A5F]">
                            <div>
                                <p className="tabular-nums text-xs font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                    {activeApp.id}
                                </p>
                                <h3 className="text-lg font-semibold text-[#0F294A] dark:text-white">
                                    {activeApp.name}
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    {activeApp.group} &middot; {activeApp.phone}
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

                        <div className="mt-4 space-y-4">
                            <div>
                                <p className="mb-2 text-xs font-semibold text-[#0F294A] dark:text-white">
                                    Uploaded Documents
                                </p>
                                <ul className="space-y-2">
                                    {activeApp.docs.map((doc) => (
                                        <li
                                            key={doc}
                                            className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F294A] dark:border-white/10 dark:bg-[#183152] dark:text-[#EBF1FF]"
                                        >
                                            <FileText className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                            {doc}
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="rounded-lg bg-[#EFF4FF] p-3 text-xs text-[#0F294A] dark:bg-[#183152] dark:text-[#C8D6EE]">
                                <span className="font-semibold">Intake Note: </span>
                                {activeApp.note}
                            </div>
                        </div>

                        <div className="mt-6 flex flex-wrap justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => updateStatus(activeApp.id, "Declined")}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-[#FEE2E2] px-3.5 py-2 text-xs font-semibold text-[#93000B] hover:opacity-90"
                            >
                                <XCircle className="h-4 w-4" />
                                Decline
                            </button>
                            <button
                                type="button"
                                onClick={() => updateStatus(activeApp.id, "Approved")}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#006D30] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                            >
                                <CheckCircle2 className="h-4 w-4" />
                                Approve Member
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </StaffLayout>
    );
}