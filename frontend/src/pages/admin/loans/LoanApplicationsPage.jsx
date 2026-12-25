import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, FileSearch } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const APPLICATIONS = [
    {
        ref: "APP-2026-0891",
        member: "Grace Wanjiku Mwangi",
        memberNo: "UTM-01042",
        amount: 450000,
        product: "Development Loan",
        submitted: "23 Dec 2026",
        officer: "Samuel Kiprop",
        status: "Under Appraisal",
        actionLabel: "Appraise",
        actionTo: "/admin/loans/appraisal",
    },
    {
        ref: "APP-2026-0894",
        member: "Amina Hassan Mohamed",
        memberNo: "UTM-01154",
        amount: 300000,
        product: "Emergency Loan",
        submitted: "24 Dec 2026",
        officer: "Esther Muthoni",
        status: "Pending Review",
        actionLabel: "Open",
        actionTo: "/admin/loans/appraisal",
    },
    {
        ref: "APP-2026-0887",
        member: "David Ochieng Otieno",
        memberNo: "UTM-01089",
        amount: 850000,
        product: "Business Expansion",
        submitted: "21 Dec 2026",
        officer: "Samuel Kiprop",
        status: "Awaiting Committee",
        actionLabel: "Committee",
        actionTo: "/admin/loans/committee",
    },
    {
        ref: "APP-2026-0882",
        member: "Lucy Wambui Kariuki",
        memberNo: "UTM-01102",
        amount: 180000,
        product: "School Fees Loan",
        submitted: "19 Dec 2026",
        officer: "Esther Muthoni",
        status: "Approved",
        actionLabel: "View",
        actionTo: "/admin/loans/appraisal",
    },
    {
        ref: "APP-2026-0879",
        member: "Johnstone Mutua Musyoka",
        memberNo: "UTM-00834",
        amount: 520000,
        product: "Development Loan",
        submitted: "17 Dec 2026",
        officer: "Samuel Kiprop",
        status: "Declined",
        actionLabel: "View",
        actionTo: "/admin/loans/appraisal",
    },
];

const STATUS_BADGE = {
    "Under Appraisal":
        "bg-[#E0F2FE] text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300",
    "Pending Review":
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    "Awaiting Committee":
        "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/70 dark:text-blue-300",
    Approved:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Declined:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function LoanApplicationsPage() {
    const [statusFilter, setStatusFilter] = useState("All Statuses");
    const [productFilter, setProductFilter] = useState("All Products");
    const [officerFilter, setOfficerFilter] = useState("All Officers");
    const [search, setSearch] = useState("");

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return APPLICATIONS.filter((a) => {
            const matchQ =
                !q ||
                a.ref.toLowerCase().includes(q) ||
                a.member.toLowerCase().includes(q) ||
                a.memberNo.toLowerCase().includes(q);
            const matchStatus =
                statusFilter === "All Statuses" || a.status === statusFilter;
            const matchProduct =
                productFilter === "All Products" || a.product === productFilter;
            const matchOfficer =
                officerFilter === "All Officers" || a.officer === officerFilter;
            return matchQ && matchStatus && matchProduct && matchOfficer;
        });
    }, [statusFilter, productFilter, officerFilter, search]);

    return (
        <StaffLayout
            title="Loan Applications"
            icon={ClipboardList}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Loan Applications" },
            ]}
            subtitle="Track incoming loan requests, assign credit officers, and open detailed risk appraisals"
            headerActions={
                <Link
                    to="/admin/loans/appraisal"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                >
                    <FileSearch className="h-4 w-4" />
                    Open Next Appraisal
                </Link>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {/* Filter Bar */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Status
                            </span>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option>All Statuses</option>
                                <option>Under Appraisal</option>
                                <option>Pending Review</option>
                                <option>Awaiting Committee</option>
                                <option>Approved</option>
                                <option>Declined</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Loan Product
                            </span>
                            <select
                                value={productFilter}
                                onChange={(e) => setProductFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option>All Products</option>
                                <option>Development Loan</option>
                                <option>Emergency Loan</option>
                                <option>Business Expansion</option>
                                <option>School Fees Loan</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Assigned Credit Officer
                            </span>
                            <select
                                value={officerFilter}
                                onChange={(e) => setOfficerFilter(e.target.value)}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option>All Officers</option>
                                <option>Samuel Kiprop</option>
                                <option>Esther Muthoni</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Submission Date
                            </span>
                            <select className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white">
                                <option>Last 30 Days</option>
                                <option>This Quarter</option>
                                <option>All Time</option>
                            </select>
                        </label>
                    </div>
                </section>

                {/* Queue Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[880px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Application Ref</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5 text-right">Requested Amount</th>
                                    <th className="px-5 py-3.5">Product</th>
                                    <th className="px-5 py-3.5">Submitted</th>
                                    <th className="px-5 py-3.5">Credit Officer</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((app) => (
                                    <tr
                                        key={app.ref}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {app.ref}
                                        </td>
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {app.member}
                                            </p>
                                            <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {app.memberNo}
                                            </p>
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(app.amount)}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {app.product}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {app.submitted}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {app.officer}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[app.status]
                                                    }`}
                                            >
                                                {app.status}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                            <Link
                                                to={app.actionTo}
                                                className={`font-semibold hover:underline ${app.actionLabel === "View"
                                                        ? "text-[#475569] dark:text-[#95ACD4]"
                                                        : "text-[#1D5BB8] dark:text-[#60A5FA]"
                                                    }`}
                                            >
                                                {app.actionLabel}
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}