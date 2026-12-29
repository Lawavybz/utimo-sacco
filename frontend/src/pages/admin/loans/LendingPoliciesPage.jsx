import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Pencil, ShieldCheck, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const formatKsh = (v) =>
    v === null || v === undefined ? "No Cap" : `KSh ${Number(v).toLocaleString("en-KE")}`;

export default function LendingPoliciesPage() {
    const toast = useToast();
    const [policies, setPolicies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [savedMsg, setSavedMsg] = useState("");

    const loadPolicies = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/admin/loans/policies");
            setPolicies(data.items || []);
        } catch (err) {
            setError(err.message || "Failed to load lending policies.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadPolicies();
    }, []);

    const openEdit = (pol) => {
        setEditing({
            loan_product_id: pol.loan_product_id,
            product_name: pol.product_name,
            annual_interest_rate: pol.annual_interest_rate ?? 0,
            maximum_savings_multiplier: pol.maximum_savings_multiplier ?? "",
            minimum_amount: pol.minimum_amount ?? 0,
            maximum_amount: pol.maximum_amount ?? "",
            minimum_term_months: pol.minimum_term_months ?? 1,
            maximum_term_months: pol.maximum_term_months ?? "",
            required_guarantor_count: pol.required_guarantor_count ?? 0,
            interest_method: pol.interest_method || "REDUCING_BALANCE",
            repayment_frequency: pol.repayment_frequency || "MONTHLY",
            reason: "",
        });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!editing || saving) return;
        setSaving(true);
        setError("");
        try {
            const res = await apiRequest(
                `/api/admin/loans/policies/${editing.loan_product_id}`,
                {
                    method: "PUT",
                    body: JSON.stringify({
                        annual_interest_rate: Number(editing.annual_interest_rate),
                        maximum_savings_multiplier:
                            editing.maximum_savings_multiplier === ""
                                ? null
                                : Number(editing.maximum_savings_multiplier),
                        minimum_amount: Number(editing.minimum_amount || 0),
                        maximum_amount:
                            editing.maximum_amount === ""
                                ? null
                                : Number(editing.maximum_amount),
                        minimum_term_months: Number(editing.minimum_term_months || 1),
                        maximum_term_months:
                            editing.maximum_term_months === ""
                                ? null
                                : Number(editing.maximum_term_months),
                        required_guarantor_count: Number(editing.required_guarantor_count || 0),
                        interest_method: editing.interest_method,
                        repayment_frequency: editing.repayment_frequency,
                        reason: editing.reason.trim() || undefined,
                    }),
                }
            );
            const msg = `Published policy v${res.version_number} for ${editing.product_name}.`;
            setSavedMsg(msg);
            toast.success("Policy Updated", msg);
            setEditing(null);
            await loadPolicies();
        } catch (err) {
            const msg = err.message || "Could not update policy.";
            setError(msg);
            toast.error("Update Failed", msg);
        } finally {
            setSaving(false);
        }
    };

    return (
        <StaffLayout
            title="Lending Policies"
            icon={ShieldCheck}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Lending Policies" },
            ]}
            subtitle="Configure SACCO loan products, interest rates, savings multipliers, and eligibility limits"
        >
            <div className="space-y-5">
                {savedMsg && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <span className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                            {savedMsg}
                        </span>
                        <button type="button" onClick={() => setSavedMsg("")}>
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white py-16 text-sm text-[#475569] dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Loading lending policies...
                    </div>
                ) : (
                    <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {policies.map((pol) => (
                            <div
                                key={pol.loan_product_id}
                                className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <span className="tabular-nums text-[11px] font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {pol.product_code} · v{pol.version_number}
                                        </span>
                                        <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                            {pol.product_name}
                                        </h3>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => openEdit(pol)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#EFF4FF] hover:text-[#1D5BB8] dark:border-white/15 dark:text-[#C8D6EE]"
                                    >
                                        <Pencil className="h-3 w-3" />
                                        Edit
                                    </button>
                                </div>

                                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-4 text-xs dark:border-[#1E3A5F]">
                                    <div>
                                        <dt className="text-[#475569] dark:text-[#95ACD4]">
                                            Interest Rate
                                        </dt>
                                        <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                            {Number(pol.annual_interest_rate).toFixed(2)}% p.a.
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-[#475569] dark:text-[#95ACD4]">
                                            Savings Multiplier
                                        </dt>
                                        <dd className="font-semibold text-[#0F294A] dark:text-white">
                                            {pol.maximum_savings_multiplier
                                                ? `${pol.maximum_savings_multiplier}× Savings`
                                                : "N/A"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-[#475569] dark:text-[#95ACD4]">
                                            Max Amount
                                        </dt>
                                        <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(pol.maximum_amount)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-[#475569] dark:text-[#95ACD4]">
                                            Max Tenor
                                        </dt>
                                        <dd className="font-semibold text-[#0F294A] dark:text-white">
                                            {pol.maximum_term_months
                                                ? `${pol.maximum_term_months} Months`
                                                : "Open"}
                                        </dd>
                                    </div>
                                    <div className="col-span-2">
                                        <dt className="text-[#475569] dark:text-[#95ACD4]">
                                            Security Requirement
                                        </dt>
                                        <dd className="font-semibold text-[#0F294A] dark:text-white">
                                            {pol.required_guarantor_count} Guarantor
                                            {pol.required_guarantor_count === 1 ? "" : "s"} ·{" "}
                                            {(pol.repayment_frequency || "DAILY").replace("_", " ")}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        ))}
                    </section>
                )}
            </div>

            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleSave}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Edit {editing.product_name}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setEditing(null)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3.5">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Interest Rate (% p.a.)
                                </span>
                                <input
                                    type="number"
                                    step="0.01"
                                    required
                                    value={editing.annual_interest_rate}
                                    onChange={(e) =>
                                        setEditing((p) => ({
                                            ...p,
                                            annual_interest_rate: e.target.value,
                                        }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Savings Multiplier
                                </span>
                                <input
                                    type="number"
                                    step="0.1"
                                    value={editing.maximum_savings_multiplier}
                                    onChange={(e) =>
                                        setEditing((p) => ({
                                            ...p,
                                            maximum_savings_multiplier: e.target.value,
                                        }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Maximum Amount (KSh)
                                </span>
                                <input
                                    type="number"
                                    value={editing.maximum_amount}
                                    onChange={(e) =>
                                        setEditing((p) => ({
                                            ...p,
                                            maximum_amount: e.target.value,
                                        }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Max Tenor (Months)
                                </span>
                                <input
                                    type="number"
                                    value={editing.maximum_term_months}
                                    onChange={(e) =>
                                        setEditing((p) => ({
                                            ...p,
                                            maximum_term_months: e.target.value,
                                        }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="col-span-2 block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Required Guarantors
                                </span>
                                <input
                                    type="number"
                                    min="0"
                                    required
                                    value={editing.required_guarantor_count}
                                    onChange={(e) =>
                                        setEditing((p) => ({
                                            ...p,
                                            required_guarantor_count: e.target.value,
                                        }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="col-span-2 block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Change Reason (Audit Log)
                                </span>
                                <input
                                    type="text"
                                    value={editing.reason}
                                    onChange={(e) =>
                                        setEditing((p) => ({ ...p, reason: e.target.value }))
                                    }
                                    placeholder="e.g. Board revision for FY 2027"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => setEditing(null)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395] disabled:opacity-60"
                            >
                                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Save Policy
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}
