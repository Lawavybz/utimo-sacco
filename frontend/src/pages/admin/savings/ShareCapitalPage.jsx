import { useState } from "react";
import { Award, Plus, Search, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const PAR_VALUE = 1000;

const INITIAL_SHARES = [
    { memberNo: "UTM-01089", name: "David Ochieng Otieno", units: 150, updated: "10 Dec 2026" },
    { memberNo: "UTM-01042", name: "Grace Wanjiku Mwangi", units: 120, updated: "15 Dec 2026" },
    { memberNo: "UTM-00976", name: "Peter Kamau Njoroge", units: 95, updated: "04 Dec 2026" },
    { memberNo: "UTM-01154", name: "Amina Hassan Mohamed", units: 65, updated: "24 Dec 2026" },
    { memberNo: "UTM-00834", name: "Johnstone Mutua Musyoka", units: 50, updated: "12 Aug 2025" },
    { memberNo: "UTM-01208", name: "Faith Chebet Korir", units: 15, updated: "05 Jun 2026" },
];

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function ShareCapitalPage() {
    const [rows, setRows] = useState(INITIAL_SHARES);
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    const [form, setForm] = useState({ memberNo: "", name: "", units: "" });

    const filtered = rows.filter(
        (r) =>
            r.name.toLowerCase().includes(search.trim().toLowerCase()) ||
            r.memberNo.toLowerCase().includes(search.trim().toLowerCase())
    );

    const handleAdd = (e) => {
        e.preventDefault();
        const addedUnits = Number(form.units);
        setRows((prev) => {
            const exists = prev.find(
                (r) => r.memberNo.toLowerCase() === form.memberNo.trim().toLowerCase()
            );
            if (exists) {
                return prev.map((r) =>
                    r.memberNo.toLowerCase() === form.memberNo.trim().toLowerCase()
                        ? { ...r, units: r.units + addedUnits, updated: "25 Dec 2026" }
                        : r
                );
            }
            return [
                {
                    memberNo: form.memberNo.toUpperCase(),
                    name: form.name,
                    units: addedUnits,
                    updated: "25 Dec 2026",
                },
                ...prev,
            ];
        });
        setForm({ memberNo: "", name: "", units: "" });
        setModalOpen(false);
    };

    return (
        <StaffLayout
            title="Share Capital"
            icon={Award}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Savings & Shares", path: "/admin/savings/accounts" },
                { label: "Share Capital" },
            ]}
            subtitle="Manage member share units, par value, and non-withdrawable equity capital"
            headerActions={
                <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                >
                    <Plus className="h-4 w-4" />
                    Issue Shares
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {[
                        { label: "Total Share Capital", value: "KSh 28,500,000", meta: "28,500 issued share units" },
                        { label: "Share Par Value", value: "KSh 1,000", meta: "Minimum 10 shares per member" },
                        { label: "Eligible Shareholders", value: "1,248", meta: "Fully paid minimum share capital" },
                    ].map((kpi) => (
                        <div
                            key={kpi.label}
                            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                        >
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                {kpi.label}
                            </p>
                            <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                                {kpi.value}
                            </p>
                            <p className="mt-1 text-xs text-[#475569] dark:text-[#95ACD4]">
                                {kpi.meta}
                            </p>
                        </div>
                    ))}
                </section>

                <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search member no. or name..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                    />
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Member No.</th>
                                    <th className="px-5 py-3.5">Member Name</th>
                                    <th className="px-5 py-3.5 text-right">Share Units</th>
                                    <th className="px-5 py-3.5 text-right">Total Value</th>
                                    <th className="px-5 py-3.5 text-right">Last Updated</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((r) => (
                                    <tr
                                        key={r.memberNo}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {r.memberNo}
                                        </td>
                                        <td className="px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                            {r.name}
                                        </td>
                                        <td className="tabular-nums px-5 py-4 text-right font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {r.units}
                                        </td>
                                        <td className="tabular-nums px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(r.units * PAR_VALUE)}
                                        </td>
                                        <td className="tabular-nums px-5 py-4 text-right text-[#475569] dark:text-[#95ACD4]">
                                            {r.updated}
                                        </td>
                                    </tr>
                                ))}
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
                                Issue Additional Shares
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
                                    Member No. *
                                </span>
                                <input
                                    required
                                    value={form.memberNo}
                                    onChange={(e) => setForm((p) => ({ ...p, memberNo: e.target.value }))}
                                    placeholder="e.g., UTM-01042"
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Member Name (if new)
                                </span>
                                <input
                                    value={form.name}
                                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                                    placeholder="e.g., Grace Wanjiku Mwangi"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Share Units (KSh 1,000 each) *
                                </span>
                                <input
                                    required
                                    type="number"
                                    min="1"
                                    value={form.units}
                                    onChange={(e) => setForm((p) => ({ ...p, units: e.target.value }))}
                                    placeholder="e.g., 10"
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
                                Confirm Issue
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}