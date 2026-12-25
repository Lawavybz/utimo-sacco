import { useState } from "react";
import { Link } from "react-router-dom";
import {
    CheckCircle2,
    ChevronDown,
    Clock,
    HelpCircle,
    Mail,
    MapPin,
    Phone,
    Send,
} from "lucide-react";
import MemberLayout from "../../components/MemberLayout";

const INITIAL_REQUESTS = [
    {
        id: "SUP-2026-0142",
        topic: "Missing or Incorrect Transaction",
        title: "Missing Daily Contribution — 18 Dec 2026",
        updated: "Updated 24 Dec 2026 · Reconciling M-Pesa receipt",
        status: "In Progress",
    },
];

const FAQS = [
    {
        q: "When do my daily vehicle contributions appear in my balance?",
        a: "Contributions are posted by the SACCO office after M-Pesa or route check-off reconciliation, usually by end of business day. If an entry is missing after 24 hours, report it using the form above with your M-Pesa code.",
    },
    {
        q: "Why is there no Pay or Deposit button on the Member Portal?",
        a: "For security and audit accuracy, the Member Portal is read-only for financial records. All deposits and loan repayments are posted by authorized SACCO staff once confirmed through approved payment channels.",
    },
    {
        q: "How long does a loan application review take?",
        a: "Standard applications are reviewed within 3–5 working days once all required documents and guarantor consent forms are submitted.",
    },
];

export default function MemberHelpPage() {
    const [topic, setTopic] = useState("Missing or Incorrect Transaction");
    const [reference, setReference] = useState("");
    const [message, setMessage] = useState("");
    const [requests, setRequests] = useState(INITIAL_REQUESTS);
    const [submittedNotice, setSubmittedNotice] = useState("");
    const [openFaq, setOpenFaq] = useState(0);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!message.trim()) return;

        const newId = `SUP-2026-${String(143 + requests.length).padStart(4, "0")}`;
        const newRequest = {
            id: newId,
            topic,
            title: reference.trim()
                ? `${topic} (${reference.trim()})`
                : topic,
            updated: "Submitted 25 Dec 2026 · Awaiting SACCO desk review",
            status: "Open",
        };

        setRequests((prev) => [newRequest, ...prev]);
        setSubmittedNotice(`Support request ${newId} has been logged with the SACCO desk.`);
        setReference("");
        setMessage("");
    };

    return (
        <MemberLayout title="Help & Support">
            <div className="space-y-5 max-w-5xl">
                {/* Breadcrumb */}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    <Link to="/member" className="hover:text-[#1D5BB8] dark:hover:text-blue-400">
                        Home
                    </Link>{" "}
                    <span className="mx-1">›</span>
                    <span className="font-semibold text-[#0F294A] dark:text-white">
                        Help & Support
                    </span>
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left Column: Support Request Form */}
                    <div className="lg:col-span-7 space-y-5">
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <div>
                                <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    Submit a Support Request
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Report a missing transaction, ask about a loan repayment, or request
                                    member assistance.
                                </p>
                            </div>

                            {submittedNotice && (
                                <div className="flex items-center gap-2 rounded-lg border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-950/40 px-3.5 py-2.5 text-xs text-[#006D30] dark:text-green-300">
                                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    <span>{submittedNotice}</span>
                                </div>
                            )}

                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Topic
                                    </label>
                                    <select
                                        value={topic}
                                        onChange={(e) => setTopic(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    >
                                        <option value="Missing or Incorrect Transaction">
                                            Missing or Incorrect Transaction
                                        </option>
                                        <option value="Loan Repayment Query">Loan Repayment Query</option>
                                        <option value="Loan Application / Document Help">
                                            Loan Application / Document Help
                                        </option>
                                        <option value="Profile or Vehicle Update">
                                            Profile or Vehicle Update
                                        </option>
                                        <option value="General Inquiry">General Inquiry</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Related Reference (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={reference}
                                        onChange={(e) => setReference(e.target.value)}
                                        placeholder="e.g. SAV-2026-4418 or LN-2025-0284"
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Message <span className="text-[#BF0715]">*</span>
                                    </label>
                                    <textarea
                                        required
                                        rows={4}
                                        value={message}
                                        onChange={(e) => setMessage(e.target.value)}
                                        placeholder="Include date, amount, vehicle plate, M-Pesa code, or question details..."
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                                    >
                                        <Send className="w-4 h-4" />
                                        Send Support Request
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* Quick FAQs */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <div className="flex items-center gap-2">
                                <HelpCircle className="w-4 h-4 text-[#1D5BB8] dark:text-blue-400" />
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Frequently Asked Questions
                                </h3>
                            </div>

                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {FAQS.map((item, idx) => {
                                    const isOpen = openFaq === idx;
                                    return (
                                        <div key={item.q} className="py-3">
                                            <button
                                                type="button"
                                                onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                                                className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#0F294A] dark:text-white"
                                            >
                                                <span>{item.q}</span>
                                                <ChevronDown
                                                    className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""
                                                        }`}
                                                />
                                            </button>
                                            {isOpen && (
                                                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                                    {item.a}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    </div>

                    {/* Right Column: Member Desk Contact & My Support Requests */}
                    <div className="lg:col-span-5 space-y-5">
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3.5">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                SACCO Member Desk
                            </h3>

                            <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
                                <div className="flex items-start gap-2.5">
                                    <Phone className="w-4 h-4 shrink-0 text-[#1D5BB8] dark:text-blue-400 mt-0.5" />
                                    <div>
                                        <p className="font-semibold text-[#0F294A] dark:text-white tabular-nums">
                                            +254 700 412 800
                                        </p>
                                        <p className="text-slate-500 dark:text-slate-400">Mon–Fri, 8am–5pm</p>
                                    </div>
                                </div>

                                <div className="flex items-start gap-2.5">
                                    <Mail className="w-4 h-4 shrink-0 text-[#1D5BB8] dark:text-blue-400 mt-0.5" />
                                    <p className="font-medium text-[#0F294A] dark:text-white">
                                        support@utimosacco.co.ke
                                    </p>
                                </div>

                                <div className="flex items-start gap-2.5">
                                    <MapPin className="w-4 h-4 shrink-0 text-[#1D5BB8] dark:text-blue-400 mt-0.5" />
                                    <p>Utimo Plaza, Kikuyu Town & River Road Desk</p>
                                </div>
                            </div>
                        </section>

                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    My Support Requests
                                </h3>
                                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                    {requests.length} total
                                </span>
                            </div>

                            <div className="space-y-3">
                                {requests.map((req) => (
                                    <div
                                        key={req.id}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 p-3.5 space-y-1"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
                                                {req.id}
                                            </span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${req.status === "In Progress"
                                                        ? "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300"
                                                        : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300"
                                                    }`}
                                            >
                                                {req.status}
                                            </span>
                                        </div>
                                        <p className="text-xs font-semibold text-[#0F294A] dark:text-white">
                                            {req.title}
                                        </p>
                                        <p className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                            <Clock className="w-3 h-3 shrink-0" />
                                            {req.updated}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </MemberLayout>
    );
}