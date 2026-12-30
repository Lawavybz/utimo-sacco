import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
    CheckCircle2,
    XCircle,
    AlertTriangle,
    Info,
    ShieldAlert,
    X,
} from "lucide-react";

const ToastContext = createContext(null);

const TOAST_STYLES = {
    success: {
        icon: CheckCircle2,
        border: "border-emerald-300 dark:border-emerald-700",
        bg: "bg-white dark:bg-slate-900",
        iconColor: "text-[#006D30] dark:text-emerald-400",
        barColor: "bg-[#006D30] dark:bg-emerald-500",
        role: "status",
        defaultDuration: 5000,
    },
    info: {
        icon: Info,
        border: "border-blue-300 dark:border-blue-700",
        bg: "bg-white dark:bg-slate-900",
        iconColor: "text-[#1D5BB8] dark:text-blue-400",
        barColor: "bg-[#1D5BB8] dark:bg-blue-500",
        role: "status",
        defaultDuration: 5000,
    },
    warning: {
        icon: AlertTriangle,
        border: "border-amber-400 dark:border-amber-600",
        bg: "bg-[#FFFBEB] dark:bg-amber-950/60",
        iconColor: "text-[#9B4500] dark:text-amber-400",
        barColor: "bg-[#9B4500] dark:bg-amber-500",
        role: "alert",
        defaultDuration: 7000,
    },
    error: {
        icon: XCircle,
        border: "border-red-400 dark:border-red-700",
        bg: "bg-[#FEE2E2] dark:bg-red-950/60",
        iconColor: "text-[#BF0715] dark:text-red-400",
        barColor: "bg-[#BF0715] dark:bg-red-500",
        role: "alert",
        defaultDuration: 8000,
    },
    critical: {
        icon: ShieldAlert,
        border: "border-[#BF0715] dark:border-red-600",
        bg: "bg-[#FEE2E2] dark:bg-red-950/70",
        iconColor: "text-[#BF0715] dark:text-red-400",
        barColor: "bg-[#BF0715] dark:bg-red-500",
        role: "alert",
        defaultDuration: 10000,
    },
};

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const timersRef = useRef(new Map());

    const dismiss = useCallback((id) => {
        const timer = timersRef.current.get(id);
        if (timer) {
            clearTimeout(timer);
            timersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    useEffect(() => {
        const map = timersRef.current;
        return () => {
            map.forEach((timer) => clearTimeout(timer));
            map.clear();
        };
    }, []);

    const push = useCallback(
        ({ type = "info", title, message, duration }) => {
            const style = TOAST_STYLES[type] || TOAST_STYLES.info;
            const effectiveDuration =
                typeof duration === "number" ? duration : style.defaultDuration;
            const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

            let added = false;
            setToasts((prev) => {
                // Prevent duplicate stacked notifications with the same text
                const exists = prev.some(
                    (t) => t.type === type && t.title === title && t.message === message
                );
                if (exists) return prev;
                added = true;
                const next = [...prev, { id, type, title, message, duration: effectiveDuration }];
                // Cap visible toasts at 5 (clean up dropped toast timer)
                if (next.length > 5) {
                    const dropped = next.shift();
                    const droppedTimer = timersRef.current.get(dropped.id);
                    if (droppedTimer) {
                        clearTimeout(droppedTimer);
                        timersRef.current.delete(dropped.id);
                    }
                }
                return next;
            });

            if (effectiveDuration > 0) {
                const timer = setTimeout(() => {
                    dismiss(id);
                }, effectiveDuration);
                // Only keep timer if it wasn't immediately deduplicated
                timersRef.current.set(id, timer);
                if (!added) {
                    // React state updater runs synchronously for fresh checks or next tick;
                    // harmless if id isn't present in list when dismissed.
                }
            }

            return id;
        },
        [dismiss]
    );

    const toast = useMemo(
        () => ({
            push,
            dismiss,
            success: (title, message, duration) =>
                push({ type: "success", title, message, duration }),
            info: (title, message, duration) =>
                push({ type: "info", title, message, duration }),
            warning: (title, message, duration) =>
                push({ type: "warning", title, message, duration }),
            error: (title, message, duration) =>
                push({ type: "error", title, message, duration }),
            critical: (title, message, duration) =>
                push({ type: "critical", title, message, duration }),
        }),
        [push, dismiss]
    );

    return (
        <ToastContext.Provider value={toast}>
            {children}

            <style>{`
                @keyframes utimo-toast-shrink {
                    from { width: 100%; }
                    to { width: 0%; }
                }
            `}</style>

            {/* Toast Container: top-center on mobile, top-right on desktop */}
            <div
                aria-label="Notifications"
                className="pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col gap-2.5 sm:inset-x-auto sm:right-5 sm:top-5 sm:w-full sm:max-w-sm"
            >
                {toasts.map((t) => {
                    const style = TOAST_STYLES[t.type] || TOAST_STYLES.info;
                    const Icon = style.icon;
                    return (
                        <div
                            key={t.id}
                            role={style.role}
                            aria-live={style.role === "alert" ? "assertive" : "polite"}
                            className={`pointer-events-auto relative overflow-hidden rounded-xl border p-3.5 shadow-lg ${style.border} ${style.bg}`}
                        >
                            <div className="flex items-start gap-3">
                                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconColor}`} />
                                <div className="min-w-0 flex-1">
                                    {t.title && (
                                        <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                            {t.title}
                                        </p>
                                    )}
                                    {t.message && (
                                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                            {t.message}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => dismiss(t.id)}
                                    aria-label="Close notification"
                                    title="Close"
                                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1D5BB8] cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            {t.duration > 0 && (
                                <div className="absolute inset-x-0 bottom-0 h-0.5 bg-black/5 dark:bg-white/10">
                                    <div
                                        className={`h-full ${style.barColor}`}
                                        style={{
                                            animation: `utimo-toast-shrink ${t.duration}ms linear forwards`,
                                        }}
                                    />
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast() {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        throw new Error("useToast must be used inside <ToastProvider>");
    }
    return ctx;
}
