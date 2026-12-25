import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Download,
    Printer,
    Search,
    UserPlus,
    Users,
    X,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_MEMBERS = [
    {
        id: "UTM-01042",
        name: "Grace Wanjiku Mwangi",
        group: "Nairobi Teachers",
        phone: "+254 712 348 910",
        email: "grace.mwangi@utimo.co.ke",
        joinDate: "14 Mar 2022",
        joinYear: "2022",
        status: "Active",
        savings: 485200,
        shares: 120000,
        idNumber: "28419304",
    },
    {
        id: "UTM-01089",
        name: "David Ochieng Otieno",
        group: "Kisumu Traders",
        phone: "+254 722 619 405",
        email: "david.otieno@utimo.co.ke",
        joinDate: "02 Aug 2021",
        joinYear: "2021",
        status: "Active",
        savings: 620000,
        shares: 150000,
        idNumber: "26590211",
    },
    {
        id: "UTM-01154",
        name: "Amina Hassan Mohamed",
        group: "Mombasa Coastal",
        phone: "+254 733 904 112",
        email: "amina.hassan@utimo.co.ke",
        joinDate: "19 Jan 2023",
        joinYear: "2023",
        status: "Active",
        savings: 210500,
        shares: 65000,
        idNumber: "31204892",
    },
    {
        id: "UTM-00976",
        name: "Peter Kamau Njoroge",
        group: "Kiambu Agribusiness",
        phone: "+254 718 452 330",
        email: "peter.njoroge@utimo.co.ke",
        joinDate: "11 Nov 2020",
        joinYear: "2020",
        status: "Active",
        savings: 340000,
        shares: 95000,
        idNumber: "24903185",
    },
    {
        id: "UTM-01208",
        name: "Faith Chebet Korir",
        group: "Eldoret Dairy",
        phone: "+254 701 774 820",
        email: "faith.korir@utimo.co.ke",
        joinDate: "05 Jun 2024",
        joinYear: "2024",
        status: "Pending",
        savings: 45000,
        shares: 15000,
        idNumber: "34981207",
    },
    {
        id: "UTM-00834",
        name: "Johnstone Mutua Musyoka",
        group: "Machakos Civil",
        phone: "+254 720 315 668",
        email: "johnstone.mutua@utimo.co.ke",
        joinDate: "22 Sep 2019",
        joinYear: "2019",
        status: "Inactive",
        savings: 12400,
        shares: 50000,
        idNumber: "21830476",
    },
];

const GROUPS = [
    "All Groups",
    "Nairobi Teachers",
    "Kisumu Traders",
    "Mombasa Coastal",
    "Kiambu Agribusiness",
    "Eldoret Dairy",
    "Machakos Civil",
];

const STATUS_BADGES = {
    Active:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Pending:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    Inactive:
        "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
};

const formatKsh = (amount) => `KSh ${amount.toLocaleString("en-KE")}`;

export default function AllMembersPage() {
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All Statuses");
    const [groupFilter, setGroupFilter] = useState("All Groups");
    const [yearFilter, setYearFilter] = useState("Any Time");
    const [selectedMember, setSelectedMember] = useState(null);

    const filteredMembers = useMemo(() => {
        const q = search.trim().toLowerCase();
        return INITIAL_MEMBERS.filter((m) => {
            const matchesSearch =
                !q ||
                m.id.toLowerCase().includes(q) ||
                m.name.toLowerCase().includes(q) ||
                m.phone.toLowerCase().includes(q);
            const matchesStatus =
                statusFilter === "All Statuses" || m.status === statusFilter;
            const matchesGroup =
                groupFilter === "All Groups" || m.group === groupFilter;
            const matchesYear =
                yearFilter === "Any Time" || m.joinYear === yearFilter;
            return matchesSearch && matchesStatus && matchesGroup && matchesYear;
        });
    }, [search, statusFilter, groupFilter, yearFilter]);

    const headerActions = (
        <>
            <button
                type="button"
                onClick={() => window.alert("Exported filtered member list to CSV.")}
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1E3A5F]"
            >
                <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                Export Filtered
            </button>
            <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1E3A5F]"
            >
                <Printer className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                Print List
            </button>
            <Link
                to="/admin/members/register"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#004395] sm:text-sm"
            >
                <UserPlus className="h-4 w-4" />
                Register Member
            </Link>
        </>
    );

    return (
        <StaffLayout
            title="All Members"
            icon={Users}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Members", path: "/admin/members" },
                { label: "All Members" },
            ]}
            subtitle="Directory of 1,284 registered SACCO members, savings balances, and share capital"
            headerActions={headerActions}
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {/* Filters Card */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Search Members
                            </span>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Member no., name, or phone..."
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none transition-colors focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]"
                                />
                            </div>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Membership Status
                            </span>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option>All Statuses</option>
                                <option>Active</option>
                                <option>Pending</option>
                                <option>Inactive</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Member Group
                            </span>
                            <select
                                value={groupFilter}
                                onChange={(e) => setGroupFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                {GROUPS.map((g) => (
                                    <option key={g}>{g}</option>
                                ))}
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Join Date
                            </span>
                            <select
                                value={yearFilter}
                                onChange={(e) => setYearFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option>Any Time</option>
                                <option>2024</option>
                                <option>2023</option>
                                <option>2022</option>
                                <option>2021</option>
                                <option>2020</option>
                                <option>2019</option>
                            </select>
                        </label>
                    </div>
                </section>

                {/* Members Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Member No.</th>
                                    <th className="px-5 py-3.5">Member Name</th>
                                    <th className="px-5 py-3.5">Phone</th>
                                    <th className="px-5 py-3.5">Join Date</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Savings Balance</th>
                                    <th className="px-5 py-3.5 text-right">Share Balance</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filteredMembers.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-10 text-center text-sm text-[#475569] dark:text-[#95ACD4]"
                                        >
                                            No members match your current filters.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredMembers.map((member) => (
                                        <tr
                                            key={member.id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                                {member.id}
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {member.name}
                                                </p>
                                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                    {member.group}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {member.phone}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {member.joinDate}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGES[member.status]
                                                        }`}
                                                >
                                                    {member.status}
                                                </span>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(member.savings)}
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                                {formatKsh(member.shares)}
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedMember(member)}
                                                    className="font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                >
                                                    View
                                                </button>
                                                <span className="mx-2 text-[#CBD5E1]">|</span>
                                                <Link
                                                    to="/admin/members/register"
                                                    className="font-medium text-[#475569] hover:text-[#0F294A] hover:underline dark:text-[#95ACD4] dark:hover:text-white"
                                                >
                                                    Edit
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Bar */}
                    <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E2E8F0] px-5 py-3.5 text-xs text-[#475569] sm:flex-row dark:border-[#1E3A5F] dark:text-[#95ACD4]">
                        <p className="tabular-nums">
                            Showing 1 to {filteredMembers.length} of 1,284 members
                        </p>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled
                                className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-[#94A3B8] dark:border-white/10"
                            >
                                Previous
                            </button>
                            <button
                                type="button"
                                className="tabular-nums rounded-md bg-[#1D5BB8] px-3 py-1.5 font-semibold text-white"
                            >
                                1
                            </button>
                            <button
                                type="button"
                                className="tabular-nums rounded-md border border-[#E2E8F0] px-3 py-1.5 text-[#0F294A] hover:bg-[#EFF4FF] dark:border-white/10 dark:text-white dark:hover:bg-[#183152]"
                            >
                                2
                            </button>
                            <button
                                type="button"
                                className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-[#0F294A] hover:bg-[#EFF4FF] dark:border-white/10 dark:text-white dark:hover:bg-[#183152]"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </section>
            </div>

            {/* Member Quick-View Modal */}
            {selectedMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3A5F]">
                            <div>
                                <p className="tabular-nums text-xs font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                    {selectedMember.id}
                                </p>
                                <h3 className="text-lg font-semibold text-[#0F294A] dark:text-white">
                                    {selectedMember.name}
                                </h3>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    {selectedMember.group}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedMember(null)}
                                aria-label="Close modal"
                                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:text-sm">
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">Phone</p>
                                <p className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {selectedMember.phone}
                                </p>
                            </div>
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">National ID</p>
                                <p className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {selectedMember.idNumber}
                                </p>
                            </div>
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">Email</p>
                                <p className="break-all font-medium text-[#0F294A] dark:text-white">
                                    {selectedMember.email}
                                </p>
                            </div>
                            <div>
                                <p className="text-[#475569] dark:text-[#95ACD4]">Join Date</p>
                                <p className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {selectedMember.joinDate}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#EFF4FF] p-3 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Savings Balance
                                </p>
                                <p className="tabular-nums mt-0.5 text-base font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(selectedMember.savings)}
                                </p>
                            </div>
                            <div className="rounded-xl bg-[#EFF4FF] p-3 dark:bg-[#183152]">
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Share Capital
                                </p>
                                <p className="tabular-nums mt-0.5 text-base font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(selectedMember.shares)}
                                </p>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedMember(null)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:text-white dark:hover:bg-[#183152]"
                            >
                                Close
                            </button>
                            <Link
                                to="/admin/loans/applications"
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                View Loans
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </StaffLayout>
    );
}