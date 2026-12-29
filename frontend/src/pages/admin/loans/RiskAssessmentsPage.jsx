import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Loader2,
    Search,
    ShieldAlert,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const TIER_BADGE = {
    LOW: "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    MEDIUM: "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    HIGH: "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    UNCLASSIFIED: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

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

export default function RiskAssessmentsPage() {
    const [items, setItems] = useState([]);
    const [summary, setSummary] = useState({ low_pct: 0, medium_pct: 0, high_pct: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [tierFilter, setTierFilter] = useState("ALL");

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const params = new URLSearchParams();
                if (tierFilter !== "ALL") params.set("tier", tierFilter);
                const data = await apiRequest(
                    `/api/admin/loans/risk-assessments?${params.toString()}`
                );
                if (active) {
                    setItems(data.items || []);
                    setSummary(data.summary || { low_pct: 0, medium_pct: 0, high_pct: 0 });
                }
            } catch (err) {
                if (active) setError(err.message || "Failed to load risk assessments.");
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, [tierFilter]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return items;
        return items.filter(
            (row) =>
                row.application_number.toLowerCase().includes(q) ||
                row.member_name.toLowerCase().includes(q) ||
                row.member_number.toLowerCase().includes(q)
        );
    }, [items, search]);

    return (
        <StaffLayout
            title="Risk Assessments"
            icon={Activity}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Risk Assessments" },
            ]}
            subtitle="Staff-only ML default probability estimates and SHAP explanations (decision support only)"
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Low Risk Estimates
                            </p>
                            <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                            {summary.low_pct}%
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Moderate Risk Estimates
                            </p>
                            <AlertTriangle className="h-4 w-4 text-[#9B4500]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                            {summary.medium_pct}%
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Elevated Risk Estimates
                            </p>
                            <ShieldAlert className="h-4 w-4 text-[#BF0715]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#BF0715] dark:text-rose-400">
                            {summary.high_pct}%
                        </p>
                    </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search application or member..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>

                    <select
                        value={tierFilter}
                        onChange={(e) => setTierFilter(e.target.value)}
                        className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                    >
                        <option value="ALL">All Tiers</option>
                        <option value="LOW">Low Risk</option>
                        <option value="MEDIUM">Moderate Risk</option>
                        <option value="HIGH">Elevated Risk</option>
                    </select>
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Application</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5 text-right">Est. PD</th>
                                    <th className="px-5 py-3.5">Risk Tier</th>
                                    <th className="px-5 py-3.5">Top SHAP Driver</th>
                                    <th className="px-5 py-3.5">Model / Date</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={6} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                                            Loading risk assessments...
                                        </td>
                                    </tr>
                                ) : filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            No risk assessments found.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((row) => (
                                        <tr
                                            key={row.risk_assessment_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                <Link
                                                    to={`/admin/loans/appraisal?id=${row.loan_application_id}`}
                                                    className="hover:underline"
                                                >
                                                    {row.application_number}
                                                </Link>
                                            </td>
                                            <td className="px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                                {row.member_name}
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-right font-bold text-[#0F294A] dark:text-white">
                                                {row.default_probability !== null
                                                    ? `${(row.default_probability * 100).toFixed(1)}%`
                                                    : "—"}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        TIER_BADGE[row.risk_tier] ||
                                                        TIER_BADGE.UNCLASSIFIED
                                                    }`}
                                                >
                                                    {row.risk_label}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {row.top_driver}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {row.model_name}
                                                </p>
                                                <p className="text-[11px]">
                                                    {formatDateTime(row.assessed_at)}
                                                </p>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}
