import { useState } from "react";
import { CheckCircle2, Pencil, ShieldCheck, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_POLICIES = [
    {
        id: "POL-01",
        name: "Development Loan",
        rate: "12.0% p.a.",
        multiplier: "3× Savings",
        maxAmount: "KSh 2,000,000",
        maxTenor: "36 Months",
        guarantors: "2 Guarantors",
    },
    {
        id: "POL-02",
        name: "Emergency Loan",
        rate: "12.5% p.a.",
        multiplier: "2× Savings",
        maxAmount: "KSh 300,000",
        maxTenor: "12 Months",
        guarantors: "1 Guarantor",
    },
    {
        id: "POL-03",
        name: "School Fees Loan",
        rate: "11.0% p.a.",
        multiplier: "2× Savings",
        maxAmount: "KSh 250,000",
        maxTenor: "12 Months",
        guarantors: "1 Guarantor",
    },
    {
        id: "POL-04",
        name: "Business Expansion",
        rate: "12.5% p.a.",
        multiplier: "3× Savings",
        maxAmount: "KSh 3,000,000",
        maxTenor: "48 Months",
        guarantors: "2 Guarantors",
    },
    {
        id: "POL-05",
        name: "Agribusiness Loan",
        rate: "13.0% p.a.",
        multiplier: "3× Savings",
        maxAmount: "KSh 1,500,000",
        maxTenor: "36 Months",
        guarantors: "2 Guarantors",
    },
];

export default function LendingPoliciesPage() {
    const [policies, setPolicies] = useState(INITIAL_POLICIES);
    const [editing, setEditing] = useState(null);
    const [savedMsg, setSavedMsg] = useState("");

    const handleSave = (e) => {
        e.preventDefault();
        setPolicies((prev) =>
            prev.map((p) => (p.id === editing.id ? editing : p))
        );
        setSavedMsg(`Updated policy terms for ${editing.name}.`);
        setEditing(null);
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
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        {savedMsg}
                    </div>
                )}

                <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {policies.map((pol) => (
                        <div
                            key={pol.id}
                            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <span className="tabular-nums text-[11px] font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                        {pol.id}
                                    </span>
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        {pol.name}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setEditing({ ...pol })}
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
                                        {pol.rate}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">
                                        Savings Multiplier
                                    </dt>
                                    <dd className="font-semibold text-[#0F294A] dark:text-white">
                                        {pol.multiplier}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">
                                        Max Amount
                                    </dt>
                                    <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                        {pol.maxAmount}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">
                                        Max Tenor
                                    </dt>
                                    <dd className="font-semibold text-[#0F294A] dark:text-white">
                                        {pol.maxTenor}
                                    </dd>
                                </div>
                                <div className="col-span-2">
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">
                                        Security Requirement
                                    </dt>
                                    <dd className="font-semibold text-[#0F294A] dark:text-white">
                                        {pol.guarantors}
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    ))}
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
                                Edit {editing.name}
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
                                { key: "rate", label: "Interest Rate" },
                                { key: "multiplier", label: "Savings Multiplier" },
                                { key: "maxAmount", label: "Maximum Amount" },
                                { key: "maxTenor", label: "Maximum Tenor" },
                                { key: "guarantors", label: "Guarantor Requirement" },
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
                                Save Policy
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}