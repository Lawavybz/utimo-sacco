import { useState } from "react";
import { CheckCircle2, Gavel, Info, Lock } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const CASES = [
    {
        ref: "APP-2026-0887",
        member: "David Ochieng Otieno",
        memberNo: "UTM-01089",
        savings: "KSh 620,000",
        shares: "KSh 150,000",
        requested: "KSh 850,000 · 36 Months",
        requestedMeta: "12.5% p.a. · Est. KSh 28,430/mo",
        recommended: "KSh 750,000 · 30 Months",
        recommendedMeta: "12.5% p.a. · Est. KSh 29,180/mo",
        officer: "Samuel Kiprop",
        officerNote:
            "Member's Kisumu wholesale business cashflow supports KSh 31,500/mo installment. Reducing principal from KSh 850,000 to KSh 750,000 keeps debt-service ratio under 32%.",
        risk: "28.6% Moderate",
        riskClass:
            "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
        riskNote:
            "Model Utimo-PD v2.4 · Seasonal Q1 revenue dip noted; offset by 4-year SACCO tenure.",
        product: "Business Expansion",
        amountShort: "KSh 850,000",
    },
    {
        ref: "APP-2026-0885",
        member: "Beatrice Muthoni Karanja",
        memberNo: "UTM-01012",
        savings: "KSh 410,000",
        shares: "KSh 110,000",
        requested: "KSh 600,000 · 24 Months",
        requestedMeta: "12.0% p.a. · Est. KSh 28,244/mo",
        recommended: "KSh 600,000 · 24 Months",
        recommendedMeta: "12.0% p.a. · Est. KSh 28,244/mo",
        officer: "Esther Muthoni",
        officerNote: "Full collateral coverage and clean repayment history.",
        risk: "11.4% Low",
        riskClass:
            "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
        riskNote: "Model Utimo-PD v2.4 · Strong savings regularity.",
        product: "Development Loan",
        amountShort: "KSh 600,000",
    },
    {
        ref: "APP-2026-0881",
        member: "Joseph Kipchoge Ruto",
        memberNo: "UTM-00921",
        savings: "KSh 390,000",
        shares: "KSh 105,000",
        requested: "KSh 1,200,000 · 36 Months",
        requestedMeta: "13.0% p.a. · Est. KSh 40,430/mo",
        recommended: "KSh 900,000 · 36 Months",
        recommendedMeta: "13.0% p.a. · Est. KSh 30,320/mo",
        officer: "Samuel Kiprop",
        officerNote: "Adjusted principal recommended to keep DTI below 35%.",
        risk: "41.8% Elevated",
        riskClass:
            "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
        riskNote: "Model Utimo-PD v2.4 · Existing external obligations elevate DTI.",
        product: "Agribusiness",
        amountShort: "KSh 1,200,000",
    },
    {
        ref: "APP-2026-0876",
        member: "Mary Njambi Waweru",
        memberNo: "UTM-01178",
        savings: "KSh 280,000",
        shares: "KSh 75,000",
        requested: "KSh 350,000 · 18 Months",
        requestedMeta: "12.0% p.a. · Est. KSh 21,340/mo",
        recommended: "KSh 350,000 · 18 Months",
        recommendedMeta: "12.0% p.a. · Est. KSh 21,340/mo",
        officer: "Esther Muthoni",
        officerNote: "Low risk profile with verified payroll check-off.",
        risk: "9.8% Low",
        riskClass:
            "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
        riskNote: "Model Utimo-PD v2.4 · Zero arrears history.",
        product: "Development Loan",
        amountShort: "KSh 350,000",
    },
];

export default function CommitteeDecisionsPage() {
    const [selectedRef, setSelectedRef] = useState(CASES[0].ref);
    const [reason, setReason] = useState("");
    const [notice, setNotice] = useState("");
    const [history, setHistory] = useState([
        {
            actor: "Samuel Kiprop",
            text: "submitted appraisal recommendation (Adjust to KSh 750,000)",
            time: "25 Dec 2026, 09:18",
        },
        {
            actor: "System",
            text: "generated ML risk estimate (28.6% Moderate, v2.4)",
            time: "24 Dec 2026, 15:40",
        },
        {
            actor: "David Ochieng Otieno",
            text: "submitted loan application",
            time: "21 Dec 2026, 11:05",
        },
    ]);

    const activeCase = CASES.find((c) => c.ref === selectedRef) || CASES[0];

    const recordDecision = (decision) => {
        if (!reason.trim()) {
            setNotice("Please enter a mandatory committee rationale before recording a decision.");
            return;
        }
        setHistory((prev) => [
            {
                actor: "Beatrice Njeri (Committee)",
                text: `recorded "${decision}" on ${activeCase.ref}: ${reason.trim()}`,
                time: "25 Dec 2026, Just now",
            },
            ...prev,
        ]);
        setNotice(`Decision "${decision}" recorded for ${activeCase.ref}.`);
        setReason("");
    };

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
                    Restricted Committee Queue
                </span>
            }
        >
            <div className="space-y-5">
                {/* Authority Notice */}
                <div className="flex items-start gap-2.5 rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA] p-3.5 text-xs text-[#002E6A] sm:text-[13px] dark:border-[#60A5FA]/30 dark:bg-[#183152] dark:text-[#EBF1FF]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    <p>
                        <strong>Committee Authority Notice:</strong> You are recording a
                        binding credit committee decision. The ML default prediction is an
                        estimate only for decision support and does not approve, adjust, or
                        decline any loan.
                    </p>
                </div>

                {notice && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        {notice}
                    </div>
                )}

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* LEFT: Queue list */}
                    <div className="space-y-2.5 lg:col-span-4">
                        <div className="flex items-center justify-between px-1">
                            <h2 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                Awaiting Committee ({CASES.length})
                            </h2>
                            <span className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                Sorted by date
                            </span>
                        </div>

                        {CASES.map((item) => {
                            const isSelected = item.ref === activeCase.ref;
                            return (
                                <button
                                    key={item.ref}
                                    type="button"
                                    onClick={() => {
                                        setSelectedRef(item.ref);
                                        setNotice("");
                                    }}
                                    className={`w-full rounded-xl border p-4 text-left transition-all ${isSelected
                                            ? "border-[#1D5BB8] bg-[#EFF4FF] shadow-xs dark:border-[#60A5FA] dark:bg-[#183152]"
                                            : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1] dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                                        }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="tabular-nums text-[11px] font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {item.ref}
                                        </span>
                                        <span
                                            className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.riskClass}`}
                                        >
                                            {item.risk}
                                        </span>
                                    </div>
                                    <p className="mt-1.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                                        {item.member}
                                    </p>
                                    <p className="tabular-nums mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                                        {item.amountShort} &middot; {item.product}
                                    </p>
                                </button>
                            );
                        })}
                    </div>

                    {/* RIGHT: Case Detail & Decision Form */}
                    <div className="space-y-5 lg:col-span-8">
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <h3 className="text-base font-bold text-[#0F294A] sm:text-lg dark:text-white">
                                        {activeCase.ref} &mdash; {activeCase.member}
                                    </h3>
                                    <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Member {activeCase.memberNo} &middot; Savings:{" "}
                                        {activeCase.savings} &middot; Shares: {activeCase.shares}
                                    </p>
                                </div>
                                <span className="rounded-full bg-[#E6F0FA] px-2.5 py-0.5 text-[11px] font-semibold text-[#002E6A] dark:bg-blue-950/70 dark:text-blue-300">
                                    Awaiting Committee
                                </span>
                            </div>

                            <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs dark:border-white/10 dark:bg-[#183152]">
                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                    Credit Officer Recommendation ({activeCase.officer})
                                </p>
                                <p className="mt-1 text-[#475569] dark:text-[#C8D6EE]">
                                    {activeCase.officerNote}
                                </p>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="rounded-lg border border-[#E2E8F0] p-3.5 dark:border-white/10">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:text-[#95ACD4]">
                                        Requested Terms
                                    </p>
                                    <p className="tabular-nums mt-1 text-sm font-bold text-[#0F294A] dark:text-white">
                                        {activeCase.requested}
                                    </p>
                                    <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                        {activeCase.requestedMeta}
                                    </p>
                                </div>
                                <div className="rounded-lg border border-[#1D5BB8]/40 bg-[#EFF4FF] p-3.5 dark:border-[#60A5FA]/40 dark:bg-[#183152]">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1D5BB8] dark:text-[#60A5FA]">
                                        Recommended Terms
                                    </p>
                                    <p className="tabular-nums mt-1 text-sm font-bold text-[#0F294A] dark:text-white">
                                        {activeCase.recommended}
                                    </p>
                                    <p className="tabular-nums text-xs text-[#475569] dark:text-[#C8D6EE]">
                                        {activeCase.recommendedMeta}
                                    </p>
                                </div>
                            </div>

                            <div className="mt-3 rounded-lg border border-[#E2E8F0] p-3.5 text-xs dark:border-white/10">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold text-[#0F294A] dark:text-white">
                                        Risk Estimate (Decision Support)
                                    </span>
                                    <span
                                        className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-semibold ${activeCase.riskClass}`}
                                    >
                                        {activeCase.risk}
                                    </span>
                                </div>
                                <p className="mt-1 text-[#475569] dark:text-[#C8D6EE]">
                                    {activeCase.riskNote}
                                </p>
                            </div>
                        </section>

                        {/* Decision Form */}
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Record Committee Decision
                            </h3>
                            <label className="mt-3 block">
                                <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Decision or Adjustment Reason{" "}
                                    <span className="text-[#BF0715]">*</span>
                                </span>
                                <textarea
                                    rows={3}
                                    value={reason}
                                    onChange={(e) => setReason(e.target.value)}
                                    placeholder="Enter mandatory committee rationale (required for approval, adjustment, or decline)..."
                                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>

                            <div className="mt-4 flex flex-wrap justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => recordDecision("Declined")}
                                    className="rounded-lg bg-[#BF0715] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                                >
                                    Decline
                                </button>
                                <button
                                    type="button"
                                    onClick={() => recordDecision("Adjusted Terms")}
                                    className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    Adjust Terms
                                </button>
                                <button
                                    type="button"
                                    onClick={() => recordDecision("Approved")}
                                    className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004395]"
                                >
                                    Approve Loan
                                </button>
                            </div>
                        </section>

                        {/* History */}
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <h3 className="mb-3 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Application Decision History
                            </h3>
                            <ul className="divide-y divide-[#E2E8F0] text-xs dark:divide-[#1E3A5F]">
                                {history.map((h, i) => (
                                    <li
                                        key={`${h.time}-${i}`}
                                        className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-center"
                                    >
                                        <p className="text-[#475569] dark:text-[#C8D6EE]">
                                            <strong className="text-[#0F294A] dark:text-white">
                                                {h.actor}
                                            </strong>{" "}
                                            {h.text}
                                        </p>
                                        <span className="tabular-nums shrink-0 text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                            {h.time}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </div>
                </div>
            </div>
        </StaffLayout>
    );
}