import { BadgeCheck, Mail, ShieldCheck, Lock, User } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

export default function FinanceProfilePage() {
    return (
        <FinanceLayout title="Profile & Help">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <section className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#0F294A] text-2xl font-bold text-white">
                        MA
                    </div>
                    <h2 className="mt-4 text-lg font-bold text-[#0F294A] dark:text-white">
                        Mercy Akinyi
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        SACCO Accountant · FIN-008
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        Verified Finance Staff
                    </span>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="flex items-center gap-2 text-base font-semibold text-[#0F294A] pb-4 border-b border-slate-100 dark:text-white dark:border-slate-800">
                        <User className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                        Account &amp; Permission Summary
                    </h3>
                    <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                        <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Work Email
                            </dt>
                            <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-[#0F294A] dark:text-white">
                                <Mail className="h-4 w-4 text-slate-400" />
                                m.akinyi@utimosacco.co.ke
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Staff ID
                            </dt>
                            <dd className="mt-1 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                FIN-008
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Two-Factor Authentication
                            </dt>
                            <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-[#006D30] dark:text-emerald-400">
                                <ShieldCheck className="h-4 w-4" />
                                Enabled (Privileged Role)
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Access Boundaries
                            </dt>
                            <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                                <Lock className="h-4 w-4 text-slate-400" />
                                Ledger, Reconciliation &amp; Reports Only
                            </dd>
                        </div>
                    </dl>
                </section>
            </div>
        </FinanceLayout>
    );
}