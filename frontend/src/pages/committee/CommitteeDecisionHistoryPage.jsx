import { useMemo, useState } from "react";
import {
    Search,
    Lock,
    Calendar,
    FileCheck2,
    Activity,
    History,
} from "lucide-react";
import PageHeader from "../../components/PageHeader";
import CommitteeLayout from "../../components/CommitteeLayout";

const HISTORY_RECORDS = [
    {
        decisionId: "DEC-2026-0411",
        appId: "APP-2026-0827",
        memberName: "John Mwangi",
        memberId: "UTM-00508",
        product: "Development Loan",
        requested: "KSh 480,000",
        decidedAmount: "KSh 400,000",
        term: "24 Months",
        outcome: "Adjusted",
        decidedDate: "23 Dec 2026",
        period: "December 2026",
        riskSummary: "13.2% PD (Moderate Risk) · Model Utimo-PD-v2.4.1 · Complete Data",
        reason:
            "Adjusted from KSh 480,000 to KSh 400,000 to keep Debt Service Ratio within 40% cap based on verified monthly deposits.",
        amendmentNote: "24 Dec 2026 — Disbursement memo transmitted to Finance desk.",
        recordedBy: "Margaret Muthoni (CC-003)",
    },
    {
        decisionId: "DEC-2026-0415",
        appId: "APP-2026-0831",
        memberName: "Esther Nyambura",
        memberId: "UTM-00719",
        product: "Emergency Vehicle Repair",
        requested: "KSh 300,000",
        decidedAmount: "KSh 300,000",
        term: "18 Months",
        outcome: "Approved",
        decidedDate: "24 Dec 2026",
        period: "December 2026",
        riskSummary: "7.8% PD (Low Risk) · Model Utimo-PD-v2.4.1 · Complete Data",
        reason:
            "Strong repayment history across two prior loans and active daily remittance standing order on Route 105.",
        amendmentNote: "No subsequent amendments recorded.",
        recordedBy: "Margaret Muthoni (CC-003)",
    },
    {
        decisionId: "DEC-2026-0404",
        appId: "APP-2026-0812",
        memberName: "Kelvin Otieno",
        memberId: "UTM-00914",
        product: "Asset Expansion Loan",
        requested: "KSh 220,000",
        decidedAmount: "KSh 220,000",
        term: "24 Months",
        outcome: "Declined",
        decidedDate: "19 Dec 2026",
        period: "December 2026",
        riskSummary: "28.4% PD (Elevated Risk) · Model Utimo-PD-v2.4.1 · Complete Data",
        reason:
            "Two unresolved arrears cycles recorded in the last 90 days and insufficient guarantor deposit coverage.",
        amendmentNote: "20 Dec 2026 — Member notified via official portal notice.",
        recordedBy: "Margaret Muthoni (CC-003)",
    },
];

function OutcomeBadge({ outcome }) {
    const styles = {
        Approved:
            "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
        Adjusted:
            "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300",
        Declined:
            "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300",
    };
    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[outcome] || "bg-slate-100 text-slate-700"
                }`}
        >
            {outcome}
        </span>
    );
}

export default function CommitteeDecisionHistoryPage() {
    const [search, setSearch] = useState("");
    const [outcomeFilter, setOutcomeFilter] = useState("All Outcomes");
    const [periodFilter, setPeriodFilter] = useState("December 2026");
    const [selectedId, setSelectedId] = useState("DEC-2026-0411");

    const filtered = useMemo(() => {
        return HISTORY_RECORDS.filter((rec) => {
            const q = search.trim().toLowerCase();
            const matchesSearch =
                !q ||
                rec.appId.toLowerCase().includes(q) ||
                rec.memberName.toLowerCase().includes(q) ||
                rec.decisionId.toLowerCase().includes(q);
            const matchesOutcome =
                outcomeFilter === "All Outcomes" || rec.outcome === outcomeFilter;
            const matchesPeriod =
                periodFilter === "All Periods" || rec.period === periodFilter;
            return matchesSearch && matchesOutcome && matchesPeriod;
        });
    }, [search, outcomeFilter, periodFilter]);

    const selectedRecord =
        filtered.find((r) => r.decisionId === selectedId) || filtered[0] || null;

    return (
        <CommitteeLayout title="Decision History">
            <div>
                <PageHeader
                    title="Decision History"
                    subtitle="Immutable log of finalized Credit Committee loan decisions and archived risk snapshots."
                />

                {/* Filter Bar */}
                <div className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by ref (APP-...), decision ID, or member..."
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    <select
                        value={outcomeFilter}
                        onChange={(e) => setOutcomeFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option>All Outcomes</option>
                        <option>Approved</option>
                        <option>Adjusted</option>
                        <option>Declined</option>
                    </select>

                    <select
                        value={periodFilter}
                        onChange={(e) => setPeriodFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option>December 2026</option>
                        <option>All Periods</option>
                    </select>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {/* Table */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                                    <tr>
                                        <th className="px-4 py-3">Application</th>
                                        <th className="px-4 py-3">Member</th>
                                        <th className="px-4 py-3">Amount</th>
                                        <th className="px-4 py-3">Outcome</th>
                                        <th className="px-4 py-3">Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filtered.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                No decision records match your current filters.
                                            </td>
                                        </tr>
                                    ) : (
                                        filtered.map((rec) => {
                                            const isSelected =
                                                selectedRecord?.decisionId === rec.decisionId;
                                            return (
                                                <tr
                                                    key={rec.decisionId}
                                                    onClick={() => setSelectedId(rec.decisionId)}
                                                    className={`cursor-pointer transition-colors ${isSelected
                                                        ? "bg-[#E6F0FA]/70 dark:bg-blue-950/30"
                                                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                        }`}
                                                >
                                                    <td className="px-4 py-3.5 font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                                        {rec.appId}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                                        {rec.memberName}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-semibold text-[#0F294A] tabular-nums dark:text-slate-100">
                                                        {rec.decidedAmount}
                                                    </td>
                                                    <td className="px-4 py-3.5">
                                                        <OutcomeBadge outcome={rec.outcome} />
                                                    </td>
                                                    <td className="px-4 py-3.5 text-slate-600 tabular-nums dark:text-slate-400">
                                                        {rec.decidedDate}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Immutable Record Detail Card */}
                    <div>
                        {selectedRecord ? (
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                                    <div>
                                        <p className="text-xs font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                            {selectedRecord.decisionId} · {selectedRecord.appId}
                                        </p>
                                        <h2 className="mt-1 text-base font-bold text-[#0F294A] dark:text-white">
                                            {selectedRecord.memberName} ({selectedRecord.memberId})
                                        </h2>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            {selectedRecord.product}
                                        </p>
                                    </div>
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-300">
                                        <Lock className="h-3 w-3" />
                                        Immutable
                                    </span>
                                </div>

                                <div className="mt-4 space-y-4 text-sm">
                                    <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                Final Decision
                                            </span>
                                            <OutcomeBadge outcome={selectedRecord.outcome} />
                                        </div>
                                        <p className="mt-1.5 text-sm font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                            {selectedRecord.outcome === "Adjusted"
                                                ? `Adjusted from ${selectedRecord.requested} to ${selectedRecord.decidedAmount} (${selectedRecord.term})`
                                                : `${selectedRecord.decidedAmount} (${selectedRecord.term})`}
                                        </p>
                                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                            <Calendar className="h-3.5 w-3.5" />
                                            {selectedRecord.decidedDate} · {selectedRecord.recordedBy}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <Activity className="h-3.5 w-3.5" />
                                            Archived Risk Snapshot
                                        </p>
                                        <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                                            {selectedRecord.riskSummary}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <FileCheck2 className="h-3.5 w-3.5" />
                                            Recorded Rationale
                                        </p>
                                        <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                            {selectedRecord.reason}
                                        </p>
                                    </div>

                                    <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <History className="h-3.5 w-3.5" />
                                            Amendment / Follow-up
                                        </p>
                                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                            {selectedRecord.amendmentNote}
                                        </p>
                                    </div>
                                </div>
                            </section>
                        ) : (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                                Select a decision record from the list to inspect its immutable
                                audit snapshot.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </CommitteeLayout>
    );
}