import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    CheckCircle2,
    ClipboardCheck,
    FileText,
} from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";

const POLICY_CHECKS = [
    {
        title: "Membership Tenure (≥ 12 Months)",
        detail: "Joined 14 Mar 2022 (45 months)",
        status: "Pass",
    },
    {
        title: "3× Savings Multiplier Limit",
        detail: "Eligible up to KSh 1,455,600",
        status: "Pass",
    },
    {
        title: "Combined Debt Service Ratio",
        detail: "38% of net route income (40% policy cap)",
        status: "Needs Review",
    },
    {
        title: "Guarantor #2 Signed Consent",
        detail: "Missing signed consent form",
        status: "Not Met",
    },
];

const INITIAL_DOCS = [
    { id: "bank", name: "6-Month Bank & M-Pesa Statement", status: "Verified" },
    { id: "quote", name: "Vehicle Valuation & Repair Quote", status: "Verified" },
    { id: "psv", name: "PSV Insurance Certificate", status: "Pending Review" },
    { id: "g2", name: "Guarantor #2 Consent Form", status: "Missing" },
];

function badgeClass(status) {
    switch (status) {
        case "Pass":
        case "Verified":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "Needs Review":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "Pending Review":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        default:
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
    }
}

export default function OfficerApplicationDetailPage() {
    const { id = "APP-2026-0891" } = useParams();
    const [docs, setDocs] = useState(INITIAL_DOCS);

    const markVerified = (docId) => {
        setDocs((prev) =>
            prev.map((d) => (d.id === docId ? { ...d, status: "Verified" } : d))
        );
    };

    return (
        <OfficerLayout
            title={id}
            icon={ClipboardCheck}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Appraisal Queue", path: "/officer/queue" },
                { label: id, path: `/officer/applications/${id}` },
            ]}
            headerActions={
                <div className="flex flex-wrap gap-2">
                    <Link
                        to={`/officer/applications/${id}/request-info`}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                    >
                        Request More Info
                    </Link>
                    <Link
                        to={`/officer/applications/${id}/appraisal`}
                        className="rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                    >
                        Appraise & Recommend
                    </Link>
                </div>
            }
        >
            <div className="space-y-5">
                {/* Application Summary Banner */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-[#0F294A] dark:text-white">
                                Grace Wanjiku Mwangi (UTM-01042)
                            </h2>
                            <span className="rounded-full bg-[#E0F2FE] dark:bg-sky-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#006399] dark:text-sky-300">
                                Under Review
                            </span>
                            <span className="rounded-full bg-[#DCFCE7] dark:bg-green-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:text-green-300">
                                Assessment Complete
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Route 105 — Kikuyu / Nairobi · Vehicle KDA 482B · Submitted 23 Dec 2026
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-6 text-left md:text-right">
                        <div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Requested Amount
                            </p>
                            <p className="text-lg font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh 450,000
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Product & Term
                            </p>
                            <p className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Development · 24 Mo
                            </p>
                        </div>
                    </div>
                </section>

                <OfficerAppTabs appId={id} />

                {/* 2-Column Main Content */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left Column */}
                    <div className="lg:col-span-7 space-y-5">
                        {/* Application Overview */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                Application Overview
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Loan Purpose</p>
                                    <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                        Engine Overhaul & PSV Bodywork (KDA 482B)
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Repayment Source</p>
                                    <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                        Daily Route 105 Matatu Check-off
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Guarantor #1</p>
                                    <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                        David Ochieng (UTM-01089) ·{" "}
                                        <span className="text-[#006D30] dark:text-green-400">Verified</span>
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Guarantor #2</p>
                                    <p className="font-semibold text-[#9B4500] dark:text-amber-400 mt-0.5">
                                        Amina Hassan (UTM-01154) · Consent Pending
                                    </p>
                                </div>
                            </div>
                        </section>

                        {/* Member Financial History */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Member Financial History
                                </h3>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    As of 26 Dec 2026
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Savings Balance
                                    </p>
                                    <p className="mt-1 text-sm font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh 485,200
                                    </p>
                                </div>
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Share Capital
                                    </p>
                                    <p className="mt-1 text-sm font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh 120,000
                                    </p>
                                </div>
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Active Loan
                                    </p>
                                    <p className="mt-1 text-sm font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh 142,800
                                    </p>
                                </div>
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Current Arrears
                                    </p>
                                    <p className="mt-1 text-sm font-bold tabular-nums text-[#006D30] dark:text-green-400">
                                        KSh 0
                                    </p>
                                </div>
                            </div>

                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                Consistent monthly contributions averaging{" "}
                                <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                    KSh 24,200/mo
                                </strong>{" "}
                                over the last 6 months. Existing loan{" "}
                                <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                    LN-2025-0284
                                </strong>{" "}
                                has 8 of 18 installments paid on time with zero late penalties.
                            </p>
                        </section>
                    </div>

                    {/* Right Column */}
                    <div className="lg:col-span-5 space-y-5">
                        {/* Eligibility & Policy Checks */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                Eligibility & Policy Checks
                            </h3>
                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {POLICY_CHECKS.map((check) => (
                                    <div
                                        key={check.title}
                                        className="py-2.5 flex items-start justify-between gap-2"
                                    >
                                        <div>
                                            <p className="text-xs font-semibold text-[#0F294A] dark:text-white">
                                                {check.title}
                                            </p>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                {check.detail}
                                            </p>
                                        </div>
                                        <span
                                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${badgeClass(
                                                check.status
                                            )}`}
                                        >
                                            {check.status}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* Supporting Documents */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                <FileText className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Supporting Documents
                                </h3>
                            </div>

                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {docs.map((doc) => (
                                    <div
                                        key={doc.id}
                                        className="py-2.5 flex items-center justify-between gap-2"
                                    >
                                        <p className="text-xs font-medium text-[#0F294A] dark:text-white">
                                            {doc.name}
                                        </p>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {doc.status === "Pending Review" && (
                                                <button
                                                    type="button"
                                                    onClick={() => markVerified(doc.id)}
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                                >
                                                    <CheckCircle2 className="h-3 w-3" />
                                                    Verify
                                                </button>
                                            )}
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${badgeClass(
                                                    doc.status
                                                )}`}
                                            >
                                                {doc.status}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </OfficerLayout>
    );
}