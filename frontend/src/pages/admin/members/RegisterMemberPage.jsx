import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, UserPlus, Users } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_FORM = {
    fullName: "",
    idNumber: "",
    phone: "",
    email: "",
    dob: "",
    gender: "Female",
    county: "Mombasa",
    group: "Mombasa Coastal",
    employment: "Salaried",
    monthlyIncome: "",
    initialSavings: "",
    initialShares: "",
    nokName: "",
    nokPhone: "",
    nokRelation: "Spouse",
};

export default function RegisterMemberPage() {
    const [form, setForm] = useState(INITIAL_FORM);
    const [submittedRef, setSubmittedRef] = useState(null);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const generatedId = `UTM-${Math.floor(1210 + Math.random() * 700)}`;
        setSubmittedRef({ id: generatedId, name: form.fullName });
        setForm(INITIAL_FORM);
    };

    const inputClass =
        "h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none transition-colors focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]";
    const labelClass =
        "mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]";

    return (
        <StaffLayout
            title="Register Member"
            icon={UserPlus}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Members", path: "/admin/members" },
                { label: "Register Member" },
            ]}
            subtitle="Onboard a new SACCO member with KYC details, group assignment, and opening balances"
            headerActions={
                <Link
                    to="/admin/members"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1E3A5F]"
                >
                    <Users className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Back to Directory
                </Link>
            }
        >
            <div className="mx-auto max-w-4xl space-y-5">
                {submittedRef && (
                    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-[#DCFCE7] p-4 text-sm text-[#00210A] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30] dark:text-emerald-400" />
                        <div>
                            <p className="font-semibold">
                                Member registered successfully ({submittedRef.id})
                            </p>
                            <p className="text-xs opacity-90">
                                {submittedRef.name} has been added to the member directory and is
                                ready for initial deposit posting.
                            </p>
                        </div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Section 1: Personal & Contact */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            1. Personal &amp; Contact Information
                        </h2>
                        <p className="mb-4 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Matches the applicant&apos;s National ID or Passport details.
                        </p>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="block sm:col-span-2">
                                <span className={labelClass}>Full Legal Name *</span>
                                <input
                                    required
                                    name="fullName"
                                    value={form.fullName}
                                    onChange={handleChange}
                                    placeholder="e.g., Grace Wanjiku Mwangi"
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>National ID / Passport *</span>
                                <input
                                    required
                                    name="idNumber"
                                    value={form.idNumber}
                                    onChange={handleChange}
                                    placeholder="e.g., 28419304"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Phone Number (for SMS OTP) *</span>
                                <input
                                    required
                                    name="phone"
                                    value={form.phone}
                                    onChange={handleChange}
                                    placeholder="+254 7XX XXX XXX"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Email Address</span>
                                <input
                                    type="email"
                                    name="email"
                                    value={form.email}
                                    onChange={handleChange}
                                    placeholder="member@example.com"
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Date of Birth *</span>
                                <input
                                    required
                                    type="date"
                                    name="dob"
                                    value={form.dob}
                                    onChange={handleChange}
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Gender</span>
                                <select
                                    name="gender"
                                    value={form.gender}
                                    onChange={handleChange}
                                    className={inputClass}
                                >
                                    <option>Female</option>
                                    <option>Male</option>
                                    <option>Prefer not to say</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className={labelClass}>County</span>
                                <input
                                    name="county"
                                    value={form.county}
                                    onChange={handleChange}
                                    placeholder="e.g., Mombasa"
                                    className={inputClass}
                                />
                            </label>
                        </div>
                    </section>

                    {/* Section 2: Group & Opening Balances */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            2. Member Group &amp; Opening Contributions
                        </h2>
                        <p className="mb-4 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Assign a SACCO group and optional opening deposit/share figures.
                        </p>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="block">
                                <span className={labelClass}>Member Group *</span>
                                <select
                                    name="group"
                                    value={form.group}
                                    onChange={handleChange}
                                    className={inputClass}
                                >
                                    <option>Nairobi Teachers</option>
                                    <option>Kisumu Traders</option>
                                    <option>Mombasa Coastal</option>
                                    <option>Kiambu Agribusiness</option>
                                    <option>Eldoret Dairy</option>
                                    <option>Machakos Civil</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className={labelClass}>Employment Type</span>
                                <select
                                    name="employment"
                                    value={form.employment}
                                    onChange={handleChange}
                                    className={inputClass}
                                >
                                    <option>Salaried</option>
                                    <option>Self-Employed / Business</option>
                                    <option>Agribusiness</option>
                                    <option>Contract</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className={labelClass}>Monthly Income (KSh)</span>
                                <input
                                    type="number"
                                    min="0"
                                    name="monthlyIncome"
                                    value={form.monthlyIncome}
                                    onChange={handleChange}
                                    placeholder="e.g., 65000"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Opening Savings (KSh)</span>
                                <input
                                    type="number"
                                    min="0"
                                    name="initialSavings"
                                    value={form.initialSavings}
                                    onChange={handleChange}
                                    placeholder="e.g., 5000"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Initial Share Capital (KSh)</span>
                                <input
                                    type="number"
                                    min="0"
                                    name="initialShares"
                                    value={form.initialShares}
                                    onChange={handleChange}
                                    placeholder="e.g., 10000"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                        </div>
                    </section>

                    {/* Section 3: Next of Kin */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            3. Next of Kin Details
                        </h2>
                        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <label className="block">
                                <span className={labelClass}>Full Name *</span>
                                <input
                                    required
                                    name="nokName"
                                    value={form.nokName}
                                    onChange={handleChange}
                                    placeholder="Full name"
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Phone Number *</span>
                                <input
                                    required
                                    name="nokPhone"
                                    value={form.nokPhone}
                                    onChange={handleChange}
                                    placeholder="+254 7XX XXX XXX"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Relationship</span>
                                <select
                                    name="nokRelation"
                                    value={form.nokRelation}
                                    onChange={handleChange}
                                    className={inputClass}
                                >
                                    <option>Spouse</option>
                                    <option>Parent</option>
                                    <option>Sibling</option>
                                    <option>Child</option>
                                    <option>Other</option>
                                </select>
                            </label>
                        </div>
                    </section>

                    <div className="flex items-center justify-end gap-3">
                        <button
                            type="button"
                            onClick={() => setForm(INITIAL_FORM)}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                        >
                            Reset Form
                        </button>
                        <button
                            type="submit"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#004395]"
                        >
                            <UserPlus className="h-4 w-4" />
                            Register Member
                        </button>
                    </div>
                </form>
            </div>
        </StaffLayout>
    );
}