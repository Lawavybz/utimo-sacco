import { useEffect, useState } from "react";
import {
    CheckCircle2,
    XCircle,
    AlertTriangle,
    Info,
    Hourglass,
    ShieldAlert,
    HelpCircle,
    X,
} from "lucide-react";

const VARIANTS = {
    success: {
        label: "Success",
        role: "status",
        icon: CheckCircle2,
        container:
            "border-emerald-300 bg-[#DCFCE7] text-[#00210A] dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-100",
        pill: "bg-[#006D30] text-white",
        iconColor: "text-[#006D30] dark:text-emerald-400",
        actionBtn: "bg-[#006D30] hover:bg-[#005626] text-white",
        linkBtn: "text-[#006D30] dark:text-emerald-300 underline",
    },
    error: {
        label: "Error",
        role: "alert",
        icon: XCircle,
        container:
            "border-red-300 bg-[#FEE2E2] text-[#93000B] dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-100",
        pill: "bg-[#BF0715] text-white",
        iconColor: "text-[#BF0715] dark:text-red-400",
        actionBtn: "bg-[#BF0715] hover:bg-[#990611] text-white",
        linkBtn: "text-[#BF0715] dark:text-red-300 underline",
    },
    warning: {
        label: "Warning",
        role: "alert",
        icon: AlertTriangle,
        container:
            "border-amber-300 bg-[#FEF3C7] text-[#331200] dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100",
        pill: "bg-[#9B4500] text-white",
        iconColor: "text-[#9B4500] dark:text-amber-400",
        actionBtn: "bg-[#9B4500] hover:bg-[#7D3700] text-white",
        linkBtn: "text-[#9B4500] dark:text-amber-300 underline",
    },
    info: {
        label: "Information",
        role: "status",
        icon: Info,
        container:
            "border-blue-300 bg-[#E6F0FA] text-[#002E6A] dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-100",
        pill: "bg-[#1D5BB8] text-white",
        iconColor: "text-[#1D5BB8] dark:text-blue-400",
        actionBtn: "bg-[#1D5BB8] hover:bg-[#004395] text-white",
        linkBtn: "text-[#1D5BB8] dark:text-blue-300 underline",
    },
    pending: {
        label: "Pending",
        role: "status",
        icon: Hourglass,
        container:
            "border-slate-300 bg-[#F1F5F9] text-[#0F294A] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100",
        pill: "bg-[#0F294A] text-white dark:bg-slate-600",
        iconColor: "text-[#0F294A] dark:text-slate-300",
        actionBtn: "bg-[#1D5BB8] hover:bg-[#004395] text-white",
        linkBtn: "text-[#1D5BB8] dark:text-blue-300 underline",
    },
    critical: {
        label: "Critical / Security",
        role: "alert",
        icon: ShieldAlert,
        container:
            "border-[#BF0715] bg-[#FEE2E2] text-[#7F000A] dark:border-red-600 dark:bg-red-950/70 dark:text-red-100",
        pill: "bg-[#BF0715] text-white",
        iconColor: "text-[#BF0715] dark:text-red-400",
        actionBtn: "bg-[#0F294A] hover:bg-[#183152] text-white",
        linkBtn: "text-[#7F000A] dark:text-red-200 underline",
    },
    uncertain: {
        label: "Uncertain Status",
        role: "alert",
        icon: HelpCircle,
        container:
            "border-amber-400 bg-[#FFFBEB] text-[#331200] dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-100",
        pill: "bg-[#9B4500] text-white",
        iconColor: "text-[#9B4500] dark:text-amber-400",
        actionBtn:
            "border border-slate-300 bg-white text-[#0F294A] hover:bg-slate-50 dark:bg-slate-900 dark:text-white dark:border-slate-700",
        linkBtn: "text-[#9B4500] dark:text-amber-300 underline",
    },
};

export default function AlertBanner({
    type = "info",
    title,
    message,
    actionLabel,
    onAction,
    actionStyle = "button", // "button" | "link"
    dismissible = true,
    onDismiss,
    autoDismissMs = 0,
    progress = null, // optional 0..100 for pending progress bar
    className = "",
}) {
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        setDismissed(false);
    }, [type, title, message]);

    useEffect(() => {
        if (!autoDismissMs || autoDismissMs <= 0 || dismissed) return;
        const timer = setTimeout(() => {
            setDismissed(true);
            if (onDismiss) onDismiss();
        }, autoDismissMs);
        return () => clearTimeout(timer);
    }, [autoDismissMs, dismissed, onDismiss]);

    if (dismissed) return null;

    const v = VARIANTS[type] || VARIANTS.info;
    const Icon = v.icon;

    const handleClose = () => {
        setDismissed(true);
        if (onDismiss) onDismiss();
    };

    return (
        <div
            role={v.role}
            aria-live={v.role === "alert" ? "assertive" : "polite"}
            className={`rounded-xl border px-4 py-3.5 shadow-xs ${v.container} ${className}`}
        >
            <div className="flex items-start gap-3">
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${v.iconColor}`} />

                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${v.pill}`}
                        >
                            {v.label}
                        </span>
                        {title && <p className="text-sm font-semibold">{title}</p>}
                    </div>

                    {message && (
                        <p className="mt-1 text-xs leading-relaxed opacity-90">{message}</p>
                    )}

                    {typeof progress === "number" && (
                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-300/70 dark:bg-slate-700">
                            <div
                                className="h-full rounded-full bg-[#1D5BB8] transition-all duration-300 motion-reduce:transition-none"
                                style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                            />
                        </div>
                    )}

                    {actionLabel && onAction && (
                        <div className="mt-2.5">
                            {actionStyle === "link" ? (
                                <button
                                    type="button"
                                    onClick={onAction}
                                    className={`text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1D5BB8] rounded ${v.linkBtn}`}
                                >
                                    {actionLabel}
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={onAction}
                                    className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1D5BB8] ${v.actionBtn}`}
                                >
                                    {actionLabel}
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {dismissible && (
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Dismiss notification"
                        title="Close"
                        className="rounded-md p-1 opacity-70 hover:opacity-100 hover:bg-black/5 focus:outline-none focus:ring-2 focus:ring-[#1D5BB8] cursor-pointer dark:hover:bg-white/10"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
        </div>
    );
}
