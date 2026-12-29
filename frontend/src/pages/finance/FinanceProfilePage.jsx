import { useMemo } from "react";
import { BadgeCheck, Mail, Phone, ShieldCheck, Lock, User } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

function readStoredUser() {
    try {
        const raw =
            localStorage.getItem("utimo_user") ||
            localStorage.getItem("user") ||
            sessionStorage.getItem("utimo_user") ||
            sessionStorage.getItem("user");
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function getInitials(name) {
    if (!name) return "FS";
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getRoleLabel(roles) {
    const list = Array.isArray(roles) ? roles.map((r) => String(r).toUpperCase()) : [];
    if (list.includes("ADMINISTRATOR")) return "System Administrator";
    if (list.includes("ACCOUNTANT")) return "SACCO Accountant";
    return "Finance Staff";
}

export default function FinanceProfilePage() {
    const user = useMemo(() => readStoredUser(), []);

    const fullName = user.display_name || user.full_name || "Finance Staff";
    const initials = getInitials(fullName);
    const staffId = user.staff_number || user.staff_id || "—";
    const email = user.email || "—";
    const phone = user.phone_e164 || user.phone || "—";
    const roleLabel = getRoleLabel(user.roles);

    const hasMfa =
        user.mfa_enabled === true ||
        user.two_factor_enabled === true ||
        user.mfa_enabled === 1;

    return (
        <FinanceLayout title="Profile & Help">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <section className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#0F294A] text-2xl font-bold text-white">
                        {initials}
                    </div>
                    <h2 className="mt-4 text-lg font-bold text-[#0F294A] dark:text-white">
                        {fullName}
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {roleLabel}
                        {staffId !== "—" ? ` · ${staffId}` : ""}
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
                            <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-[#0F294A] dark:text-white break-all">
                                <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                                {email}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Staff ID
                            </dt>
                            <dd className="mt-1 font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                {staffId}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Phone Number
                            </dt>
                            <dd className="mt-1 inline-flex items-center gap-1.5 font-medium tabular-nums text-[#0F294A] dark:text-white">
                                <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                                {phone}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Two-Factor Authentication
                            </dt>
                            <dd
                                className={`mt-1 inline-flex items-center gap-1.5 font-medium ${
                                    hasMfa
                                        ? "text-[#006D30] dark:text-emerald-400"
                                        : "text-slate-600 dark:text-slate-400"
                                }`}
                            >
                                <ShieldCheck className="h-4 w-4 shrink-0" />
                                {hasMfa
                                    ? "Enabled (Privileged Role)"
                                    : "Standard Session"}
                            </dd>
                        </div>
                        <div className="sm:col-span-2">
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Access Boundaries
                            </dt>
                            <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                                <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                                Ledger, Reconciliation &amp; Reports Only
                            </dd>
                        </div>
                    </dl>
                </section>
            </div>
        </FinanceLayout>
    );
}