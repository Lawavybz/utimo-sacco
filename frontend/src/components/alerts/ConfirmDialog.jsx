import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";

const TONES = {
    primary: {
        icon: Info,
        iconBg: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-950/60 dark:text-blue-300",
        confirmBtn: "bg-[#1D5BB8] hover:bg-[#004395] text-white",
    },
    success: {
        icon: CheckCircle2,
        iconBg: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/60 dark:text-emerald-300",
        confirmBtn: "bg-[#006D30] hover:bg-[#005626] text-white",
    },
    warning: {
        icon: AlertTriangle,
        iconBg: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        confirmBtn: "bg-[#9B4500] hover:bg-[#7D3700] text-white",
    },
    danger: {
        icon: ShieldAlert,
        iconBg: "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        confirmBtn: "bg-[#BF0715] hover:bg-[#990611] text-white",
    },
};

export default function ConfirmDialog({
    open,
    title,
    message,
    details = [], // optional [{ label, value }]
    confirmLabel = "Confirm action",
    cancelLabel = "Cancel",
    tone = "primary",
    loading = false,
    onConfirm,
    onCancel,
}) {
    if (!open) return null;

    const t = TONES[tone] || TONES.primary;
    const Icon = t.icon;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
        >
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
                onClick={loading ? undefined : onCancel}
            />

            {/* Panel */}
            <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-start gap-3">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${t.iconBg}`}>
                        <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3
                            id="confirm-dialog-title"
                            className="text-base font-bold text-[#0F294A] dark:text-white"
                        >
                            {title}
                        </h3>
                        {message && (
                            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                {message}
                            </p>
                        )}
                    </div>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        aria-label="Close dialog"
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {details.length > 0 && (
                    <dl className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                        {details.map((row) => (
                            <div key={row.label} className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">{row.label}</dt>
                                <dd className="font-semibold text-[#0F294A] tabular-nums text-right dark:text-white">
                                    {row.value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                )}

                <div className="mt-5 flex justify-end gap-2.5">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D5BB8] cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onConfirm}
                        className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1D5BB8] disabled:opacity-60 cursor-pointer ${t.confirmBtn}`}
                    >
                        {loading ? "Processing..." : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}