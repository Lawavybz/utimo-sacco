import { useState } from "react";
import { UserPlus, Users, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_STAFF = [
    {
        id: "ADM-001",
        name: "Beatrice Njeri",
        role: "SACCO Administrator",
        email: "b.njeri@utimosacco.co.ke",
        phone: "+254 711 200 101",
        status: "Active",
        lastSignIn: "25 Dec 2026, 08:02",
    },
    {
        id: "CRD-014",
        name: "Samuel Kiprop",
        role: "Senior Credit Officer",
        email: "s.kiprop@utimosacco.co.ke",
        phone: "+254 722 418 902",
        status: "Active",
        lastSignIn: "25 Dec 2026, 09:45",
    },
    {
        id: "CRD-019",
        name: "Esther Muthoni",
        role: "Credit Officer",
        email: "e.muthoni@utimosacco.co.ke",
        phone: "+254 734 812 550",
        status: "Active",
        lastSignIn: "24 Dec 2026, 17:10",
    },
    {
        id: "TEL-008",
        name: "Mercy Akinyi",
        role: "Teller / Cashier",
        email: "m.akinyi@utimosacco.co.ke",
        phone: "+254 705 339 114",
        status: "Active",
        lastSignIn: "24 Dec 2026, 16:55",
    },
    {
        id: "AUD-003",
        name: "Daniel Wekesa",
        role: "Internal Auditor",
        email: "d.wekesa@utimosacco.co.ke",
        phone: "+254 719 903 441",
        status: "Inactive",
        lastSignIn: "12 Dec 2026, 14:20",
    },
];

export default function StaffMembersPage() {
    const [staff, setStaff] = useState(INITIAL_STAFF);
    const [modalOpen, setModalOpen] = useState(false);
    const [form, setForm] = useState({
        name: "",
        role: "Credit Officer",
        email: "",
        phone: "",
    });

    const handleAdd = (e) => {
        e.preventDefault();
        const prefix = form.role.slice(0, 3).toUpperCase();
        setStaff((prev) => [
            {
                id: `${prefix}-0${20 + prev.length}`,
                name: form.name,
                role: form.role,
                email: form.email,
                phone: form.phone,
                status: "Active",
                lastSignIn: "Never",
            },
            ...prev,
        ]);
        setForm({ name: "", role: "Credit Officer", email: "", phone: "" });
        setModalOpen(false);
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
            <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                <div className="flex flex-col gap-2 border-b border-[#E2E8F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E3A5F]">
                    <h2 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                        Staff Members ({staff.length})
                    </h2>
                    <span className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                        2FA enforced for all Administrators &amp; Committee
                    </span>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                        <thead>
                            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                <th className="px-5 py-3.5">Staff ID</th>
                                <th className="px-5 py-3.5">Name</th>
                                <th className="px-5 py-3.5">Role</th>
                                <th className="px-5 py-3.5">Contact</th>
                                <th className="px-5 py-3.5">Status</th>
                                <th className="px-5 py-3.5">Last Sign-In</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                            {staff.map((person) => (
                                <tr
                                    key={person.id}
                                    className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                >
                                    <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                        {person.id}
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
                                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${person.status === "Active"
                                                    ? "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300"
                                                    : "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300"
                                                }`}
                                        >
                                            {person.status}
                                        </span>
                                    </td>
                                    <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                        {person.lastSignIn}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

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
                                    value={form.name}
                                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                                    placeholder="e.g., Jane Mwende"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Role *
                                </span>
                                <select
                                    value={form.role}
                                    onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option>SACCO Administrator</option>
                                    <option>Credit Committee Member</option>
                                    <option>Senior Credit Officer</option>
                                    <option>Credit Officer</option>
                                    <option>Teller / Cashier</option>
                                    <option>Internal Auditor</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Work Email *
                                </span>
                                <input
                                    required
                                    type="email"
                                    value={form.email}
                                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                                    placeholder="name@utimosacco.co.ke"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Phone Number *
                                </span>
                                <input
                                    required
                                    value={form.phone}
                                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                                    placeholder="+254 7XX XXX XXX"
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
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
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                Create Account
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}