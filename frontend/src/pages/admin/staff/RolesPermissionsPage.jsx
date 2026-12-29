import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Shield, ShieldCheck } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

export default function RolesPermissionsPage() {
    const [roles, setRoles] = useState([]);
    const [permissions, setPermissions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        apiRequest("/api/admin/staff/roles-permissions")
            .then((res) => {
                if (cancelled) return;
                setRoles(res?.roles || []);
                setPermissions(res?.permissions || []);
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(err?.message || "Failed to load roles and permissions.");
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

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
            <div className="space-y-5">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-sm text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B] shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                        Loading roles and permissions...
                    </div>
                ) : (
                    <>
                        {/* Active Staff Roles Summary */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            {roles.map((r) => (
                                <div
                                    key={r.role_code}
                                    className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {r.role_code}
                                        </span>
                                        <span className="rounded-full bg-[#E6F0FA] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#0F294A] dark:bg-[#183152] dark:text-[#EBF1FF]">
                                            {r.member_count} staff
                                        </span>
                                    </div>
                                    <p className="mt-1.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                                        {r.role_name}
                                    </p>
                                    <p className="mt-1 text-xs text-[#475569] dark:text-[#95ACD4]">
                                        {r.description}
                                    </p>
                                </div>
                            ))}
                        </div>

                        <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="flex flex-col gap-2 border-b border-[#E2E8F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E3A5F]">
                                <div>
                                    <h2 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                        Roles &amp; Permissions Matrix
                                    </h2>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Live records from <code>roles</code>, <code>permissions</code>, and <code>role_permissions</code>
                                    </p>
                                </div>
                                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-[11px] font-semibold text-[#9B4500] dark:bg-amber-950/70 dark:text-amber-300">
                                    <Shield className="h-3.5 w-3.5" />
                                    RBAC Active
                                </span>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[720px] border-collapse text-left text-xs sm:text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                            <th className="px-5 py-3.5">Area &amp; Permission</th>
                                            {roles.map((r) => (
                                                <th key={r.role_code} className="px-5 py-3.5 text-center">
                                                    {r.role_name}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                        {permissions.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={roles.length + 1}
                                                    className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                                >
                                                    No granular rows seeded in <code>permissions</code> yet. Role access is currently enforced by backend role codes ({roles.map((r) => r.role_code).join(", ")}).
                                                </td>
                                            </tr>
                                        ) : (
                                            permissions.map((perm) => (
                                                <tr
                                                    key={perm.permission_id}
                                                    className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                                >
                                                    <td className="px-5 py-4">
                                                        <p className="font-semibold text-[#0F294A] dark:text-white">
                                                            {perm.area} — {perm.permission_name}
                                                        </p>
                                                        <p className="text-[11px] font-mono text-[#64748B] dark:text-[#95ACD4]">
                                                            {perm.permission_code}
                                                        </p>
                                                    </td>
                                                    {roles.map((r) => (
                                                        <td key={r.role_code} className="px-5 py-4 text-center">
                                                            {perm.role_codes.includes(r.role_code) ? (
                                                                <CheckCircle2 className="mx-auto h-4 w-4 text-[#006D30] dark:text-emerald-400" />
                                                            ) : (
                                                                <span className="text-xs text-[#94A3B8]">—</span>
                                                            )}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </>
                )}
            </div>
        </StaffLayout>
    );
}