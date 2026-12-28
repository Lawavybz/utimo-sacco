import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Search,
    Lock,
    Calendar,
    FileCheck2,
    Activity,
    History,
    RefreshCw,
} from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import { apiRequest } from "../../api/client";

const OUTCOME_LABELS = {
    APPROVED: "Approved",
    ADJUSTED: "Adjusted",
    DECLINED: "Declined",
    RETURNED_FOR_CLARIFICATION: "Returned for Clarification",
};

const OUTCOME_BADGE_STYLES = {
    APPROVED:
        "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
    ADJUSTED:
        "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300",
    DECLINED:
        "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300",
    RETURNED_FOR_CLARIFICATION:
        "bg-[#FEF3C7] text-[#92400E] dark:bg-amber-900/40 dark:text-amber-300",
};

function formatCurrency(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "—";
    }
    return `KSh ${Math.round(Number(value)).toLocaleString("en-KE")}`;
}

function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
}

function formatPeriod(iso) {
    if (!iso) return "Unknown Period";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "Unknown Period";
    return d.toLocaleDateString("en-KE", {
        month: "long",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
}

function formatDecisionCode(record) {
    const year = record?.recorded_at
        ? new Date(record.recorded_at).getFullYear()
        : new Date().getFullYear();
    const safeYear = Number.isNaN(year) ? new Date().getFullYear() : year;
    const padded = String(record?.committee_decision_id ?? 0).padStart(4, "0");
    return `DEC-${safeYear}-${padded}`;
}

function formatRiskTier(tier) {
    if (!tier) return "Unclassified";
    return String(tier)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatRiskSnapshot(record) {
    const parts = [];
    if (
        record.default_probability !== null &&
        record.default_probability !== undefined &&
        !Number.isNaN(Number(record.default_probability))
    ) {
        parts.push(`${(Number(record.default_probability) * 100).toFixed(1)}% PD`);
    }
    if (record.risk_tier) {
        parts.push(`${formatRiskTier(record.risk_tier)} Risk`);
    }
    return parts.length > 0
        ? parts.join(" · ")
        : "No risk assessment snapshot linked to this decision.";
}

function OutcomeBadge({ outcome }) {
    const key = String(outcome || "").toUpperCase();
    const label = OUTCOME_LABELS[key] || outcome || "Unknown";
    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${OUTCOME_BADGE_STYLES[key] ||
                "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
        >
            {label}
        </span>
    );
}

export default function CommitteeDecisionHistoryPage() {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [outcomeFilter, setOutcomeFilter] = useState("ALL");
    const [periodFilter, setPeriodFilter] = useState("All Periods");
    const [selectedId, setSelectedId] = useState(null);

    const loadDecisions = useCallback(async ({ isRefresh = false } = {}) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setError("");
        try {
            const data = await apiRequest("/api/committee/decisions?limit=200");
            const items = Array.isArray(data?.items) ? data.items : [];
            setRecords(items);
            setSelectedId((prev) =>
                prev && items.some((r) => r.committee_decision_id === prev)
                    ? prev
                    : items[0]?.committee_decision_id ?? null
            );
        } catch (err) {
            setError(err?.message || "Failed to load decision history.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadDecisions();
    }, [loadDecisions]);

    const normalizedRecords = useMemo(() => {
        return records.map((r) => {
            const decisionCode = formatDecisionCode(r);
            const period = formatPeriod(r.recorded_at);
            const displayAmount =
                r.outcome === "DECLINED" || r.approved_amount === null || r.approved_amount === undefined
                    ? r.requested_amount
                    : r.approved_amount;
            const termLabel = r.approved_term_months
                ? `${r.approved_term_months} Months`
                : "Term not set";
            return {
                ...r,
                decisionCode,
                period,
                displayAmount,
                termLabel,
                decidedDate: formatDate(r.recorded_at),
                riskSnapshot: formatRiskSnapshot(r),
            };
        });
    }, [records]);

    const periodOptions = useMemo(() => {
        const seen = new Set();
        const list = [];
        for (const rec of normalizedRecords) {
            if (!seen.has(rec.period)) {
                seen.add(rec.period);
                list.push(rec.period);
            }
        }
        return list;
    }, [normalizedRecords]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return normalizedRecords.filter((rec) => {
            const matchesSearch =
                !q ||
                (rec.application_number || "").toLowerCase().includes(q) ||
                (rec.member_name || "").toLowerCase().includes(q) ||
                (rec.member_number || "").toLowerCase().includes(q) ||
                rec.decisionCode.toLowerCase().includes(q);
            const matchesOutcome =
                outcomeFilter === "ALL" || rec.outcome === outcomeFilter;
            const matchesPeriod =
                periodFilter === "All Periods" || rec.period === periodFilter;
            return matchesSearch && matchesOutcome && matchesPeriod;
        });
    }, [normalizedRecords, search, outcomeFilter, periodFilter]);

    const selectedRecord =
        filtered.find((r) => r.committee_decision_id === selectedId) ||
        filtered[0] ||
        null;

    return (
        <CommitteeLayout
            title="Decision History"
            subtitle="Immutable log of finalized Credit Committee loan decisions and archived risk snapshots."
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                { label: "Decision History" },
            ]}
            headerActions={
                <button
                    type="button"
                    onClick={() => loadDecisions({ isRefresh: true })}
                    disabled={loading || refreshing}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0F294A] shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                >
                    <RefreshCw
                        className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                    />
                    Refresh
                </button>
            }
        >
            <div>
                {error ? (
                    <div className="mb-4 rounded-xl border border-red-200 bg-[#FEE2E2]/60 px-4 py-3 text-sm text-[#BF0715] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                        {error}
                    </div>
                ) : null}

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
                        <option value="ALL">All Outcomes</option>
                        <option value="APPROVED">Approved</option>
                        <option value="ADJUSTED">Adjusted</option>
                        <option value="DECLINED">Declined</option>
                        <option value="RETURNED_FOR_CLARIFICATION">
                            Returned for Clarification
                        </option>
                    </select>

                    <select
                        value={periodFilter}
                        onChange={(e) => setPeriodFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All Periods">All Periods</option>
                        {periodOptions.map((period) => (
                            <option key={period} value={period}>
                                {period}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {/* Table */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                        <th className="px-4 py-3">Application</th>
                                        <th className="px-4 py-3">Member</th>
                                        <th className="px-4 py-3">Amount</th>
                                        <th className="px-4 py-3">Outcome</th>
                                        <th className="px-4 py-3">Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loading ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                Loading decision history...
                                            </td>
                                        </tr>
                                    ) : filtered.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                {records.length === 0
                                                    ? "No finalized committee decisions have been recorded yet."
                                                    : "No decision records match your current filters."}
                                            </td>
                                        </tr>
                                    ) : (
                                        filtered.map((rec) => {
                                            const isSelected =
                                                selectedRecord?.committee_decision_id ===
                                                rec.committee_decision_id;
                                            return (
                                                <tr
                                                    key={rec.committee_decision_id}
                                                    onClick={() =>
                                                        setSelectedId(rec.committee_decision_id)
                                                    }
                                                    className={`cursor-pointer transition-colors ${isSelected
                                                            ? "bg-[#E6F0FA]/70 dark:bg-blue-950/30"
                                                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                        }`}
                                                >
                                                    <td className="px-4 py-3.5 font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                                        {rec.application_number}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                                        {rec.member_name}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-semibold text-[#0F294A] tabular-nums dark:text-slate-100">
                                                        {formatCurrency(rec.displayAmount)}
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
                                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                                    <div>
                                        <p className="text-xs font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                            {selectedRecord.decisionCode} ·{" "}
                                            <Link
                                                to={`/committee/cases/${selectedRecord.application_number}`}
                                                className="hover:underline"
                                            >
                                                {selectedRecord.application_number}
                                            </Link>
                                            {selectedRecord.decision_round > 1
                                                ? ` · Round ${selectedRecord.decision_round}`
                                                : ""}
                                        </p>
                                        <h2 className="mt-1 text-base font-bold text-[#0F294A] dark:text-white">
                                            {selectedRecord.member_name} (
                                            {selectedRecord.member_number})
                                        </h2>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            {selectedRecord.product_name}
                                        </p>
                                    </div>
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-300">
                                        <Lock className="h-3 w-3" />
                                        Immutable
                                    </span>
                                </div>

                                <div className="mt-4 space-y-4 text-sm">
                                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                Final Decision
                                            </span>
                                            <OutcomeBadge outcome={selectedRecord.outcome} />
                                        </div>
                                        <p className="mt-1.5 text-sm font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                            {selectedRecord.outcome === "ADJUSTED"
                                                ? `Adjusted from ${formatCurrency(
                                                    selectedRecord.requested_amount
                                                )} to ${formatCurrency(
                                                    selectedRecord.approved_amount
                                                )} (${selectedRecord.termLabel})`
                                                : selectedRecord.outcome === "APPROVED"
                                                    ? `${formatCurrency(
                                                        selectedRecord.approved_amount
                                                    )} (${selectedRecord.termLabel})`
                                                    : formatCurrency(
                                                        selectedRecord.requested_amount
                                                    )}
                                        </p>
                                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                            <Calendar className="h-3.5 w-3.5" />
                                            {selectedRecord.decidedDate} ·{" "}
                                            {selectedRecord.recorded_by_name || "Committee Member"}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <Activity className="h-3.5 w-3.5" />
                                            Archived Risk Snapshot
                                        </p>
                                        <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                                            {selectedRecord.riskSnapshot}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <FileCheck2 className="h-3.5 w-3.5" />
                                            Recorded Rationale
                                        </p>
                                        <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                            {selectedRecord.internal_reason ||
                                                "No internal rationale recorded."}
                                        </p>
                                    </div>

                                    <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <History className="h-3.5 w-3.5" />
                                            Conditions / Follow-up
                                        </p>
                                        {selectedRecord.conditions ||
                                            selectedRecord.member_explanation ? (
                                            <div className="mt-1 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                                                {selectedRecord.conditions ? (
                                                    <p className="whitespace-pre-line">
                                                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                                                            Conditions:{" "}
                                                        </span>
                                                        {selectedRecord.conditions}
                                                    </p>
                                                ) : null}
                                                {selectedRecord.member_explanation ? (
                                                    <p className="whitespace-pre-line">
                                                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                                                            Member notice:{" "}
                                                        </span>
                                                        {selectedRecord.member_explanation}
                                                    </p>
                                                ) : null}
                                            </div>
                                        ) : (
                                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                                No subsequent amendments recorded.
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </section>
                        ) : (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                                {loading
                                    ? "Loading audit snapshot..."
                                    : "Select a decision record from the list to inspect its immutable audit snapshot."}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </CommitteeLayout>
    );
}