import { useState } from "react";
import { Plus, TrendingDown, TrendingUp, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_ENTRIES = [
    { id: "JE-2026-104", date: "24 Dec 2026", category: "Loan Interest Income", type: "Income", description: "December interest earned on active loans", amount: 1842000 },
    { id: "JE-2026-103", date: "22 Dec 2026", category: "Loan Processing Fees", type: "Income", description: "1% appraisal fees collected", amount: 185000 },
    { id: "JE-2026-102", date: "20 Dec 2026", category: "Staff Salaries", type: "Expense", description: "December payroll run", amount: 740000 },
    { id: "JE-2026-101", date: "15 Dec 2026", category: "Office Rent & Utilities", type: "Expense", description: "Mombasa HQ monthly lease & power", amount: 165000 },
    { id: "JE-2026-100", date: "12 Dec 2026", category: "SMS & System Hosting", type: "Expense", description: "OTP gateway & cloud server billing", amount: 42500 },
];

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function IncomeExpensesPage() {
    const [entries, setEntries] = useState(INITIAL_ENTRIES);
    const [modalOpen, setModalOpen] = useState(false);
    const [form, setForm] = useState({
        type: "Income",
        category: "",
        description: "",
        amount: "",
    });

    const totalIncome = entries
        .filter((e) => e.type === "Income")
        .reduce((sum, e) => sum + e.amount, 0);
    const totalExpenses = entries
        .filter((e) => e.type === "Expense")
        .reduce((sum, e) => sum + e.amount, 0);
    const netSurplus = totalIncome - totalExpenses;

    const handleAdd = (e) => {
        e.preventDefault();
        const newEntry = {
            id: `JE-2026-${105 + entries.length}`,
            date: "25 Dec 2026",
            type: form.type,
            category: form.category,
            description: form.description,
            amount: Number(form.amount),
        };
        setEntries((prev) => [newEntry, ...prev]);
        setForm({ type: "Income", category: "", description: "", amount: "" });
        setModalOpen(false);
    };

    return (
        <StaffLayout
            title="Income & Expenses"
            icon={TrendingUp}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Accounting", path: "/admin/accounting/cash-bank" },
                { label: "Income & Expenses" },
            ]}
            subtitle="Track operational revenue, administrative expenses, and monthly surplus"
            headerActions={
                <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] sm:text-sm"
                >
                    <Plus className="h-4 w-4" />
                    Add Entry
                </button>
            }
        >
            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Total Income
                            </p>
                            <TrendingUp className="h-4 w-4 text-[#006D30]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#006D30] dark:text-emerald-400">
                            {formatKsh(totalIncome)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Total Expenses
                            </p>
                            <TrendingDown className="h-4 w-4 text-[#BF0715]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#BF0715] dark:text-rose-400">
                            {formatKsh(totalExpenses)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                            Net Surplus
                        </p>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                            {formatKsh(netSurplus)}
                        </p>
                    </div>
                </section>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Entry ID</th>
                                    <th className="px-5 py-3.5">Date</th>
                                    <th className="px-5 py-3.5">Category</th>
                                    <th className="px-5 py-3.5">Description</th>
                                    <th className="px-5 py-3.5">Type</th>
                                    <th className="px-5 py-3.5 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {entries.map((entry) => (
                                    <tr
                                        key={entry.id}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {entry.id}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                            {entry.date}
                                        </td>
                                        <td className="px-5 py-4 font-semibold text-[#0F294A] dark:text-white">
                                            {entry.category}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {entry.description}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${entry.type === "Income"
                                                        ? "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300"
                                                        : "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300"
                                                    }`}
                                            >
                                                {entry.type}
                                            </span>
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold text-[#0F294A] dark:text-white">
                                            {formatKsh(entry.amount)}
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
                                Add Journal Entry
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
                                    Type
                                </span>
                                <select
                                    value={form.type}
                                    onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                >
                                    <option>Income</option>
                                    <option>Expense</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Category *
                                </span>
                                <input
                                    required
                                    value={form.category}
                                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                                    placeholder="e.g., Stationery & Printing"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Description *
                                </span>
                                <input
                                    required
                                    value={form.description}
                                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                                    placeholder="Short narration"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Amount (KSh) *
                                </span>
                                <input
                                    required
                                    type="number"
                                    min="1"
                                    value={form.amount}
                                    onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                                    placeholder="e.g., 12500"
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
                                Save Entry
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}