import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Loader2,
    RefreshCw,
    Send,
    ChevronLeft,
    ChevronRight,
    CheckCircle2,
    Plus,
    Upload,
    Download,
    X,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import FieldError from "../../components/alerts/FieldError";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

function formatApiError(err, fallback = "Failed to load reconciliation data.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    const detail = err?.data?.detail ?? err?.detail ?? err?.message;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) {
        const msgs = detail
            .map((d) => (typeof d === "string" ? d : d?.msg))
            .filter(Boolean);
        if (msgs.length) return msgs.join(" · ");
    }
    return fallback;
}

function formatKsh(value) {
    const num = Number(value || 0);
    return `KSh ${Math.abs(num).toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

function formatShortDate(raw) {
    if (!raw) return "—";
    const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
    });
}

function formatPeriodLabel(p) {
    if (!p) return "—";
    const end = new Date(`${p.period_end}T00:00:00`);
    if (Number.isNaN(end.getTime())) return `${p.period_start} – ${p.period_end}`;
    const monthTitle = end.toLocaleDateString("en-KE", { month: "long", year: "numeric" });
    return `${monthTitle} (${formatShortDate(p.period_start)} – ${formatShortDate(p.period_end)})`;
}

function getResolutionAction(item) {
    const statusNorm = String(item.status || "").toLowerCase();
    const ledgerNorm = String(item.ledger || "").toLowerCase();

    if (statusNorm === "matched") {
        return { label: "Verified", to: null };
    }
    if (statusNorm === "duplicate") {
        return { label: "View Reversal", to: "/finance/transactions/reversals" };
    }
    if (ledgerNorm.includes("pending member")) {
        return { label: "Link to Member", to: "/finance/transactions/contribution" };
    }
    return { label: "Post Missing Deposit", to: "/finance/transactions/contribution" };
}

function getMatchStatusBadge(status) {
    const s = String(status || "").toLowerCase();
    if (s === "matched") {
        return "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300";
    }
    if (s === "duplicate") {
        return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300";
    }
    return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300";
}

function getPeriodStatusBadge(status, unmatchedCount) {
    const s = String(status || "").toUpperCase();
    if (s === "APPROVED" || s === "RECONCILED" || s === "COMPLETED" || s === "CLOSED") {
        return {
            label: "Reconciled",
            cls: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
        };
    }
    if (s === "SUBMITTED") {
        return {
            label: "Submitted for Review",
            cls: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300",
        };
    }
    return {
        label: unmatchedCount > 0 ? `In Progress · ${unmatchedCount} Unmatched` : "In Progress",
        cls: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
    };
}

export default function FinanceReconciliationPage() {
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [accounts, setAccounts] = useState([]);
    const [periods, setPeriods] = useState([]);
    const [selectedAccount, setSelectedAccount] = useState("");
    const [selected, setSelected] = useState(null);
    const [items, setItems] = useState([]);

    const [statusFilter, setStatusFilter] = useState("All");
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);

    const [notes, setNotes] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [submitSuccess, setSubmitSuccess] = useState("");

    // New Period modal state
    const [showNewPeriod, setShowNewPeriod] = useState(false);
    const [newPeriodForm, setNewPeriodForm] = useState(() => {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        return {
            bank_cash_account_id: "",
            period_start: `${yyyy}-${mm}-01`,
            period_end: `${yyyy}-${mm}-${dd}`,
            statement_opening_balance: "0",
            statement_closing_balance: "0",
            notes: "",
        };
    });
    const [newPeriodErrors, setNewPeriodErrors] = useState({});
    const [newPeriodError, setNewPeriodError] = useState("");
    const [creatingPeriod, setCreatingPeriod] = useState(false);

    // CSV Import modal state
    const [showImport, setShowImport] = useState(false);
    const [csvFile, setCsvFile] = useState(null);
    const [importing, setImporting] = useState(false);
    const [importError, setImportError] = useState("");
    const [importResult, setImportResult] = useState(null);

    const loadReconciliation = useCallback(async (periodId) => {
        setLoading(true);
        setError("");
        setSubmitError("");
        setSubmitSuccess("");
        try {
            const qs = periodId ? `?period_id=${encodeURIComponent(periodId)}` : "";
            const res = await apiRequest(`/api/finance/reconciliation${qs}`);
            const loadedAccounts = Array.isArray(res?.accounts) ? res.accounts : [];
            const loadedPeriods = Array.isArray(res?.periods) ? res.periods : [];
            const sel = res?.selected || null;

            setAccounts(loadedAccounts);
            setPeriods(loadedPeriods);
            setSelected(sel);
            setItems(Array.isArray(res?.items) ? res.items : []);
            setNotes(sel?.notes || "");
            if (sel?.account_name) {
                setSelectedAccount(sel.account_name);
            }
            if (loadedAccounts.length > 0) {
                setNewPeriodForm((prev) =>
                    prev.bank_cash_account_id
                        ? prev
                        : {
                            ...prev,
                            bank_cash_account_id: String(loadedAccounts[0].bank_cash_account_id),
                        }
                );
            }
            setPage(1);
        } catch (err) {
            setError(formatApiError(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadReconciliation();
    }, [loadReconciliation]);

    const accountOptions = useMemo(() => {
        return Array.from(new Set(periods.map((p) => p.account_name).filter(Boolean)));
    }, [periods]);

    const accountPeriods = useMemo(() => {
        if (!selectedAccount) return periods;
        return periods.filter((p) => p.account_name === selectedAccount);
    }, [periods, selectedAccount]);

    const handleAccountChange = (acctName) => {
        setSelectedAccount(acctName);
        const firstForAccount = periods.find((p) => p.account_name === acctName);
        if (firstForAccount) {
            loadReconciliation(firstForAccount.reconciliation_period_id);
        }
    };

    const handlePeriodChange = (periodId) => {
        if (periodId) {
            loadReconciliation(Number(periodId));
        }
    };

    const handleCreatePeriod = async (e) => {
        e.preventDefault();
        setNewPeriodError("");
        const errs = {};

        if (!newPeriodForm.bank_cash_account_id) {
            errs.bank_cash_account_id = "Select a cash or bank account.";
        }
        if (!newPeriodForm.period_start) {
            errs.period_start = "Start date is required.";
        }
        if (!newPeriodForm.period_end) {
            errs.period_end = "End date is required.";
        } else if (
            newPeriodForm.period_start &&
            newPeriodForm.period_end < newPeriodForm.period_start
        ) {
            errs.period_end = "End date cannot be before start date.";
        }

        if (Object.keys(errs).length > 0) {
            setNewPeriodErrors(errs);
            return;
        }

        setNewPeriodErrors({});
        setCreatingPeriod(true);
        try {
            const res = await apiRequest("/api/finance/reconciliation/periods", {
                method: "POST",
                body: JSON.stringify({
                    bank_cash_account_id: Number(newPeriodForm.bank_cash_account_id),
                    period_start: newPeriodForm.period_start,
                    period_end: newPeriodForm.period_end,
                    statement_opening_balance: Number(newPeriodForm.statement_opening_balance || 0),
                    statement_closing_balance: Number(newPeriodForm.statement_closing_balance || 0),
                    notes: newPeriodForm.notes.trim() || null,
                }),
            });
            toast.success("Reconciliation Period Created", `${res.account_name} is ready for CSV import.`);
            setShowNewPeriod(false);
            await loadReconciliation(res.reconciliation_period_id);
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
        } catch (err) {
            setNewPeriodError(formatApiError(err, "Could not create reconciliation period."));
        } finally {
            setCreatingPeriod(false);
        }
    };

    const handleDownloadSampleCsv = () => {
        const sample = [
            "date,reference,description,debit,credit",
            "2026-12-29,RPY-2026-0001,Loan Repayment D. Otieno,0,15000",
            "2026-12-29,SAV-2026-0004,Savings Contribution G. Wanjiku,0,15000",
            "2026-12-29,BANK-UNMATCHED-01,Unmatched Fleet Deposit,0,12000",
        ].join("\n");
        const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "utimo-sample-bank-statement.csv";
        link.click();
        URL.revokeObjectURL(url);
    };

    const handleImportCsv = async (e) => {
        e.preventDefault();
        if (!selected) return;
        setImportError("");
        if (!csvFile) {
            setImportError("Choose a UTF-8 CSV statement file to upload.");
            return;
        }

        const formData = new FormData();
        formData.append("file", csvFile);

        setImporting(true);
        try {
            const res = await apiRequest(
                `/api/finance/reconciliation/${selected.reconciliation_period_id}/import-csv`,
                {
                    method: "POST",
                    body: formData,
                }
            );
            setImportResult(res);
            setShowImport(false);
            setCsvFile(null);
            toast.success(
                "Statement Imported & Auto-Matched",
                `${res.matched_count} matched, ${res.unmatched_count} unmatched, ${res.duplicate_count} duplicate.`
            );
            await loadReconciliation(selected.reconciliation_period_id);
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
        } catch (err) {
            setImportError(formatApiError(err, "Failed to import CSV statement."));
        } finally {
            setImporting(false);
        }
    };

    const counts = useMemo(() => {
        let unmatched = 0;
        let duplicate = 0;
        let matched = 0;
        items.forEach((it) => {
            const s = String(it.status || "").toLowerCase();
            if (s === "unmatched") unmatched += 1;
            else if (s === "duplicate") duplicate += 1;
            else if (s === "matched") matched += 1;
        });
        return { all: items.length, unmatched, duplicate, matched };
    }, [items]);

    const filteredItems = useMemo(() => {
        if (statusFilter === "All") return items;
        return items.filter(
            (it) => String(it.status || "").toLowerCase() === statusFilter.toLowerCase()
        );
    }, [items, statusFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const pagedItems = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredItems.slice(start, start + pageSize);
    }, [filteredItems, currentPage, pageSize]);

    useEffect(() => {
        setPage(1);
    }, [statusFilter, pageSize]);

    const handleSubmitForReview = async () => {
        if (!selected) return;
        setSubmitError("");
        setSubmitSuccess("");
        setSubmitting(true);
        try {
            const res = await apiRequest(
                `/api/finance/reconciliation/${selected.reconciliation_period_id}/submit`,
                {
                    method: "POST",
                    body: JSON.stringify({ notes: notes.trim() || null }),
                }
            );
            setSelected((prev) =>
                prev ? { ...prev, status: res.status, notes: notes.trim() } : prev
            );
            setPeriods((prev) =>
                prev.map((p) =>
                    p.reconciliation_period_id === selected.reconciliation_period_id
                        ? { ...p, status: res.status }
                        : p
                )
            );
            const msg = `${selected.account_name} reconciliation period has been submitted for review.`;
            setSubmitSuccess(msg);
            toast.success("Reconciliation Submitted", msg);
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
        } catch (err) {
            const msg = formatApiError(err, "Failed to submit reconciliation.");
            setSubmitError(msg);
            toast.error("Submission Failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    const diffAmount = Number(selected?.difference_amount || 0);
    const isBalanced = Math.abs(diffAmount) < 0.01;
    const isLocked = ["SUBMITTED", "APPROVED", "RECONCILED", "COMPLETED", "CLOSED"].includes(
        String(selected?.status || "").toUpperCase()
    );
    const periodBadge = getPeriodStatusBadge(selected?.status, counts.unmatched);

    return (
        <FinanceLayout title="Bank & Cash Reconciliation">
            {error && (
                <AlertBanner
                    type="error"
                    title="Unable to Load Reconciliation"
                    message={error}
                    actionLabel="Retry"
                    onAction={() => loadReconciliation(selected?.reconciliation_period_id)}
                    className="mb-6"
                />
            )}

            {importResult && (
                <AlertBanner
                    type="success"
                    title="Statement Import Complete"
                    message={`Imported ${importResult.imported_count} line(s): ${importResult.matched_count} matched, ${importResult.unmatched_count} unmatched, ${importResult.duplicate_count} duplicate${importResult.skipped_count ? `, ${importResult.skipped_count} skipped` : ""
                        }.`}
                    dismissible
                    onDismiss={() => setImportResult(null)}
                    className="mb-6"
                />
            )}

            {/* Account & Period Selector Bar */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="min-w-[200px]">
                            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                                Account
                            </label>
                            <select
                                value={selectedAccount}
                                onChange={(e) => handleAccountChange(e.target.value)}
                                disabled={loading || accountOptions.length === 0}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                {accountOptions.length === 0 ? (
                                    <option value="">No periods yet</option>
                                ) : (
                                    accountOptions.map((acct) => (
                                        <option key={acct} value={acct}>
                                            {acct}
                                        </option>
                                    ))
                                )}
                            </select>
                        </div>

                        <div className="min-w-[250px]">
                            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                                Reconciliation Period
                            </label>
                            <select
                                value={selected?.reconciliation_period_id || ""}
                                onChange={(e) => handlePeriodChange(e.target.value)}
                                disabled={loading || accountPeriods.length === 0}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                {accountPeriods.length === 0 ? (
                                    <option value="">No periods available</option>
                                ) : (
                                    accountPeriods.map((p) => (
                                        <option
                                            key={p.reconciliation_period_id}
                                            value={p.reconciliation_period_id}
                                        >
                                            {formatPeriodLabel(p)}
                                        </option>
                                    ))
                                )}
                            </select>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowNewPeriod(true)}
                            disabled={accounts.length === 0}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:opacity-50 cursor-pointer"
                        >
                            <Plus className="h-4 w-4" />
                            New Period
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setImportError("");
                                setCsvFile(null);
                                setShowImport(true);
                            }}
                            disabled={!selected || isLocked}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D5BB8] bg-white px-3.5 py-2 text-sm font-semibold text-[#1D5BB8] hover:bg-[#E6F0FA] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer dark:border-blue-500 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-blue-950/40"
                        >
                            <Upload className="h-4 w-4" />
                            Import CSV
                        </button>

                        <button
                            type="button"
                            onClick={() => loadReconciliation(selected?.reconciliation_period_id)}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        </button>
                    </div>

                    {selected && (
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                            <span
                                className={`inline-flex rounded-full px-3 py-1 font-semibold whitespace-nowrap ${periodBadge.cls}`}
                            >
                                {periodBadge.label}
                            </span>
                            <span className="text-slate-600 dark:text-slate-400">
                                Preparer:{" "}
                                <strong className="text-[#0F294A] dark:text-white">
                                    {selected.preparer_name}
                                </strong>{" "}
                                · Reviewer:{" "}
                                <strong className="text-[#0F294A] dark:text-white">
                                    {selected.reviewer_name}
                                </strong>
                            </span>
                        </div>
                    )}
                </div>
            </section>

            {loading && !selected ? (
                <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                    Loading reconciliation period...
                </div>
            ) : !selected ? (
                <AlertBanner
                    type="info"
                    title="No Reconciliation Periods Found"
                    message="Click 'New Period' above to open a reconciliation window for any active bank or M-Pesa account, then import your statement CSV to auto-match transactions."
                    actionLabel="Create First Period"
                    onAction={() => setShowNewPeriod(true)}
                />
            ) : (
                <>
                    {/* Balance Comparison Cards */}
                    <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                System Ledger Balance
                            </p>
                            <p className="mt-1.5 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                {formatKsh(selected.system_closing_balance)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Posted SACCO cash book · Period ending{" "}
                                {formatShortDate(selected.period_end)}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Bank Statement Balance
                            </p>
                            <p className="mt-1.5 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                {formatKsh(selected.statement_closing_balance)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {selected.account_name} · Statement closing balance
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Unreconciled Difference
                                </p>
                                <span
                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${isBalanced
                                            ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                            : "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300"
                                        }`}
                                >
                                    {isBalanced ? "Balanced" : "Action Needed"}
                                </span>
                            </div>
                            <p
                                className={`mt-1.5 text-2xl font-bold tabular-nums ${isBalanced
                                        ? "text-[#006D30] dark:text-emerald-400"
                                        : "text-[#BF0715] dark:text-red-400"
                                    }`}
                            >
                                {diffAmount < 0 ? "-" : ""}
                                {formatKsh(diffAmount)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {isBalanced
                                    ? "Statement closing balance matches the system ledger."
                                    : `Explained by ${counts.unmatched} unmatched statement/ledger item${counts.unmatched === 1 ? "" : "s"
                                    } below`}
                            </p>
                        </div>
                    </div>

                    {/* Matching Table */}
                    <section className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Statement vs. Ledger Entries
                            </h3>
                            <div className="flex flex-wrap gap-2">
                                {[
                                    { key: "All", label: `All (${counts.all})` },
                                    { key: "Unmatched", label: `Unmatched (${counts.unmatched})` },
                                    { key: "Duplicate", label: `Duplicate (${counts.duplicate})` },
                                    { key: "Matched", label: `Matched (${counts.matched})` },
                                ].map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setStatusFilter(tab.key)}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${statusFilter === tab.key
                                                ? "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/50 dark:text-blue-300"
                                                : "border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                                            }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                        <th className="px-5 py-3">Date</th>
                                        <th className="px-5 py-3">Bank Statement Entry</th>
                                        <th className="px-5 py-3">System Ledger Entry</th>
                                        <th className="px-5 py-3 text-right">Amount</th>
                                        <th className="px-5 py-3">Match Status</th>
                                        <th className="px-5 py-3 text-right">Resolution Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {pagedItems.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                {items.length === 0
                                                    ? "No statement lines imported yet. Click 'Import CSV' to upload a bank or M-Pesa statement."
                                                    : "No reconciliation items match the selected filter."}
                                            </td>
                                        </tr>
                                    ) : (
                                        pagedItems.map((row) => {
                                            const action = getResolutionAction(row);
                                            return (
                                                <tr
                                                    key={row.id}
                                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                >
                                                    <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                                        {formatShortDate(row.date)}
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <p className="font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                                            {row.stmt_ref}
                                                        </p>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                                            {row.stmt_desc}
                                                        </p>
                                                    </td>
                                                    <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                                                        {row.ledger}
                                                    </td>
                                                    <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] whitespace-nowrap dark:text-white">
                                                        {formatKsh(row.amount)}
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <span
                                                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${getMatchStatusBadge(
                                                                row.status
                                                            )}`}
                                                        >
                                                            {row.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                        {action.to ? (
                                                            <Link
                                                                to={action.to}
                                                                className="text-xs font-semibold text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                                                            >
                                                                {action.label}
                                                            </Link>
                                                        ) : (
                                                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                                                {action.label}
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {filteredItems.length > 0 && (
                            <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-3.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:text-slate-400">
                                <div className="flex items-center gap-2">
                                    <span>Rows per page:</span>
                                    <select
                                        value={pageSize}
                                        onChange={(e) => setPageSize(Number(e.target.value))}
                                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    >
                                        {[5, 10, 20, 50].map((size) => (
                                            <option key={size} value={size}>
                                                {size}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="ml-2 tabular-nums">
                                        Showing {(currentPage - 1) * pageSize + 1}–
                                        {Math.min(currentPage * pageSize, filteredItems.length)} of{" "}
                                        {filteredItems.length}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                                        disabled={currentPage <= 1}
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        <ChevronLeft className="h-3.5 w-3.5" />
                                        Prev
                                    </button>
                                    <span className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                        Page {currentPage} of {totalPages}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                        disabled={currentPage >= totalPages}
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Next
                                        <ChevronRight className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </section>

                    {/* Resolution Note & Sign-Off */}
                    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Resolution Note &amp; Period Sign-Off
                            </h3>
                            {isLocked && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F0FA] px-3 py-1 text-xs font-semibold text-[#1D5BB8] dark:bg-blue-950/50 dark:text-blue-300">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {selected.status}
                                </span>
                            )}
                        </div>

                        <label className="mt-3 mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                            Preparer Note for Reviewer ({selected.reviewer_name})
                        </label>
                        <textarea
                            rows={3}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            disabled={isLocked || submitting}
                            placeholder="Explain unmatched bank credits, duplicate items, or timing differences..."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
                        />

                        {submitError && (
                            <AlertBanner
                                type="error"
                                title="Submission Failed"
                                message={submitError}
                                dismissible
                                onDismiss={() => setSubmitError("")}
                                className="mt-3"
                            />
                        )}

                        {submitSuccess && (
                            <AlertBanner
                                type="success"
                                title="Reconciliation Submitted"
                                message={submitSuccess}
                                dismissible
                                onDismiss={() => setSubmitSuccess("")}
                                className="mt-3"
                            />
                        )}

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {(() => {
                                    const closed = periods.find((p) =>
                                        ["APPROVED", "RECONCILED", "COMPLETED", "CLOSED"].includes(
                                            String(p.status || "").toUpperCase()
                                        )
                                    );
                                    return closed
                                        ? `Last closed period: ${formatPeriodLabel(closed)} · ${closed.account_name}`
                                        : "No previously closed reconciliation period on record.";
                                })()}
                            </p>
                            <button
                                type="button"
                                onClick={handleSubmitForReview}
                                disabled={isLocked || submitting}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                            >
                                {submitting ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Send className="h-4 w-4" />
                                )}
                                {isLocked ? "Submitted for Review" : "Submit for Review"}
                            </button>
                        </div>
                    </section>
                </>
            )}

            {/* New Period Modal */}
            {showNewPeriod && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
                    onClick={() => !creatingPeriod && setShowNewPeriod(false)}
                >
                    <form
                        onSubmit={handleCreatePeriod}
                        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                            <div>
                                <h3 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    New Reconciliation Period
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    System balance is calculated automatically from posted journal lines.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowNewPeriod(false)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-4 p-6">
                            {newPeriodError && (
                                <AlertBanner
                                    type="error"
                                    title="Could Not Create Period"
                                    message={newPeriodError}
                                    dismissible
                                    onDismiss={() => setNewPeriodError("")}
                                />
                            )}

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Cash / Bank Account
                                </label>
                                <select
                                    value={newPeriodForm.bank_cash_account_id}
                                    onChange={(e) =>
                                        setNewPeriodForm((p) => ({
                                            ...p,
                                            bank_cash_account_id: e.target.value,
                                        }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                >
                                    {accounts.map((a) => (
                                        <option
                                            key={a.bank_cash_account_id}
                                            value={a.bank_cash_account_id}
                                        >
                                            {a.account_name}
                                            {a.masked_account_reference
                                                ? ` (${a.masked_account_reference})`
                                                : ""}
                                        </option>
                                    ))}
                                </select>
                                <FieldError message={newPeriodErrors.bank_cash_account_id} />
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Period Start
                                    </label>
                                    <input
                                        type="date"
                                        value={newPeriodForm.period_start}
                                        onChange={(e) =>
                                            setNewPeriodForm((p) => ({
                                                ...p,
                                                period_start: e.target.value,
                                            }))
                                        }
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] tabular-nums focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                    <FieldError message={newPeriodErrors.period_start} />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Period End
                                    </label>
                                    <input
                                        type="date"
                                        value={newPeriodForm.period_end}
                                        onChange={(e) =>
                                            setNewPeriodForm((p) => ({
                                                ...p,
                                                period_end: e.target.value,
                                            }))
                                        }
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] tabular-nums focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                    <FieldError message={newPeriodErrors.period_end} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Statement Opening Balance (KSh)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={newPeriodForm.statement_opening_balance}
                                        onChange={(e) =>
                                            setNewPeriodForm((p) => ({
                                                ...p,
                                                statement_opening_balance: e.target.value,
                                            }))
                                        }
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Statement Closing Balance (KSh)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={newPeriodForm.statement_closing_balance}
                                        onChange={(e) =>
                                            setNewPeriodForm((p) => ({
                                                ...p,
                                                statement_closing_balance: e.target.value,
                                            }))
                                        }
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Opening Notes (Optional)
                                </label>
                                <textarea
                                    rows={2}
                                    value={newPeriodForm.notes}
                                    onChange={(e) =>
                                        setNewPeriodForm((p) => ({ ...p, notes: e.target.value }))
                                    }
                                    placeholder="e.g. Monthly reconciliation using KCB statement export..."
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => setShowNewPeriod(false)}
                                disabled={creatingPeriod}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={creatingPeriod}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:opacity-60 cursor-pointer"
                            >
                                {creatingPeriod && <Loader2 className="h-4 w-4 animate-spin" />}
                                Create Period
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Import Statement CSV Modal */}
            {showImport && selected && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
                    onClick={() => !importing && setShowImport(false)}
                >
                    <form
                        onSubmit={handleImportCsv}
                        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                            <div>
                                <h3 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    Import Statement CSV
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {selected.account_name} · {formatPeriodLabel(selected)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowImport(false)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-4 p-6">
                            <AlertBanner
                                type="info"
                                title="Supported CSV Columns"
                                message="Headers: date, reference, description, debit, credit (or amount). Rows are automatically matched against posted transactions by reference and amount."
                            />

                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={handleDownloadSampleCsv}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D5BB8] hover:underline cursor-pointer dark:text-blue-400"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    Download Sample CSV
                                </button>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Statement File (.csv)
                                </label>
                                <input
                                    type="file"
                                    accept=".csv,text/csv"
                                    onChange={(e) => {
                                        setCsvFile(e.target.files?.[0] || null);
                                        if (importError) setImportError("");
                                    }}
                                    className="block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-[#0F294A] file:mr-3 file:rounded-md file:border-0 file:bg-[#E6F0FA] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#1D5BB8] hover:file:bg-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>

                            {importError && (
                                <AlertBanner
                                    type="error"
                                    title="Import Failed"
                                    message={importError}
                                    dismissible
                                    onDismiss={() => setImportError("")}
                                />
                            )}
                        </div>

                        <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => setShowImport(false)}
                                disabled={importing}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={importing || !csvFile}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                            >
                                {importing ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Upload className="h-4 w-4" />
                                )}
                                Upload &amp; Auto-Match
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </FinanceLayout>
    );
}