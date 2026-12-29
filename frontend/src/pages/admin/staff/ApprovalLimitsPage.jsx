import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Pencil, Plus, SlidersHorizontal, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const formatKsh = (v) =>
    v === null || v === undefined
        ? "No upper cap"
        : `KSh ${Number(v).toLocaleString("en-KE", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })}`;

export default function ApprovalLimitsPage() {
    const toast = useToast();

    const [limits, setLimits] = useState([]);
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [savedMsg, setSavedMsg] = useState("");

    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);

    const fetchLimits = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiRequest("/api/admin/staff/approval-limits");
            setLimits(res?.items || []);
            setRoles(res?.roles || []);
        } catch (err) {
            setError(err?.message || "Failed to load approval limits.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchLimits();
    }, [fetchLimits]);

    const openNew = () => {
        setEditing({
            approval_limit_id: null,
            role_code: roles[0]?.role_code || "CREDIT_OFFICER",
            action_code: "LOAN_APPRAISAL",
            minimum_amount: 0,
            maximum_amount: "",
            valid_from: new Date().toISOString().slice(0, 10),
            valid_to: "",
        });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                role_code: editing.role_code,
                action_code: editing.action_code,
                minimum_amount: Number(editing.minimum_amount || 0),
                maximum_amount:
                    editing.maximum_amount === "" || editing.maximum_amount === null
                        ? null
                        : Number(editing.maximum_amount),
                valid_from: editing.valid_from || undefined,
                valid_to: editing.valid_to || null,
            };

            if (editing.approval_limit_id) {
                await apiRequest(
                    `/api/admin/staff/approval-limits/${editing.approval_limit_id}`,
                    { method: "PUT", body: JSON.stringify(payload) }
                );
                setSavedMsg(`Updated ${payload.action_code} limit for ${payload.role_code}.`);
            } else {
                await apiRequest("/api/admin/staff/approval-limits", {
                    method: "POST",
                    body: JSON.stringify(payload),
                });
                setSavedMsg(`Added ${payload.action_code} limit for ${payload.role_code}.`);
            }
            toast.success("Limit Saved", "Approval authority rule saved and logged.");
            setEditing(null);
            await fetchLimits();
        } catch (err) {
            toast.error("Save Failed", err?.message || "Could not save approval limit.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <StaffLayout
            title="Approval Limits"
            icon={SlidersHorizontal}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Staff & Access", path: "/admin/staff/members" },
                { label: "Approval Limits" },
            ]}
            subtitle="Define numeric KES appraisal, approval, and disbursement limits per role"
            headerActions={
                <button
                    type="button"
                    onClick={openNew}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                >
                    <Plus className="h-4 w-4" />
                    Add Limit Rule
                </button>
            }
        >
            <div className="space-y-5">
                {savedMsg && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        {savedMsg}
                    </div>
                )}

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-sm text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Role</th>
                                    <th className="px-5 py-3.5">Action Code</th>
                                    <th className="px-5 py-3.5 text-right">Minimum</th>
                                    <th className="px-5 py-3.5 text-right">Maximum</th>
                                    <th className="px-5 py-3.5">Effective</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                                            Loading approval limit rules...
                                        </td>
                                    </tr>
                                ) : limits.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No approval limit rules configured yet. Click{" "}
                                            <strong>Add Limit Rule</strong> to create your first rule.
                                        </td>
                                    </tr>
                                ) : (
                                    limits.map((row) => (
                                        <tr
                                            key={row.approval_limit_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {row.role_name}
                                            </td>
                                            <td className="px-5 py-4 font-mono text-xs text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {row.action_code}
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-right text-[#475569] dark:text-[#C8D6EE]">
                                                {formatKsh(row.minimum_amount)}
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(row.maximum_amount)}
                                            </td>
                                            <td className="tabular-nums px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                                {row.valid_from}
                                                {row.valid_to ? ` → ${row.valid_to}` : " (Active)"}
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setEditing({
                                                            ...row,
                                                            maximum_amount:
                                                                row.maximum_amount === null
                                                                    ? ""
                                                                    : row.maximum_amount,
                                                            valid_to: row.valid_to || "",
                                                        })
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-xs font-medium text-[#0F294A] hover:bg-[#EFF4FF] hover:text-[#1D5BB8] dark:border-white/15 dark:text-white"
                                                >
                                                    <Pencil className="h-3 w-3" />
                                                    Edit
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleSave}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                {editing.approval_limit_id
                                    ? "Edit Approval Limit"
                                    : "Add Approval Limit"}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setEditing(null)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="space-y-3.5">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Role
                                </span>
                                <select
                                    disabled={Boolean(editing.approval_limit_id)}
                                    value={editing.role_code}
                                    onChange={(e) =>
                                        setEditing((p) => ({ ...p, role_code: e.target.value }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm outline-none focus:border-[#1D5BB8] disabled:opacity-60 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    {roles.map((r) => (
                                        <option key={r.role_code} value={r.role_code}>
                                            {r.role_name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Action Code
                                </span>
                                <select
                                    value={editing.action_code}
                                    onChange={(e) =>
                                        setEditing((p) => ({ ...p, action_code: e.target.value }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option value="LOAN_APPRAISAL">LOAN_APPRAISAL</option>
                                    <option value="LOAN_APPROVAL">LOAN_APPROVAL</option>
                                    <option value="LOAN_DISBURSEMENT">LOAN_DISBURSEMENT</option>
                                    <option value="WITHDRAWAL_APPROVAL">WITHDRAWAL_APPROVAL</option>
                                    <option value="REVERSAL_APPROVAL">REVERSAL_APPROVAL</option>
                                </select>
                            </label>
                            <div className="grid grid-cols-2 gap-3">
                                <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        Min (KES)
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        value={editing.minimum_amount}
                                        onChange={(e) =>
                                            setEditing((p) => ({
                                                ...p,
                                                minimum_amount: e.target.value,
                                            }))
                                        }
                                        className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                    />
                                </label>
                                <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        Max (KES, optional)
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        placeholder="No cap"
                                        value={editing.maximum_amount}
                                        onChange={(e) =>
                                            setEditing((p) => ({
                                                ...p,
                                                maximum_amount: e.target.value,
                                            }))
                                        }
                                        className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                    />
                                </label>
                            </div>
                        </div>
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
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
                                Save Limits
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}