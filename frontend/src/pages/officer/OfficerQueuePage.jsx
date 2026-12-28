import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, RotateCcw, Search } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatSubmittedDate(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatUpdatedDateTime(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}

function mapAppStatus(rawStatus) {
    switch (rawStatus) {
        case "UNDER_REVIEW":
            return "Under Review";
        case "MORE_INFO_NEEDED":
            return "More Info Needed";
        case "APPRAISAL_DRAFT":
            return "Appraisal Draft";
        case "AWAITING_COMMITTEE":
            return "Awaiting Committee";
        case "RETURNED_FOR_APPRAISAL":
            return "Returned for Appraisal";
        case "SUBMITTED":
        case "PENDING_REVIEW":
            return "Submitted";
        case "APPROVED":
            return "Approved";
        case "DECLINED":
            return "Declined";
        case "CLOSED":
            return "Closed";
        default:
            return rawStatus || "Submitted";
    }
}

function mapRiskStatus(row) {
    const raw = String(
        row.assessment_status || row.risk_status || row.latest_risk_assessment?.assessment_status || ""
    ).toUpperCase();

    if (raw === "STALE") return "Stale";
    if (raw === "FAILED" || raw === "UNAVAILABLE") return "Failed";
    if (raw === "COMPLETE" || raw === "COMPLETED" || raw === "INCOMPLETE" || raw === "SUCCESS") {
        return "Assessment Complete";
    }
    if (row.default_probability !== null && row.default_probability !== undefined) {
        return "Assessment Complete";
    }
    return "Not Run";
}

function getActionMeta(ref, appStatus, riskStatus) {
    if (appStatus === "Appraisal Draft") {
        return {
            action: "Resume",
            to: `/officer/applications/${ref}/appraisal`,
            primaryAction: false,
        };
    }
    if (appStatus === "Awaiting Committee" || appStatus === "Approved" || appStatus === "Closed") {
        return {
            action: "View",
            to: `/officer/applications/${ref}/history`,
            primaryAction: false,
        };
    }
    if (riskStatus === "Stale") {
        return {
            action: "Refresh",
            to: `/officer/applications/${ref}/risk`,
            primaryAction: false,
        };
    }
    if (riskStatus === "Failed") {
        return {
            action: "Retry",
            to: `/officer/applications/${ref}/risk`,
            primaryAction: false,
        };
    }
    return {
        action: "Open",
        to: `/officer/applications/${ref}`,
        primaryAction: appStatus === "Under Review" || appStatus === "Submitted",
    };
}

function appStatusStyle(status) {
    switch (status) {
        case "Under Review":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        case "More Info Needed":
        case "Returned for Appraisal":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "Appraisal Draft":
            return "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-300";
        case "Awaiting Committee":
        case "Approved":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "Declined":
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

function riskStatusStyle(status) {
    switch (status) {
        case "Assessment Complete":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "Stale":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "Failed":
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

export default function OfficerQueuePage({ mode = "assigned" }) {
    const toast = useToast();

    const [rawItems, setRawItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [productFilter, setProductFilter] = useState("All");
    const [riskFilter, setRiskFilter] = useState("All");
    const [amountFilter, setAmountFilter] = useState("All");

    const fetchQueue = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/officer/queue?limit=100");
            setRawItems(Array.isArray(data?.items) ? data.items : []);
        } catch (err) {
            const msg = err?.message || "Failed to load appraisal queue.";
            setError(msg);
            toast.error("Queue load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchQueue();
    }, [fetchQueue]);

    const sourceRows = useMemo(() => {
        return rawItems
            .filter((item) =>
                mode === "unassigned"
                    ? !item.assigned_officer_name
                    : Boolean(item.assigned_officer_name)
            )
            .map((item) => {
                const ref = item.application_number || String(item.loan_application_id);
                const appStatus = mapAppStatus(item.status);
                const riskStatus = mapRiskStatus(item);
                const { action, to, primaryAction } = getActionMeta(
                    ref,
                    appStatus,
                    riskStatus
                );
                return {
                    ref,
                    member: item.member_name || "—",
                    memberId: item.member_number || "—",
                    product: item.product_name || "—",
                    amount: Number(item.requested_amount || 0),
                    submitted: formatSubmittedDate(item.submitted_at),
                    officer: item.assigned_officer_name || "Unassigned",
                    appStatus,
                    riskStatus,
                    updated: formatUpdatedDateTime(item.updated_at),
                    action,
                    to,
                    primaryAction,
                };
            });
    }, [rawItems, mode]);

    const productOptions = useMemo(() => {
        const defaults = ["Development Loan", "Vehicle Repair", "PSV Insurance"];
        const set = new Set(defaults);
        sourceRows.forEach((row) => {
            if (row.product && row.product !== "—") set.add(row.product);
        });
        return Array.from(set);
    }, [sourceRows]);

    const filteredRows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return sourceRows.filter((row) => {
            if (
                q &&
                !row.ref.toLowerCase().includes(q) &&
                !row.member.toLowerCase().includes(q) &&
                !row.memberId.toLowerCase().includes(q)
            ) {
                return false;
            }
            if (statusFilter !== "All" && row.appStatus !== statusFilter) return false;
            if (productFilter !== "All" && row.product !== productFilter) return false;
            if (riskFilter !== "All" && row.riskStatus !== riskFilter) return false;
            if (amountFilter === "under200" && row.amount >= 200000) return false;
            if (amountFilter === "200to500" && (row.amount < 200000 || row.amount > 500000))
                return false;
            if (amountFilter === "over500" && row.amount <= 500000) return false;
            return true;
        });
    }, [sourceRows, query, statusFilter, productFilter, riskFilter, amountFilter]);

    const hasFilters =
        query !== "" ||
        statusFilter !== "All" ||
        productFilter !== "All" ||
        riskFilter !== "All" ||
        amountFilter !== "All";

    const resetFilters = () => {
        setQuery("");
        setStatusFilter("All");
        setProductFilter("All");
        setRiskFilter("All");
        setAmountFilter("All");
    };

    return (
        <OfficerLayout
            title={mode === "unassigned" ? "Unassigned Queue" : "Appraisal Queue"}
            icon={ClipboardList}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                {
                    label: mode === "unassigned" ? "Unassigned" : "Assigned to Me",
                    path: mode === "unassigned" ? "/officer/queue/unassigned" : "/officer/queue",
                },
            ]}
            onSearch={setQuery}
        >
            <div className="space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load queue"
                        message={error}
                        onRetry={fetchQueue}
                    />
                )}

                {/* Search & Filter Card */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="relative md:col-span-5">
                            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search application ref, member number, or name..."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">All Statuses</option>
                            <option value="Submitted">Submitted</option>
                            <option value="Under Review">Under Review</option>
                            <option value="More Info Needed">More Info Needed</option>
                            <option value="Appraisal Draft">Appraisal Draft</option>
                            <option value="Awaiting Committee">Awaiting Committee</option>
                        </select>

                        <select
                            value={productFilter}
                            onChange={(e) => setProductFilter(e.target.value)}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">All Loan Products</option>
                            {productOptions.map((product) => (
                                <option key={product} value={product}>
                                    {product}
                                </option>
                            ))}
                        </select>

                        <select
                            value={riskFilter}
                            onChange={(e) => setRiskFilter(e.target.value)}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">Assessment: All</option>
                            <option value="Assessment Complete">Complete</option>
                            <option value="Stale">Stale</option>
                            <option value="Failed">Failed</option>
                            <option value="Not Run">Not Run</option>
                        </select>

                        <select
                            value={amountFilter}
                            onChange={(e) => setAmountFilter(e.target.value)}
                            className="md:col-span-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">Any</option>
                            <option value="under200">&lt;200k</option>
                            <option value="200to500">200–500k</option>
                            <option value="over500">&gt;500k</option>
                        </select>
                    </div>

                    {hasFilters && (
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                            <span className="text-slate-500 dark:text-slate-400">
                                Showing{" "}
                                <strong className="text-[#0F294A] dark:text-white">
                                    {filteredRows.length}
                                </strong>{" "}
                                of {sourceRows.length} applications
                            </span>
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex items-center gap-1 font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reset Filters
                            </button>
                        </div>
                    )}
                </section>

                {/* Queue Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            {mode === "unassigned"
                                ? "Unassigned Applications"
                                : "Assigned Applications"}{" "}
                            ({loading ? "…" : filteredRows.length})
                        </h2>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            Select a row to open appraisal workspace
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[920px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">App Ref</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Product</th>
                                    <th className="px-4 py-3 font-semibold text-right">Amount</th>
                                    <th className="px-4 py-3 font-semibold">Submitted</th>
                                    <th className="px-4 py-3 font-semibold">Officer</th>
                                    <th className="px-4 py-3 font-semibold">App Status</th>
                                    <th className="px-4 py-3 font-semibold">Risk Assessment</th>
                                    <th className="px-4 py-3 font-semibold">Updated</th>
                                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={10}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            Loading applications...
                                        </td>
                                    </tr>
                                ) : filteredRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={10}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            {hasFilters
                                                ? "No applications match your filters."
                                                : mode === "unassigned"
                                                ? "No unassigned applications right now."
                                                : "No applications assigned to you right now."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRows.map((row) => (
                                        <tr
                                            key={row.ref}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                        >
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <Link
                                                    to={row.to}
                                                    className="font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                                >
                                                    {row.ref}
                                                </Link>
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {row.member}
                                                </p>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                                    {row.memberId}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                                {row.product}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                KSh {row.amount.toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                                {row.submitted}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                                {row.officer}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${appStatusStyle(
                                                        row.appStatus
                                                    )}`}
                                                >
                                                    {row.appStatus}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${riskStatusStyle(
                                                        row.riskStatus
                                                    )}`}
                                                >
                                                    {row.riskStatus}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                                                {row.updated}
                                            </td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                <Link
                                                    to={row.to}
                                                    className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                                        row.primaryAction
                                                            ? "bg-[#1D5BB8] hover:bg-[#004395] text-white"
                                                            : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F294A] dark:text-white"
                                                    }`}
                                                >
                                                    {row.action}
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </OfficerLayout>
    );
}