import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Award, Landmark, RefreshCw, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

const formatDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

export default function ShareCapitalPage() {
    const [rows, setRows] = useState([]);
    const [parValue, setParValue] = useState(1000);
    const [minEligibleShares, setMinEligibleShares] = useState(10);
    const [kpis, setKpis] = useState({
        total_share_capital: 0,
        total_units: 0,
        eligible_shareholders: 0,
    });
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadShares = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            const qs = params.toString();
            const res = await apiRequest(
                `/api/admin/savings/share-capital${qs ? `?${qs}` : ""}`
            );
            setRows(res?.items || []);
            if (res?.par_value) setParValue(res.par_value);
            if (res?.min_eligible_shares) setMinEligibleShares(res.min_eligible_shares);
            if (res?.kpis) setKpis(res.kpis);
        } catch (err) {
            setError(err?.message || "Failed to load share capital register.");
        } finally {
            setLoading(false);
        }
    }, [search]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadShares();
        }, 180);
        return () => clearTimeout(timer);
    }, [loadShares]);

    return (
        <StaffLayout
            title="Share Capital"
            icon={Award}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Share Capital" },
            ]}
            subtitle="Read-only register of member share units, par value, and non-withdrawable equity capital"
            headerActions={
                <button
                    type="button"
                    onClick={loadShares}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] sm:text-sm dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                <div className="flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF4FF] px-4 py-3 text-xs text-[#0F294A] sm:text-[13px] dark:border-[#1D5BB8]/40 dark:bg-[#183152]/70 dark:text-[#EBF1FF]">
                    <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    <p>
                        New share purchases are posted by the{" "}
                        <span className="font-semibold">Finance &amp; Accounts Desk</span> so
                        every unit issued stays reconciled with the general ledger.
                    </p>
                </div>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {[
                        {
                            label: "Total Share Capital",
                            value: loading ? "—" : formatKsh(kpis.total_share_capital),
                            meta: `${kpis.total_units.toLocaleString("en-KE")} issued share units`,
                        },
                        {
                            label: "Share Par Value",
                            value: formatKsh(parValue),
                            meta: `Minimum ${minEligibleShares} shares per member`,
                        },
                        {
                            label: "Eligible Shareholders",
                            value: loading
                                ? "—"
                                : kpis.eligible_shareholders.toLocaleString("en-KE"),
                            meta: "Fully paid minimum share capital",
                        },
                    ].map((kpi) => (
                        <div
                            key={kpi.label}
                            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                        >
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                {kpi.label}
                            </p>
                            <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                                {kpi.value}
                            </p>
                            <p className="mt-1 text-xs text-[#475569] dark:text-[#95ACD4]">
                                {kpi.meta}
                            </p>
                        </div>
                    ))}
                </section>

                <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search member no. or name..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                    />
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Member No.</th>
                                    <th className="px-5 py-3.5">Member Name</th>
                                    <th className="px-5 py-3.5 text-right">Share Units</th>
                                    <th className="px-5 py-3.5 text-right">Total Value</th>
                                    <th className="px-5 py-3.5 text-right">Last Updated</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            Loading share capital register...
                                        </td>
                                    </tr>
                                ) : rows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No share capital accounts found.
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map((r) => (
                                        <tr
                                            key={r.account_number}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {r.member_number}
                                            </td>
                                            <td className="px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                                {r.member_name}
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-right font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {Number(r.units).toLocaleString("en-KE", {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(r.total_value)}
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-right text-[#475569] dark:text-[#95ACD4]">
                                                {formatDate(r.last_updated)}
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