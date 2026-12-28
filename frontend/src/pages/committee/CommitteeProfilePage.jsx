import { ShieldCheck, Mail, Phone, BadgeCheck, Lock, User } from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import { getDisplayUser, getStoredUser } from "../../api/client";

export default function CommitteeProfilePage() {
    const displayUser = getDisplayUser({
        name: "Committee Member",
        role: "Credit Committee",
        initials: "CC",
    });
    const storedUser = getStoredUser() || {};

    const committeeId = storedUser.staff_number || storedUser.staff_code || "—";
    const email = storedUser.email || "—";
    const phone = storedUser.phone_e164 || storedUser.phone || "—";
    const roleLabel = displayUser.role || "Credit Committee Member";

    return (
        <CommitteeLayout
            title="Profile & Help"
            subtitle="Role assignment, committee credentials, and account security."
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                { label: "Profile & Help" },
            ]}
        >
            <div>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <section className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#0F294A] text-2xl font-bold text-white">
                            {displayUser.initials || "CC"}
                        </div>
                        <h2 className="mt-4 text-lg font-bold text-[#0F294A] dark:text-white">
                            {displayUser.name}
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {roleLabel}
                            {committeeId !== "—" ? ` · ${committeeId}` : ""}
                        </p>
                        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                            <BadgeCheck className="h-3.5 w-3.5" />
                            Active Voting Member
                        </span>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="flex items-center gap-2 border-b border-slate-100 pb-4 text-base font-semibold text-[#0F294A] dark:border-slate-800 dark:text-white">
                            <User className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                            Account Details
                        </h3>

                        <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Work Email
                                </dt>
                                <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-[#0F294A] dark:text-white">
                                    <Mail className="h-4 w-4 text-slate-400" />
                                    {email}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Committee ID
                                </dt>
                                <dd className="mt-1 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    {committeeId}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Phone Number
                                </dt>
                                <dd className="mt-1 inline-flex items-center gap-1.5 font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    <Phone className="h-4 w-4 text-slate-400" />
                                    {phone}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Two-Factor Authentication
                                </dt>
                                <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-[#006D30] dark:text-emerald-400">
                                    <ShieldCheck className="h-4 w-4" />
                                    Enforced (Privileged Role)
                                </dd>
                            </div>
                            <div className="sm:col-span-2">
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Access Scope
                                </dt>
                                <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                                    <Lock className="h-4 w-4 text-slate-400" />
                                    Review &amp; Final Decision Only
                                </dd>
                            </div>
                        </dl>
                    </section>
                </div>
            </div>
        </CommitteeLayout>
    );
}