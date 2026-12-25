import { useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle,
    CheckCircle2,
    Circle,
    Clock,
    FileUp,
    Info,
    Paperclip,
    PlusCircle,
    Trash2,
    Upload,
} from "lucide-react";
import MemberLayout from "../../../components/MemberLayout";

const INITIAL_APPLICATIONS = [
    {
        id: "APP-2026-0891",
        product: "Development Loan",
        amount: 450000,
        term: "24 Months",
        vehicle: "KDA 482B",
        submittedDate: "23 Dec 2026",
        status: "Under Review",
        badgeStyle:
            "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
        steps: [
            { label: "Submitted (23 Dec 2026)", state: "done" },
            { label: "Under Review by SACCO Credit Team", state: "active" },
            { label: "Awaiting Committee Decision", state: "pending" },
        ],
        memberUpdateDate: "25 Dec 2026",
        memberUpdateText:
            "Your payslip and bank statement have been verified. Please ensure Guarantor #2 signs the consent form so your application can proceed to committee review.",
    },
    {
        id: "APP-2026-0840",
        product: "Vehicle Repair Loan",
        amount: 80000,
        term: "12 Months",
        vehicle: "KDB 910F",
        submittedDate: "12 Dec 2026",
        status: "More Information Needed",
        badgeStyle:
            "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        steps: [
            { label: "Submitted (12 Dec 2026)", state: "done" },
            { label: "Additional Document Requested", state: "active" },
            { label: "Awaiting Committee Decision", state: "pending" },
        ],
        memberUpdateDate: "18 Dec 2026",
        memberUpdateText:
            "Please upload a clear copy of your renewed PSV Insurance Certificate for vehicle KDB 910F to resume review.",
        actionRequired: {
            docLabel: "PSV Insurance Certificate",
            vehicle: "KDB 910F",
        },
    },
    {
        id: "APP-2025-0284",
        product: "Development Loan",
        amount: 250000,
        term: "18 Months",
        vehicle: "KDA 482B",
        submittedDate: "10 Nov 2025",
        status: "Approved",
        badgeStyle:
            "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        steps: [
            { label: "Submitted (10 Nov 2025)", state: "done" },
            { label: "Verified by SACCO Credit Team", state: "done" },
            { label: "Approved & Disbursed (15 Nov 2025)", state: "done" },
        ],
        memberUpdateDate: "15 Nov 2025",
        memberUpdateText:
            "Your loan was approved and disbursed as facility LN-2025-0284. View your balance and schedule under Active Loans.",
    },
];

export default function MemberApplicationsPage() {
    const [applications, setApplications] = useState(INITIAL_APPLICATIONS);
    const [selectedId, setSelectedId] = useState("APP-2026-0891");
    const [psvFile, setPsvFile] = useState(null);
    const [uploadSuccess, setUploadSuccess] = useState(false);

    const selected =
        applications.find((app) => app.id === selectedId) || applications[0];

    const handleSubmitExtraDoc = (appId) => {
        if (!psvFile) return;
        setApplications((prev) =>
            prev.map((app) =>
                app.id === appId
                    ? {
                        ...app,
                        status: "Under Review",
                        badgeStyle:
                            "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
                        actionRequired: null,
                        memberUpdateDate: "25 Dec 2026",
                        memberUpdateText: `Thank you! We received "${psvFile.name}". Your application is back under review by the SACCO credit team.`,
                        steps: [
                            app.steps[0],
                            { label: "Under Review by SACCO Credit Team", state: "active" },
                            { label: "Awaiting Committee Decision", state: "pending" },
                        ],
                    }
                    : app
            )
        );
        setUploadSuccess(true);
        setPsvFile(null);
    };

    return (
        <MemberLayout title="My Applications">
            <div className="space-y-5 max-w-5xl">
                {/* Breadcrumb & CTA */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            <Link to="/member" className="hover:text-[#1D5BB8] dark:hover:text-blue-400">
                                Home
                            </Link>{" "}
                            <span className="mx-1">›</span>
                            <span>My Loans</span>
                            <span className="mx-1">›</span>
                            <span className="font-semibold text-[#0F294A] dark:text-white">
                                My Applications
                            </span>
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                            Track the progress of your submitted loan applications.
                        </p>
                    </div>
                    <Link
                        to="/member/loans/apply"
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-sm font-semibold text-white transition-colors"
                    >
                        <PlusCircle className="w-4 h-4" />
                        New Application
                    </Link>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Submitted Applications List */}
                    <div className="lg:col-span-5 space-y-3">
                        <h2 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                            Submitted Applications ({applications.length})
                        </h2>

                        {applications.map((app) => {
                            const isSelected = app.id === selected.id;
                            return (
                                <button
                                    key={app.id}
                                    type="button"
                                    onClick={() => setSelectedId(app.id)}
                                    className={`w-full text-left rounded-xl border p-4 transition-all ${isSelected
                                            ? "border-[#1D5BB8] ring-2 ring-[#1D5BB8]/15 bg-white dark:bg-slate-900"
                                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
                                        }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                                            {app.id}
                                        </span>
                                        <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${app.badgeStyle}`}
                                        >
                                            {app.status}
                                        </span>
                                    </div>
                                    <p className="mt-1.5 text-sm font-semibold text-[#0F294A] dark:text-white tabular-nums">
                                        {app.product} · KSh {app.amount.toLocaleString()}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                        Submitted {app.submittedDate} · Vehicle {app.vehicle}
                                    </p>
                                </button>
                            );
                        })}
                    </div>

                    {/* Application Details & Progress */}
                    <div className="lg:col-span-7 space-y-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                        {selected.id} — {selected.product}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                                        Requested: KSh {selected.amount.toLocaleString()} · {selected.term} ·
                                        Vehicle {selected.vehicle}
                                    </p>
                                </div>
                                <span
                                    className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${selected.badgeStyle}`}
                                >
                                    {selected.status}
                                </span>
                            </div>

                            <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                                    Application Progress
                                </h3>
                                <ol className="space-y-3">
                                    {selected.steps.map((step, idx) => (
                                        <li key={idx} className="flex items-center gap-2.5 text-sm">
                                            {step.state === "done" && (
                                                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#006D30] dark:text-green-400" />
                                            )}
                                            {step.state === "active" && (
                                                <Clock className="w-4 h-4 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                            )}
                                            {step.state === "pending" && (
                                                <Circle className="w-4 h-4 shrink-0 text-slate-300 dark:text-slate-600" />
                                            )}
                                            <span
                                                className={
                                                    step.state === "done"
                                                        ? "font-medium text-[#006D30] dark:text-green-400"
                                                        : step.state === "active"
                                                            ? "font-semibold text-[#1D5BB8] dark:text-blue-400"
                                                            : "text-slate-500 dark:text-slate-400"
                                                }
                                            >
                                                {step.label}
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            </div>

                            <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-3.5">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F294A] dark:text-white mb-1">
                                    <Info className="w-3.5 h-3.5 text-[#1D5BB8] dark:text-blue-400" />
                                    Latest Member Update ({selected.memberUpdateDate})
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {selected.memberUpdateText}
                                </p>
                            </div>
                        </div>

                        {/* Action Required Upload Card */}
                        {applications
                            .filter((app) => app.actionRequired)
                            .map((app) => (
                                <div
                                    key={app.id}
                                    className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/25 p-5 space-y-3"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <AlertCircle className="w-4 h-4 shrink-0 text-[#9B4500] dark:text-amber-400" />
                                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                                Action Required: {app.id}
                                            </h3>
                                        </div>
                                        <span className="rounded-full bg-[#FEF3C7] dark:bg-amber-900/50 px-2.5 py-0.5 text-[11px] font-semibold text-[#9B4500] dark:text-amber-300 whitespace-nowrap">
                                            More Information Needed
                                        </span>
                                    </div>

                                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                        Please upload a clear copy of your renewed{" "}
                                        <strong>{app.actionRequired.docLabel}</strong> for vehicle{" "}
                                        <strong className="tabular-nums">{app.actionRequired.vehicle}</strong>.
                                    </p>

                                    {psvFile ? (
                                        <div className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Paperclip className="w-3.5 h-3.5 shrink-0 text-[#1D5BB8]" />
                                                <span className="text-xs font-medium text-[#0F294A] dark:text-white truncate">
                                                    {psvFile.name}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setPsvFile(null)}
                                                className="p-1 text-slate-400 hover:text-[#BF0715]"
                                                aria-label="Remove file"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-3">
                                            <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg bg-[#E6F0FA] dark:bg-blue-950/60 px-3 py-2 text-xs font-semibold text-[#002E6A] dark:text-blue-300 hover:bg-[#d5e6f8] transition-colors">
                                                <FileUp className="w-3.5 h-3.5" />
                                                Choose File
                                                <input
                                                    type="file"
                                                    accept=".pdf,.jpg,.jpeg,.png"
                                                    className="sr-only"
                                                    onChange={(e) => setPsvFile(e.target.files?.[0] || null)}
                                                />
                                            </label>
                                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                                No file chosen
                                            </span>
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        disabled={!psvFile}
                                        onClick={() => handleSubmitExtraDoc(app.id)}
                                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white transition-colors"
                                    >
                                        <Upload className="w-4 h-4" />
                                        Submit Document
                                    </button>
                                </div>
                            ))}

                        {uploadSuccess && (
                            <div className="flex items-center gap-2 rounded-xl border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-950/40 px-4 py-3 text-xs text-[#006D30] dark:text-green-300">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                Document submitted successfully. Your application status is now{" "}
                                <strong>Under Review</strong>.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </MemberLayout>
    );
}