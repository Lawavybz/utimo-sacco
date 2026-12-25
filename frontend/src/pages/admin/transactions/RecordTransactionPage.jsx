import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightLeft, CheckCircle2 } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_FORM = {
    type: "Savings Deposit",
    memberNo: "",
    memberName: "",
    channel: "M-Pesa Paybill",
    reference: "",
    amount: "",
    notes: "",
};

export default function RecordTransactionPage() {
    const [form, setForm] = useState(INITIAL_FORM);
    const [receipt, setReceipt] = useState(null);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setReceipt({
            txId: `TXN-${Math.floor(90400 + Math.random() * 500)}`,
            type: form.type,
            member: form.memberName,
            amount: Number(form.amount).toLocaleString("en-KE"),
        });
        setForm(INITIAL_FORM);
    };

    const inputClass =
        "h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none transition-colors focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]";
    const labelClass =
        "mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]";

    return (
        <StaffLayout
            title="Record Transaction"
            icon={ArrowRightLeft}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Transactions", path: "/admin/transactions/history" },
                { label: "Record Transaction" },
            ]}
            subtitle="Post a new member deposit, withdrawal, loan repayment, or share purchase"
            headerActions={
                <Link
                    to="/admin/transactions/history"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    View Transaction History
                </Link>
            }
        >
            <div className="mx-auto max-w-3xl space-y-5">
                {receipt && (
                    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-[#DCFCE7] p-4 text-sm text-[#00210A] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30]" />
                        <div>
                            <p className="font-semibold">
                                Transaction posted ({receipt.txId})
                            </p>
                            <p className="tabular-nums text-xs opacity-90">
                                {receipt.type} of KSh {receipt.amount} recorded for{" "}
                                {receipt.member}.
                            </p>
                        </div>
                    </div>
                )}

                <form
                    onSubmit={handleSubmit}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <label className="block">
                            <span className={labelClass}>Transaction Type *</span>
                            <select
                                name="type"
                                value={form.type}
                                onChange={handleChange}
                                className={inputClass}
                            >
                                <option>Savings Deposit</option>
                                <option>Loan Repayment</option>
                                <option>Share Purchase</option>
                                <option>Savings Withdrawal</option>
                                <option>Registration Fee</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className={labelClass}>Payment Channel *</span>
                            <select
                                name="channel"
                                value={form.channel}
                                onChange={handleChange}
                                className={inputClass}
                            >
                                <option>M-Pesa Paybill</option>
                                <option>Bank Transfer</option>
                                <option>Check-off Payroll</option>
                                <option>Cash Counter</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className={labelClass}>Member No. *</span>
                            <input
                                required
                                name="memberNo"
                                value={form.memberNo}
                                onChange={handleChange}
                                placeholder="e.g., UTM-01042"
                                className={`${inputClass} tabular-nums`}
                            />
                        </label>

                        <label className="block">
                            <span className={labelClass}>Member Name *</span>
                            <input
                                required
                                name="memberName"
                                value={form.memberName}
                                onChange={handleChange}
                                placeholder="e.g., Grace Wanjiku Mwangi"
                                className={inputClass}
                            />
                        </label>

                        <label className="block">
                            <span className={labelClass}>Amount (KSh) *</span>
                            <input
                                required
                                type="number"
                                min="1"
                                name="amount"
                                value={form.amount}
                                onChange={handleChange}
                                placeholder="e.g., 15000"
                                className={`${inputClass} tabular-nums`}
                            />
                        </label>

                        <label className="block">
                            <span className={labelClass}>External Ref (M-Pesa / Bank)</span>
                            <input
                                name="reference"
                                value={form.reference}
                                onChange={handleChange}
                                placeholder="e.g., SLK89P2Q1M"
                                className={`${inputClass} tabular-nums`}
                            />
                        </label>

                        <label className="block sm:col-span-2">
                            <span className={labelClass}>Narration / Notes</span>
                            <textarea
                                rows={3}
                                name="notes"
                                value={form.notes}
                                onChange={handleChange}
                                placeholder="Optional memo for the ledger entry..."
                                className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </label>
                    </div>

                    <div className="mt-6 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setForm(INITIAL_FORM)}
                            className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:text-white"
                        >
                            Clear
                        </button>
                        <button
                            type="submit"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#004395]"
                        >
                            <ArrowRightLeft className="h-4 w-4" />
                            Post Transaction
                        </button>
                    </div>
                </form>
            </div>
        </StaffLayout>
    );
}