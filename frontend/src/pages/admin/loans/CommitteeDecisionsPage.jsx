import { useEffect, useState } from "react";
import { Gavel, Info, Loader2, Lock } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const RISK_CLASS = {
    LOW: "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    MEDIUM: "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    HIGH: "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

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

export default function CommitteeDecisionsPage() {
    const [cases, setCases] = useState([]);
    const [awaitingCount, setAwaitingCount] = useState(0);
    const [selectedId, setSelectedId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const data = await apiRequest("/api/admin/loans/committee-decisions");
                const items = data.items || [];
                if (active) {
                    setCases(items);
                    setAwaitingCount(data.awaiting_count || 0);
                    setSelectedId(items[0]?.loan_application_id || null);
                }
            } catch (err) {
                if (active) setError(err.message || "Failed to load committee decisions.");
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, []);

    const activeCase =
        cases.find((c) => c.loan_application_id === selectedId) || cases[0] || null;

    return (
        <StaffLayout
            title="Committee Decisions"
            icon={Gavel}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Committee Decisions" },
            ]}
            headerActions={
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F294A] px-3 py-1.5 text-[11px] font-semibold text-white dark:bg-[#1D5BB8]">
                    <Lock className="h-3.5 w-3.5" />
                    Read-Only Audit View
                </span>
            }
        >
            <div className="space-y-5">
                <div className="flex items-start gap-2.5 rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA] p-3.5 text-xs text-[#002E6A] sm:text-[13px] dark:border-[#60A5FA]/30 dark:bg-[#183152] dark:text-[#EBF1FF]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    <p>
                        <strong>Separation of Duties:</strong> Binding loan approvals,
                        adjustments, and declines are voted and recorded exclusively in the{" "}
                        <strong>Credit Committee Portal</strong>. This Admin view provides
                        full oversight and audit traceability.
                    </p>
                </div>

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white py-20 text-sm text-[#475569] dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Loading committee queue...
                    </div>
                ) : cases.length === 0 ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569] dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        No applications have reached the Credit Committee yet.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        {/* LEFT: Queue list */}
                        <div className="space-y-2.5 lg:col-span-4">
                            <div className="flex items-center justify-between px-1">
                                <h2 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                    Committee Queue ({awaitingCount} awaiting)
                                </h2>
                                <span className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                    {cases.length} total
                                </span>
                            </div>

                            {cases.map((item) => {
                                const isSelected =
                                    item.loan_application_id === activeCase?.loan_application_id;
                                return (
                                    <button
                                        key={item.loan_application_id}
                                        type="button"
                                        onClick={() => setSelectedId(item.loan_application_id)}
                                        className={`w-full rounded-xl border p-4 text-left transition-all ${
                                            isSelected
                                                ? "border-[#1D5BB8] bg-[#EFF4FF] shadow-xs dark:border-[#60A5FA] dark:bg-[#183152]"
                                                : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1] dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="tabular-nums text-[11px] font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {item.application_number}
                                            </span>
                                            <span
                                                className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                    RISK_CLASS[item.risk_tier] ||
                                                    "bg-slate-100 text-slate-600"
                                                }`}
                                            >
                                                {item.default_probability !== null
                                                    ? `${(item.default_probability * 100).toFixed(1)}% ${item.risk_label.replace(" Risk", "")}`
                                                    : item.risk_label}
                                            </span>
                                        </div>
                                        <p className="mt-1.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                                            {item.member_name}
                                        </p>
                                        <p className="tabular-nums mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                                            {formatKsh(item.requested_amount)} &middot;{" "}
                                            {item.product_name}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>

                        {/* RIGHT: Case Detail & Recorded Decision */}
                        {activeCase && (
                            <div className="space-y-5 lg:col-span-8">
                                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <h3 className="text-base font-bold text-[#0F294A] sm:text-lg dark:text-white">
                                                {activeCase.application_number} &mdash;{" "}
                                                {activeCase.member_name}
                                            </h3>
                                            <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                Member {activeCase.member_number} &middot; Officer:{" "}
                                                {activeCase.officer_name}
                                            </p>
                                        </div>
                                        <span className="rounded-full bg-[#E6F0FA] px-2.5 py-0.5 text-[11px] font-semibold text-[#002E6A] dark:bg-blue-950/70 dark:text-blue-300">
                                            {activeCase.app_status_label}
                                        </span>
                                    </div>

                                    {activeCase.evidence_summary && (
                                        <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs dark:border-white/10 dark:bg-[#183152]">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                Credit Officer Recommendation ({activeCase.officer_name})
                                            </p>
                                            <p className="mt-1 text-[#475569] dark:text-[#C8D6EE]">
                                                {activeCase.evidence_summary}
                                            </p>
                                        </div>
                                    )}

                                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div className="rounded-lg border border-[#E2E8F0] p-3.5 dark:border-white/10">
                                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:text-[#95ACD4]">
                                                Requested Terms
                                            </p>
                                            <p className="tabular-nums mt-1 text-sm font-bold text-[#0F294A] dark:text-white">
                                                {formatKsh(activeCase.requested_amount)} &middot;{" "}
                                                {activeCase.requested_term_months} Months
                                            </p>
                                            <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {Number(activeCase.annual_interest_rate).toFixed(1)}% p.a.
                                            </p>
                                        </div>
                                        <div className="rounded-lg border border-[#1D5BB8]/40 bg-[#EFF4FF] p-3.5 dark:border-[#60A5FA]/40 dark:bg-[#183152]">
                                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1D5BB8] dark:text-[#60A5FA]">
                                                Recommended Terms
                                            </p>
                                            <p className="tabular-nums mt-1 text-sm font-bold text-[#0F294A] dark:text-white">
                                                {activeCase.recommended_amount
                                                    ? `${formatKsh(activeCase.recommended_amount)} · ${
                                                          activeCase.recommended_term_months ||
                                                          activeCase.requested_term_months
                                                      } Months`
                                                    : "Pending Officer Appraisal"}
                                            </p>
                                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {activeCase.recommendation
                                                    ? activeCase.recommendation.replace(/_/g, " ")
                                                    : "—"}
                                            </p>
                                        </div>
                                    </div>
                                </section>

                                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                                    <h4 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                        Recorded Committee Decision &amp; Votes
                                    </h4>
                                    {!activeCase.decision ? (
                                        <p className="mt-2 text-xs text-[#475569] dark:text-[#95ACD4]">
                                            No committee decision has been recorded yet. Committee
                                            members will review and vote on this application from the
                                            Committee Portal.
                                        </p>
                                    ) : (
                                        <div className="mt-3 space-y-3 text-xs">
                                            <div className="rounded-lg bg-[#F8FAFC] p-3.5 dark:bg-[#183152]">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    Outcome: {activeCase.decision.outcome} (Round{" "}
                                                    {activeCase.decision.decision_round})
                                                </p>
                                                {activeCase.decision.approved_amount && (
                                                    <p className="tabular-nums mt-1 text-[#1D5BB8] dark:text-[#60A5FA]">
                                                        Approved:{" "}
                                                        {formatKsh(activeCase.decision.approved_amount)}{" "}
                                                        · {activeCase.decision.approved_term_months} mo
                                                    </p>
                                                )}
                                                <p className="mt-2 text-[#475569] dark:text-[#C8D6EE]">
                                                    {activeCase.decision.internal_reason}
                                                </p>
                                                <p className="mt-2 text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                    Recorded by {activeCase.decision.recorded_by_name}{" "}
                                                    on {formatDateTime(activeCase.decision.recorded_at)}
                                                </p>
                                            </div>

                                            {activeCase.decision.votes?.length > 0 && (
                                                <div>
                                                    <p className="mb-1.5 font-semibold text-[#0F294A] dark:text-white">
                                                        Individual Votes
                                                    </p>
                                                    <ul className="space-y-1.5">
                                                        {activeCase.decision.votes.map((v, idx) => (
                                                            <li
                                                                key={idx}
                                                                className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 dark:border-white/10"
                                                            >
                                                                <div>
                                                                    <span className="font-medium text-[#0F294A] dark:text-white">
                                                                        {v.member_name}
                                                                    </span>
                                                                    {v.reason && (
                                                                        <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                                            {v.reason}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <span className="rounded-full bg-[#E6F0FA] px-2.5 py-0.5 text-[10px] font-semibold text-[#002E6A] dark:bg-blue-950/70 dark:text-blue-300">
                                                                    {v.vote}
                                                                </span>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </StaffLayout>
    );
}
