import React, { useCallback, useEffect, useState } from "react";
import {
    Car,
    Search,
    CheckCircle2,
    AlertTriangle,
    ShieldCheck,
    Printer,
    RefreshCw,
    RotateCcw,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const CHANNELS = [
    { value: "MPESA_PAYBILL", label: "M-Pesa Paybill" },
    { value: "CASH", label: "Cash" },
    { value: "BANK_TRANSFER", label: "Bank Transfer" },
    { value: "CHEQUE", label: "Cheque" },
    { value: "OTHER", label: "Other" },
];

const DUE_BADGE = {
    PAID: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    PARTIALLY_PAID: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    DUE: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    WAIVED: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
    EXEMPT: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    NOT_RECORDED: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
};

function fmtKES(v) {
    const n = Number(v || 0);
    return `KSh ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function todayISO() {
    return new Date().toISOString().slice(0, 10);
}

export default function FinanceVehicleContributionPage() {
    const toast = useToast();
    const [plateInput, setPlateInput] = useState("");
    const [txDate, setTxDate] = useState(todayISO());
    const [lookingUp, setLookingUp] = useState(false);
    const [lookupError, setLookupError] = useState("");
    const [vehicle, setVehicle] = useState(null);

    const [amount, setAmount] = useState("");
    const [channel, setChannel] = useState("MPESA_PAYBILL");
    const [externalRef, setExternalRef] = useState("");
    const [description, setDescription] = useState("");
    const [posting, setPosting] = useState(false);

    const [receipt, setReceipt] = useState(null);
    const [recent, setRecent] = useState([]);
    const [loadingRecent, setLoadingRecent] = useState(false);

    const loadRecent = useCallback(async () => {
        setLoadingRecent(true);
        try {
            const res = await apiRequest("/api/finance/vehicle-contributions/recent?limit=20");
            setRecent(res?.items || []);
        } catch (err) {
            toast.error("Could not load recent postings", err.message || "Please refresh.");
        } finally {
            setLoadingRecent(false);
        }
    }, [toast]);

    useEffect(() => {
        loadRecent();
    }, [loadRecent]);

    const handleLookup = async (e) => {
        if (e) e.preventDefault();
        const cleaned = plateInput.trim().toUpperCase();
        if (!cleaned) {
            setLookupError("Enter a vehicle registration number (e.g. KDA 482B).");
            return;
        }
        setLookingUp(true);
        setLookupError("");
        setVehicle(null);
        setReceipt(null);
        try {
            const res = await apiRequest(
                `/api/finance/vehicles/lookup?plate=${encodeURIComponent(cleaned)}&date=${encodeURIComponent(txDate)}`
            );
            setVehicle(res);
            if (!amount && res.balance_due > 0) {
                setAmount(String(res.balance_due));
            } else if (!amount && res.daily_rate > 0) {
                setAmount(String(res.daily_rate));
            }
        } catch (err) {
            setLookupError(err.message || "Vehicle not found.");
        } finally {
            setLookingUp(false);
        }
    };

    const handleReset = () => {
        setPlateInput("");
        setVehicle(null);
        setLookupError("");
        setAmount("");
        setExternalRef("");
        setDescription("");
        setReceipt(null);
    };

    const handlePost = async (e) => {
        e.preventDefault();
        if (!vehicle) {
            toast.warning("Lookup required", "Look up a valid plate number first.");
            return;
        }
        if (!vehicle.has_active_owner) {
            toast.error("Owner not linked", "Ask the Administrator to link an active owner to this vehicle first.");
            return;
        }
        const numAmt = Number(amount);
        if (!Number.isFinite(numAmt) || numAmt <= 0) {
            toast.warning("Invalid amount", "Enter a positive contribution amount.");
            return;
        }
        if (!externalRef.trim()) {
            toast.warning("Reference required", "Enter the M-Pesa, cash, or bank payment reference.");
            return;
        }

        setPosting(true);
        try {
            const res = await apiRequest("/api/finance/vehicle-contributions", {
                method: "POST",
                body: JSON.stringify({
                    registration_number: vehicle.registration_number,
                    amount: numAmt,
                    transaction_date: txDate,
                    channel,
                    external_reference: externalRef.trim(),
                    description: description.trim() || null,
                }),
            });
            setReceipt(res);
            toast.success(
                "Vehicle contribution posted",
                `${res.transaction_number} — ${fmtKES(res.amount)} recorded for ${res.registration_number}.`
            );
            setAmount("");
            setExternalRef("");
            setDescription("");
            // Refresh vehicle status & recent table
            const updated = await apiRequest(
                `/api/finance/vehicles/lookup?plate=${encodeURIComponent(vehicle.registration_number)}&date=${encodeURIComponent(txDate)}`
            );
            setVehicle(updated);
            loadRecent();
        } catch (err) {
            toast.error("Posting failed", err.message || "Please verify the reference and try again.");
        } finally {
            setPosting(false);
        }
    };

    const numericAmount = Number(amount || 0);
    const channelLabel = CHANNELS.find((c) => c.value === channel)?.label || channel;

    return (
        <FinanceLayout title="Vehicle Contribution">
            <div className="space-y-5">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Transactions &rsaquo; Vehicle Contribution
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                            Look up a matatu by its registration plate and post its daily contribution. The ledger links the payment to the owner automatically without revealing member identity.
                        </p>
                    </div>
                    <button
                        onClick={loadRecent}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shrink-0"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingRecent ? "animate-spin" : ""}`} />
                        Refresh History
                    </button>
                </div>

                {/* Privacy banner */}
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-[#E6F0FA] dark:bg-blue-950/30 px-4 py-2.5 flex items-center gap-2.5 text-xs text-[#0F294A] dark:text-blue-200">
                    <ShieldCheck className="w-4 h-4 text-[#1D5BB8] shrink-0" />
                    <span>
                        <strong>Privacy by design:</strong> Plate lookups show only vehicle details, route, and daily due status. Owner names, member numbers, and phone numbers are masked from Finance posting screens.
                    </span>
                </div>

                {/* Success Receipt */}
                {receipt && (
                    <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:border-slate-400">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
                                <CheckCircle2 className="w-4 h-4" />
                                Contribution Posted — {receipt.transaction_number}
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-200">
                                Plate <strong>{receipt.registration_number}</strong> ({receipt.vehicle_label})
                                {receipt.route_code ? ` · ${receipt.route_code}` : ""} &middot;{" "}
                                <strong className="tabular-nums">{fmtKES(receipt.amount)}</strong> via {receipt.channel_label} (Ref: {receipt.external_reference})
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Due date: {receipt.due_date} &middot; Total paid for day:{" "}
                                <span className="tabular-nums font-semibold">{fmtKES(receipt.amount_paid_today)}</span> &middot; Status:{" "}
                                <strong>{receipt.due_status}</strong>
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 print:hidden">
                            <button
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Print Receipt
                            </button>
                            <button
                                onClick={handleReset}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D5BB8] text-white text-xs font-semibold hover:bg-[#164A96]"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Next Vehicle
                            </button>
                        </div>
                    </div>
                )}

                {/* Main Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {/* Left: Form */}
                    <form
                        onSubmit={handlePost}
                        className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-4"
                    >
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white flex items-center gap-2">
                            <Car className="w-4 h-4 text-[#1D5BB8]" />
                            Daily Vehicle Contribution Details
                        </h2>

                        {/* Plate Lookup */}
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Vehicle Plate Number *
                            </label>
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={plateInput}
                                        onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                handleLookup();
                                            }
                                        }}
                                        placeholder="e.g. KDA 482B"
                                        className="w-full pl-9 pr-3 py-2 text-xs font-semibold uppercase rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/30"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleLookup}
                                    disabled={lookingUp}
                                    className="px-4 py-2 rounded-lg bg-[#1D5BB8] hover:bg-[#164A96] disabled:opacity-60 text-white text-xs font-semibold shrink-0"
                                >
                                    {lookingUp ? "Checking..." : "Look Up"}
                                </button>
                            </div>
                            {lookupError && (
                                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    {lookupError}
                                </p>
                            )}
                            {vehicle && !lookupError && (
                                <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    Valid plate: <strong>{vehicle.registration_number}</strong> (
                                    {[vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Matatu"} &middot;{" "}
                                    {vehicle.seating_capacity}-seater)
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Payment Channel *
                                </label>
                                <select
                                    value={channel}
                                    onChange={(e) => setChannel(e.target.value)}
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                >
                                    {CHANNELS.map((c) => (
                                        <option key={c.value} value={c.value}>
                                            {c.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Contribution Date *
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={txDate}
                                    onChange={(e) => setTxDate(e.target.value)}
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Amount (KSh) *
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    step="0.01"
                                    required
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    placeholder="e.g. 500"
                                    className="w-full px-3 py-2 text-xs tabular-nums rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    External / Payment Reference *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={externalRef}
                                    onChange={(e) => setExternalRef(e.target.value)}
                                    placeholder="e.g. UJ84K92P1X"
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                />
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Duplicate references rejected server-side
                                </p>
                            </div>
                        </div>

                        <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Narration / Notes (optional)
                            </label>
                            <textarea
                                rows={2}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Optional memo for the ledger entry (do not enter member personal info)..."
                                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            />
                        </div>
                    </form>

                    {/* Right: Vehicle Summary & Confirm */}
                    <div className="space-y-4">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-bold text-[#0F294A] dark:text-white uppercase tracking-wide">
                                    Vehicle Status
                                </h3>
                                {vehicle ? (
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                            vehicle.has_active_owner
                                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                                                : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                        }`}
                                    >
                                        {vehicle.has_active_owner ? "Ready" : "Owner Missing"}
                                    </span>
                                ) : (
                                    <span className="text-[11px] text-slate-400">Waiting lookup</span>
                                )}
                            </div>

                            {!vehicle ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Enter a plate number and click <strong>Look Up</strong> to verify registration and daily target.
                                </p>
                            ) : (
                                <div className="space-y-2 text-xs">
                                    <Row label="Plate" value={vehicle.registration_number} bold />
                                    <Row
                                        label="Vehicle"
                                        value={`${[vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Matatu"} (${vehicle.seating_capacity}-str)`}
                                    />
                                    <Row
                                        label="Route"
                                        value={vehicle.route_code ? `${vehicle.route_code} — ${vehicle.route_name}` : "Unassigned"}
                                    />
                                    <Row label="Expected Today" value={fmtKES(vehicle.amount_due)} tabular />
                                    <Row label="Paid Today" value={fmtKES(vehicle.amount_paid)} tabular />
                                    <div className="flex items-center justify-between pt-1">
                                        <span className="text-slate-500">Day Status</span>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                                DUE_BADGE[vehicle.due_status] || DUE_BADGE.NOT_RECORDED
                                            }`}
                                        >
                                            {vehicle.due_status}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-700">
                                        <span className="text-slate-500">Owner Identity</span>
                                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                            <ShieldCheck className="w-3.5 h-3.5 text-[#1D5BB8]" />
                                            Hidden (linked)
                                        </span>
                                    </div>
                                    {!vehicle.has_active_owner && (
                                        <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 rounded-lg p-2">
                                            No active owner is linked to this plate. Ask the Administrator to link the owner before posting.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-3">
                            <h3 className="text-xs font-bold text-[#0F294A] dark:text-white uppercase tracking-wide">
                                Confirmation Summary
                            </h3>
                            <div className="space-y-2 text-xs">
                                <Row label="Type" value="Daily Vehicle Contribution" />
                                <Row label="Plate" value={vehicle?.registration_number || "—"} bold />
                                <Row label="Date" value={txDate} tabular />
                                <Row
                                    label="Amount"
                                    value={fmtKES(numericAmount)}
                                    bold
                                    accent
                                    tabular
                                />
                                <Row label="Channel" value={channelLabel} />
                                <Row label="Reference" value={externalRef.trim() || "—"} />
                            </div>
                            <button
                                onClick={handlePost}
                                disabled={posting || !vehicle || !vehicle.has_active_owner}
                                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-[#1D5BB8] hover:bg-[#164A96] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
                            >
                                {posting ? "Posting to Ledger..." : "Confirm & Post Vehicle Contribution"}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Recent Vehicle Contributions Table (Zero Owner PII) */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Recent Vehicle Contributions
                        </h3>
                        <span className="text-[11px] text-slate-500">
                            Plate-level ledger view &middot; Owner details hidden
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 uppercase text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                                <tr>
                                    <th className="px-4 py-3">Ref #</th>
                                    <th className="px-4 py-3">Plate &amp; Vehicle</th>
                                    <th className="px-4 py-3">Route</th>
                                    <th className="px-4 py-3">Channel / Ext Ref</th>
                                    <th className="px-4 py-3">Date</th>
                                    <th className="px-4 py-3 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                                {recent.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                                            No vehicle contributions recorded yet. Look up a plate above to post the first one.
                                        </td>
                                    </tr>
                                ) : (
                                    recent.map((row) => (
                                        <tr key={row.transaction_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/30">
                                            <td className="px-4 py-3 font-semibold text-[#1D5BB8] tabular-nums">
                                                {row.transaction_number}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-[#0F294A] dark:text-white">
                                                    {row.registration_number}
                                                </div>
                                                <div className="text-[11px] text-slate-500">{row.vehicle_label}</div>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                                {row.route_code ? `${row.route_code}` : "—"}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="text-slate-800 dark:text-slate-100">{row.channel_label}</div>
                                                <div className="text-[11px] text-slate-500">{row.external_reference || "—"}</div>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 tabular-nums">
                                                {row.transaction_date ? row.transaction_date.slice(0, 10) : "—"}
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                                {fmtKES(row.amount)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </FinanceLayout>
    );
}

function Row({ label, value, bold, accent, tabular }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">{label}</span>
            <span
                className={`text-right ${bold ? "font-bold" : "font-medium"} ${
                    accent ? "text-[#1D5BB8] dark:text-blue-400" : "text-slate-800 dark:text-slate-100"
                } ${tabular ? "tabular-nums" : ""}`}
            >
                {value}
            </span>
        </div>
    );
}
