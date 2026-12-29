import { useEffect, useMemo, useState } from "react";
import { Banknote, Download, Loader2, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const STATUS_BADGE = {
    Performing: "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    "In Arrears": "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Defaulted: "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) => `KSh ${Number(v || 0).toLocaleString("en-KE")}`;
const formatDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" });
};

export default function ActiveLoansPage() {
    const [loans, setLoans] = useState([]);
    const [products, setProducts] = useState([]);
    const [summary, setSummary] = useState({
        active_count: 0,
        outstanding_balance: 0,
        performing_pct: 0,
        due_this_month: 0,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [productFilter, setProductFilter] = useState("");

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const params = new URLSearchParams();
                if (productFilter) params.set("loan_product_id", productFilter);
                const [loansRes, polRes] = await Promise.all([
                    apiRequest(`/api/admin/loans/active?${params.toString()}`),
                    apiRequest("/api/admin/loans/policies"),
                ]);
                if (active) {
                    setLoans(loansRes.items || []);
                    setSummary(loansRes.summary || summary);
                    setProducts(polRes.items || []);
                }
            } catch (err) {
                if (active) setError(err.message || "Failed to load active loans.");
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, [productFilter]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return loans;
        return loans.filter(
            (loan) =>
                loan.loan_number.toLowerCase().includes(q) ||
                loan.member_name.toLowerCase().includes(q) ||
                loan.member_number.toLowerCase().includes(q)
        );
    }, [loans, search]);

    const exportCsv = () => {
        const headers = [
            "Loan No",
            "Member",
            "Member No",
            "Product",
            "Principal",
            "Outstanding Balance",
            "Next Installment",
            "Next Due",
            "Status",
        ];
        const rows = filtered.map((l) => [
            l.loan_number,
            `"${l.member_name.replace(/"/g, '""')}"`,
            l.member_number,
            `"${l.product_name.replace(/"/g, '""')}"`,
            l.principal_approved,
            l.outstanding_balance,
            l.next_installment_amount,
            l.next_due_date || "",
            l.display_status,
        ]);
        const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "utimo_active_loans.csv";
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <StaffLayout
            title="Active Loans"
            icon={Banknote}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Active Loans" },
            ]}
            subtitle={`${summary.active_count} active loan facilities totaling ${formatKsh(
                summary.outstanding_balance
            )} in outstanding principal`}
            headerActions={
                <button
                    type="button"
                    onClick={exportCsv}
                    disabled={filtered.length === 0}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Export Loan Book
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {[
                        {
                            label: "Outstanding Balance",
                            value: formatKsh(summary.outstanding_balance),
                            meta: `${summary.active_count} active facilities`,
                        },
                        {
                            label: "Performing Portfolio",
                            value: `${summary.performing_pct}%`,
                            meta: "Current on installments",
                        },
                        {
                            label: "Due This Month",
                            value: formatKsh(summary.due_this_month),
                            meta: "Expected collections",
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
                            <p className="mt-1 text-xs text-[#64748B] dark:text-[#95ACD4]">
                                {kpi.meta}
                            </p>
                        </div>
                    ))}
                </section>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search loan no. or member..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>

                    <select
                        value={productFilter}
                        onChange={(e) => setProductFilter(e.target.value)}
                        className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                    >
                        <option value="">All Products</option>
                        {products.map((p) => (
                            <option key={p.loan_product_id} value={String(p.loan_product_id)}>
                                {p.product_name}
                            </option>
                        ))}
                    </select>
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[840px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Loan No.</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Product</th>
                                    <th className="px-5 py-3.5 text-right">Principal</th>
                                    <th className="px-5 py-3.5 text-right">Balance</th>
                                    <th className="px-5 py-3.5 text-right">Next Installment</th>
                                    <th className="px-5 py-3.5">Next Due</th>
                                    <th className="px-5 py-3.5">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={8} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                                            Loading active loans...
                                        </td>
                                    </tr>
                                ) : filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="px-5 py-12 text-center text-[#475569] dark:text-[#95ACD4]">
                                            No active loans found.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((loan) => (
                                        <tr
                                            key={loan.loan_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {loan.loan_number}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {loan.member_name}
                                                </p>
                                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {loan.member_number}
                                                </p>
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {loan.product_name}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                {formatKsh(loan.principal_approved)}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(loan.outstanding_balance)}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                {formatKsh(loan.next_installment_amount)}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {formatDate(loan.next_due_date)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        STATUS_BADGE[loan.display_status] ||
                                                        "bg-slate-100 text-slate-700"
                                                    }`}
                                                >
                                                    {loan.display_status}
                                                </span>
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
