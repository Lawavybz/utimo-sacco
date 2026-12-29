import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    BarChart2,
    CheckCircle2,
    Clock,
    Eye,
    FileText,
    Loader2,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const formatKsh = (v) => `KSh ${Number(v || 0).toLocaleString("en-KE")}`;
const formatDateTime = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleString("en-KE", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
          });
};

export default function LoanAppraisalDetailPage() {
    const [searchParams] = useSearchParams();
    const idParam = searchParams.get("id");

    const [detail, setDetail] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                let targetId = idParam;
                if (!targetId) {
                    const list = await apiRequest("/api/admin/loans/applications?days=0");
                    const first = (list.items || [])[0];
                    if (!first) {
                        if (active) setDetail(null);
                        return;
                    }
                    targetId = String(first.loan_application_id);
                }
                const data = await apiRequest(`/api/admin/loans/applications/${targetId}`);
                if (active) setDetail(data);
            } catch (err) {
                if (active) setError(err.message || "Failed to load application details.");
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, [idParam]);

    const app = detail?.application;
    const summary = detail?.member_summary;
    const appraisal = detail?.appraisal;
    const risk = detail?.risk_assessment;

    return (
        <StaffLayout
            title={app ? `Appraisal Oversight: ${app.application_number}` : "Appraisal Oversight"}
            icon={BarChart2}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Appraisal Oversight" },
            ]}
            headerActions={
                <Link
                    to="/admin/loans/applications"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Applications
                </Link>
            }
        >
            {loading ? (
                <div className="flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white py-20 text-sm text-[#475569] dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading application overview...
                </div>
            ) : error ? (
                <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                    {error}
                </div>
            ) : !app ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569] dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                    No loan applications found yet.
                </div>
            ) : (
                <div className="space-y-5">
                    {/* Applicant Summary Header Card */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                                        {app.member_name}
                                    </h2>
                                    <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300">
                                        {app.status_label}
                                    </span>
                                </div>
                                <p className="mt-1 text-xs text-[#475569] sm:text-sm dark:text-[#95ACD4]">
                                    Member No:{" "}
                                    <span className="tabular-nums font-medium">{app.member_number}</span>{" "}
                                    &middot; Assigned Officer: {app.officer_name}
                                </p>
                            </div>

                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F0FA] px-3 py-1.5 text-xs font-semibold text-[#002E6A] dark:bg-[#183152] dark:text-[#60A5FA]">
                                <Eye className="h-3.5 w-3.5" />
                                Read-Only Oversight (Appraisals submitted in Officer Desk)
                            </span>
                        </div>
                    </section>

                    {/* Main 2-column Appraisal Layout */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <div className="space-y-5 lg:col-span-7">
                            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                                <h3 className="mb-4 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Requested Loan Terms
                                </h3>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    {[
                                        { label: "Principal", value: formatKsh(app.requested_amount) },
                                        { label: "Product", value: app.product_name },
                                        {
                                            label: "Tenor & Rate",
                                            value: `${app.requested_term_months} mo · ${Number(app.annual_interest_rate).toFixed(1)}%`,
                                        },
                                        {
                                            label: "Frequency",
                                            value: (app.repayment_frequency || "DAILY").replace("_", " "),
                                        },
                                    ].map((item) => (
                                        <div
                                            key={item.label}
                                            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-white/10 dark:bg-[#183152]"
                                        >
                                            <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                                {item.label}
                                            </p>
                                            <p className="tabular-nums mt-1 text-sm font-bold text-[#0F294A] dark:text-white">
                                                {item.value}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                        Member Savings &amp; Repayment History
                                    </h3>
                                    {app.maximum_savings_multiplier && (
                                        <span className="text-xs font-semibold text-[#006D30] dark:text-emerald-400">
                                            Policy Cap: {app.maximum_savings_multiplier}&times; Savings
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    <div>
                                        <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                            Savings Balance
                                        </p>
                                        <p className="tabular-nums mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                            {formatKsh(summary?.savings_balance)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                            Share Capital
                                        </p>
                                        <p className="tabular-nums mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                            {formatKsh(summary?.share_capital)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                            Prior Loans Repaid
                                        </p>
                                        <p className="tabular-nums mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                            {summary?.paid_off_loans || 0} / {summary?.total_prior_loans || 0}
                                        </p>
                                    </div>
                                </div>
                            </section>

                            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                                <h3 className="mb-3 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Supporting Documents ({detail.documents.length})
                                </h3>
                                {detail.documents.length === 0 ? (
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        No documents attached to this application.
                                    </p>
                                ) : (
                                    <ul className="space-y-2.5">
                                        {detail.documents.map((doc) => (
                                            <li
                                                key={doc.document_id}
                                                className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs sm:text-[13px] dark:border-white/10 dark:bg-[#183152]"
                                            >
                                                <span className="flex min-w-0 items-center gap-2.5 font-medium text-[#0F294A] dark:text-[#EBF1FF]">
                                                    <FileText className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                                    <span className="truncate">{doc.original_filename}</span>
                                                </span>
                                                <span
                                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        doc.verification_status === "VERIFIED"
                                                            ? "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300"
                                                            : "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300"
                                                    }`}
                                                >
                                                    {doc.verification_status === "VERIFIED" ? (
                                                        <CheckCircle2 className="h-3 w-3" />
                                                    ) : (
                                                        <Clock className="h-3 w-3" />
                                                    )}
                                                    {doc.verification_status}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>

                            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                                <h3 className="mb-3 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Credit Officer Appraisal Notes
                                </h3>
                                {appraisal ? (
                                    <div className="space-y-2 text-xs text-[#475569] sm:text-sm dark:text-[#C8D6EE]">
                                        <p className="font-semibold text-[#0F294A] dark:text-white">
                                            {appraisal.officer_name} ·{" "}
                                            {appraisal.recommendation.replace(/_/g, " ")} (v{appraisal.version_number})
                                        </p>
                                        <p className="leading-relaxed">{appraisal.evidence_summary}</p>
                                        {appraisal.recommended_amount && (
                                            <p className="tabular-nums text-xs font-medium text-[#1D5BB8] dark:text-[#60A5FA]">
                                                Recommended: {formatKsh(appraisal.recommended_amount)} ·{" "}
                                                {appraisal.recommended_term_months || app.requested_term_months} mo
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        No appraisal has been submitted yet by the assigned Credit Officer.
                                    </p>
                                )}
                            </section>
                        </div>

                        {/* RIGHT: Staff-Only ML Risk Assessment Panel */}
                        <aside className="lg:col-span-5">
                            <div className="sticky top-20 rounded-xl border-2 border-[#1D5BB8]/40 bg-white p-5 shadow-sm dark:border-[#60A5FA]/40 dark:bg-[#0F294A]">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <h3 className="flex items-center gap-2 text-base font-semibold text-[#0F294A] dark:text-white">
                                            <BarChart2 className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                            Risk Assessment
                                        </h3>
                                        <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                            Staff-only internal risk estimate
                                        </p>
                                    </div>
                                    <span className="shrink-0 rounded-full bg-[#E6F0FA] px-2.5 py-1 text-[10px] font-semibold text-[#002E6A] dark:bg-[#183152] dark:text-[#60A5FA]">
                                        Decision Support Only
                                    </span>
                                </div>

                                <div className="mt-4 rounded-lg bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#475569] dark:bg-[#183152] dark:text-[#C8D6EE]">
                                    This ML prediction is an advisory estimate only and is{" "}
                                    <strong className="text-[#0F294A] dark:text-white">not</strong>{" "}
                                    an automated lending decision. Credit officers and the committee
                                    hold full decision authority.
                                </div>

                                {risk ? (
                                    <>
                                        <div className="mt-4 grid grid-cols-2 gap-3">
                                            <div className="rounded-xl border border-[#E2E8F0] p-3.5 dark:border-white/10">
                                                <p className="text-[11px] font-medium text-[#475569] dark:text-[#95ACD4]">
                                                    Est. Default Probability
                                                </p>
                                                <p className="tabular-nums mt-1 text-2xl font-bold text-[#0F294A] dark:text-white">
                                                    {risk.default_probability !== null
                                                        ? `${(risk.default_probability * 100).toFixed(1)}%`
                                                        : "—"}
                                                </p>
                                            </div>
                                            <div className="rounded-xl border border-[#E2E8F0] p-3.5 dark:border-white/10">
                                                <p className="text-[11px] font-medium text-[#475569] dark:text-[#95ACD4]">
                                                    Risk Tier
                                                </p>
                                                <p className="mt-1 text-base font-bold text-[#0F294A] dark:text-white">
                                                    {risk.risk_label}
                                                </p>
                                                <p className="text-[10px] text-[#64748B] dark:text-[#95ACD4]">
                                                    {risk.model_name}
                                                </p>
                                            </div>
                                        </div>

                                        {risk.factors?.length > 0 && (
                                            <div className="mt-4">
                                                <p className="mb-2 text-xs font-semibold text-[#0F294A] dark:text-white">
                                                    Top Contributing Factors
                                                </p>
                                                <ul className="space-y-2">
                                                    {risk.factors.map((f) => (
                                                        <li
                                                            key={f.rank_order}
                                                            className="flex items-start justify-between gap-2 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs dark:bg-[#183152]"
                                                        >
                                                            <span className="font-medium text-[#0F294A] dark:text-[#EBF1FF]">
                                                                {f.display_label}
                                                            </span>
                                                            <span
                                                                className={`shrink-0 text-[10px] font-semibold ${
                                                                    f.direction === "INCREASES_RISK"
                                                                        ? "text-[#BF0715] dark:text-rose-400"
                                                                        : "text-[#006D30] dark:text-emerald-400"
                                                                }`}
                                                            >
                                                                {f.direction === "INCREASES_RISK"
                                                                    ? "↑ Risk"
                                                                    : "↓ Risk"}
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        <p className="mt-4 text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                            Assessed: {formatDateTime(risk.assessed_at)}
                                        </p>
                                    </>
                                ) : (
                                    <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-[#FEF3C7] p-3 text-xs text-[#331200] dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                                        <AlertTriangle className="h-4 w-4 shrink-0" />
                                        No ML risk assessment recorded for this application yet.
                                    </div>
                                )}
                            </div>
                        </aside>
                    </div>
                </div>
            )}
        </StaffLayout>
    );
}
