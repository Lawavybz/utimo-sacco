import { CheckCircle2, Shield, ShieldCheck } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const MATRIX = [
    {
        action: "Members — View & Register Member",
        flag: null,
        admin: "check",
        committee: "View Only",
        officer: "check",
        teller: "check",
    },
    {
        action: "Loans — Appraise & View ML Risk Score",
        flag: null,
        admin: "check",
        committee: "check",
        officer: "check",
        teller: "—",
    },
    {
        action: "Loans — Final Loan Approval",
        flag: "Sensitive",
        admin: "Override Only",
        committee: "check",
        officer: "—",
        teller: "—",
    },
    {
        action: "Loans — Disbursement Release",
        flag: "Sensitive",
        admin: "check",
        committee: "—",
        officer: "—",
        teller: "—",
    },
    {
        action: "Transactions — Reversal & Adjustment",
        flag: "High Risk",
        admin: "check",
        committee: "—",
        officer: "—",
        teller: "—",
    },
    {
        action: "Reports — Export Financial & Risk Data",
        flag: "Sensitive",
        admin: "check",
        committee: "check",
        officer: "—",
        teller: "—",
    },
];

function Cell({ value }) {
    if (value === "check") {
        return (
            <CheckCircle2 className="mx-auto h-4 w-4 text-[#006D30] dark:text-emerald-400" />
        );
    }
    return (
        <span className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
            {value}
        </span>
    );
}

export default function RolesPermissionsPage() {
    return (
        <StaffLayout
            title="Roles & Permissions"
            icon={ShieldCheck}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Staff & Access", path: "/admin/staff/members" },
                { label: "Roles & Permissions" },
            ]}
            subtitle="Audit role-based access controls across all SACCO operations"
        >
            <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                <div className="flex flex-col gap-2 border-b border-[#E2E8F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E3A5F]">
                    <div>
                        <h2 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                            Roles &amp; Permissions Matrix
                        </h2>
                        <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                            Sensitive financial and export controls are highlighted in amber/red for audit visibility
                        </p>
                    </div>
                    <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-[11px] font-semibold text-[#9B4500] dark:bg-amber-950/70 dark:text-amber-300">
                        <Shield className="h-3.5 w-3.5" />
                        Sensitive Permission
                    </span>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] border-collapse text-left text-xs sm:text-[13px]">
                        <thead>
                            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                <th className="px-5 py-3.5">Area &amp; Action</th>
                                <th className="px-5 py-3.5 text-center">Administrator</th>
                                <th className="px-5 py-3.5 text-center">Credit Committee</th>
                                <th className="px-5 py-3.5 text-center">Credit Officer</th>
                                <th className="px-5 py-3.5 text-center">Teller</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                            {MATRIX.map((row) => (
                                <tr
                                    key={row.action}
                                    className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                >
                                    <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                        <span className="mr-2">{row.action}</span>
                                        {row.flag && (
                                            <span
                                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${row.flag === "High Risk"
                                                        ? "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300"
                                                        : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/70 dark:text-amber-300"
                                                    }`}
                                            >
                                                {row.flag}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-5 py-4 text-center">
                                        <Cell value={row.admin} />
                                    </td>
                                    <td className="px-5 py-4 text-center">
                                        <Cell value={row.committee} />
                                    </td>
                                    <td className="px-5 py-4 text-center">
                                        <Cell value={row.officer} />
                                    </td>
                                    <td className="px-5 py-4 text-center">
                                        <Cell value={row.teller} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </StaffLayout>
    );
}