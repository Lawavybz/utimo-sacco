import { useState } from "react";
import { CheckCircle2, Pencil, SlidersHorizontal, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_LIMITS = [
    {
        id: "LIM-01",
        role: "Credit Officer",
        appraisalLimit: "Up to KSh 500,000",
        approvalLimit: "Recommendation only",
        disbursementLimit: "Not permitted",
    },
    {
        id: "LIM-02",
        role: "Senior Credit Officer",
        appraisalLimit: "Up to KSh 1,500,000",
        approvalLimit: "Emergency loans ≤ KSh 100,000",
        disbursementLimit: "Not permitted",
    },
    {
        id: "LIM-03",
        role: "Credit Committee",
        appraisalLimit: "Full review authority",
        approvalLimit: "Up to KSh 3,000,000",
        disbursementLimit: "Approval authorization",
    },
    {
        id: "LIM-04",
        role: "SACCO Administrator",
        appraisalLimit: "Full oversight",
        approvalLimit: "Override only (dual control)",
        disbursementLimit: "Release up to KSh 3,000,000",
    },
];

export default function ApprovalLimitsPage() {
    const [limits, setLimits] = useState(INITIAL_LIMITS);
    const [editing, setEditing] = useState(null);
    const [savedMsg, setSavedMsg] = useState("");

    const handleSave = (e) => {
        e.preventDefault();
        setLimits((prev) =>
            prev.map((item) => (item.id === editing.id ? editing : item))
        );
        setSavedMsg(`Updated authority limits for ${editing.role}.`);
        setEditing(null);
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
            subtitle="Define maximum appraisal, approval, and disbursement limits per role"
        >
            <div className="space-y-5">
                {savedMsg && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        {savedMsg}
                    </div>
                )}

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Role</th>
                                    <th className="px-5 py-3.5">Appraisal Limit</th>
                                    <th className="px-5 py-3.5">Approval Authority</th>
                                    <th className="px-5 py-3.5">Disbursement Release</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {limits.map((row) => (
                                    <tr
                                        key={row.id}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {row.role}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {row.appraisalLimit}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {row.approvalLimit}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {row.disbursementLimit}
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                            <button
                                                type="button"
                                                onClick={() => setEditing({ ...row })}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-xs font-medium text-[#0F294A] hover:bg-[#EFF4FF] hover:text-[#1D5BB8] dark:border-white/15 dark:text-white"
                                            >
                                                <Pencil className="h-3 w-3" />
                                                Edit
                                            </button>
                                        </td>
                                    </tr>
                                ))}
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
                                Edit Limits: {editing.role}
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
                            {[
                                { key: "appraisalLimit", label: "Appraisal Limit" },
                                { key: "approvalLimit", label: "Approval Authority" },
                                { key: "disbursementLimit", label: "Disbursement Release" },
                            ].map((field) => (
                                <label key={field.key} className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        {field.label}
                                    </span>
                                    <input
                                        value={editing[field.key]}
                                        onChange={(e) =>
                                            setEditing((p) => ({ ...p, [field.key]: e.target.value }))
                                        }
                                        className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                    />
                                </label>
                            ))}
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
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                Save Limits
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}