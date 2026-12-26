import { ShieldCheck, Mail, BadgeCheck, Lock, User } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import CommitteeLayout from "../../components/CommitteeLayout";

export default function CommitteeProfilePage() {
    return (
        <CommitteeLayout title="Profile & Help">
            <div>
                <PageHeader
                    title="My Committee Profile"
                    subtitle="Role assignment, committee credentials, and account security."
                />

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <section className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#0F294A] text-2xl font-bold text-white">
                            MM
                        </div>
                        <h2 className="mt-4 text-lg font-bold text-[#0F294A] dark:text-white">
                            Margaret Muthoni
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Credit Committee Member · CC-003
                        </p>
                        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                            <BadgeCheck className="h-3.5 w-3.5" />
                            Active Voting Member
                        </span>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="flex items-center gap-2 text-base font-semibold text-[#0F294A] pb-4 border-b border-slate-100 dark:text-white dark:border-slate-800">
                            <User className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                            Account Details
                        </h3>

                        <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Work Email
                                </dt>
                                <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-[#0F294A] dark:text-white">
                                    <Mail className="h-4 w-4 text-slate-400" />
                                    m.muthoni@utimosacco.co.ke
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Committee ID
                                </dt>
                                <dd className="mt-1 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    CC-003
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
                            <div>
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