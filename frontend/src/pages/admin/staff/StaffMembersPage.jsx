import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Mail, UserPlus, Users, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const STATUS_BADGE = {
    ACTIVE:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    INVITED:
        "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-950/70 dark:text-blue-300",
    LOCKED:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    DISABLED:
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
};

function formatLastLogin(iso) {
    if (!iso) return "Never";
    try {
        return new Date(iso).toLocaleString("en-KE", {
            timeZone: "Africa/Nairobi",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return iso;
    }
}

export default function StaffMembersPage() {
    const toast = useToast();

    const [staff, setStaff] = useState([]);
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [modalOpen, setModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [createdNotice, setCreatedNotice] = useState(null);
    const [form, setForm] = useState({
        display_name: "",
        role_code: "CREDIT_OFFICER",
        staff_title: "",
        email: "",
        phone_e164: "",
        mfa_required: true,
    });

    const fetchStaff = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiRequest("/api/admin/staff/members");
            setStaff(res?.items || []);
            setRoles(res?.roles || []);
        } catch (err) {
            setError(err?.message || "Failed to load staff members.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStaff();
    }, [fetchStaff]);

    const handleAdd = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await apiRequest("/api/admin/staff/members", {
                method: "POST",
                body: JSON.stringify(form),
            });
            setCreatedNotice(res);
            toast.success(
                "Staff Account Created",
                res.email_sent
                    ? `Temporary password emailed to ${res.email}.`
                    : `Created ${res.staff_number}. SMTP failed — copy the fallback password.`
            );
            setForm({
                display_name: "",
                role_code: "CREDIT_OFFICER",
                staff_title: "",
                email: "",
                phone_e164: "",
                mfa_required: true,
            });
            setModalOpen(false);
            await fetchStaff();
        } catch (err) {
            toast.error("Creation Failed", err?.message || "Could not create staff account.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleStatus = async (person) => {
        const nextStatus = person.status === "DISABLED" ? "ACTIVE" : "DISABLED";
        try {
            await apiRequest(`/api/admin/staff/members/${person.user_id}/status`, {
                method: "PATCH",
                body: JSON.stringify({ account_status: nextStatus }),
            });
            toast.success(
                "Status Updated",
                `${person.staff_number} is now ${nextStatus}.`
            );
            await fetchStaff();
        } catch (err) {
            toast.error("Update Failed", err?.message || "Could not update status.");
        }
    };

    return (
        <StaffLayout
            title="Staff Members"
            icon={Users}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Staff & Access", path: "/admin/staff/members" },
                { label: "Staff Members" },
            ]}
            subtitle="Manage SACCO staff accounts, role assignments, and sign-in status"
            headerActions={
                <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                >
                    <UserPlus className="h-4 w-4" />
                    Add Staff
                </button>
            }
        >
            <div className="space-y-5">
                {createdNotice && (
                    <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-[#DCFCE7] p-4 text-sm text-[#00210A] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30]" />
                            <div>
                                <p className="font-semibold">
                                    Created {createdNotice.staff_number} ({createdNotice.email})
                                </p>
                                {createdNotice.email_sent ? (
                                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs">
                                        <Mail className="h-3.5 w-3.5" />
                                        Welcome email with temporary password sent. Status is{" "}
                                        <strong>INVITED</strong> until first sign-in.
                                    </p>
                                ) : (
                                    <p className="mt-1 text-xs">
                                        SMTP could not send the email ({createdNotice.email_error}).
                                        Share this one-time temporary password securely:{" "}
                                        <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono font-bold text-[#0F294A]">
                                            {createdNotice.temp_password_fallback}
                                        </code>
                                    </p>
                                )}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setCreatedNotice(null)}
                            className="rounded-lg p-1 hover:bg-black/5"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-sm text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="flex flex-col gap-2 border-b border-[#E2E8F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E3A5F]">
                        <h2 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                            Staff Members ({staff.length})
                        </h2>
                        <span className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                            New accounts start as INVITED with a random temporary password
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Staff ID</th>
                                    <th className="px-5 py-3.5">Name</th>
                                    <th className="px-5 py-3.5">Role</th>
                                    <th className="px-5 py-3.5">Contact</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5">Last Sign-In</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                                            Loading staff members...
                                        </td>
                                    </tr>
                                ) : (
                                    staff.map((person) => (
                                        <tr
                                            key={person.user_id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {person.staff_number}
                                            </td>
                                            <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {person.name}
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {person.role}
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                <span>{person.email}</span>
                                                <span className="tabular-nums block text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                    {person.phone}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[person.status] ||
                                                        "bg-[#F1F5F9] text-[#334155]"
                                                        }`}
                                                >
                                                    {person.status}
                                                </span>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                                {formatLastLogin(person.last_login_at)}
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleStatus(person)}
                                                    className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:text-white dark:hover:bg-[#183152]"
                                                >
                                                    {person.status === "DISABLED"
                                                        ? "Reactivate"
                                                        : "Disable"}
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

            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleAdd}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Add Staff Account
                            </h3>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="space-y-3.5">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Full Name *
                                </span>
                                <input
                                    required
                                    value={form.display_name}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, display_name: e.target.value }))
                                    }
                                    placeholder="e.g., Jane Mwende"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Role *
                                </span>
                                <select
                                    value={form.role_code}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, role_code: e.target.value }))
                                    }
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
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
                                    Job Title (Optional)
                                </span>
                                <input
                                    value={form.staff_title}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, staff_title: e.target.value }))
                                    }
                                    placeholder="e.g., Senior Credit Officer"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Work Email *
                                </span>
                                <input
                                    required
                                    type="email"
                                    value={form.email}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, email: e.target.value }))
                                    }
                                    placeholder="name@utimosacco.co.ke"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Phone Number
                                </span>
                                <input
                                    value={form.phone_e164}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, phone_e164: e.target.value }))
                                    }
                                    placeholder="+2547XXXXXXXX"
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <p className="rounded-lg bg-[#E6F0FA] px-3 py-2 text-xs text-[#1D5BB8] dark:bg-blue-950/50 dark:text-blue-300">
                                A random temporary password will be generated and emailed to the staff member automatically.
                            </p>
                        </div>
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395] disabled:opacity-60"
                            >
                                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                {submitting ? "Creating..." : "Create & Email Invite"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}