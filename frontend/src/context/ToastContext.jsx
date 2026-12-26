import { createContext, useCallback, useContext, useState } from "react";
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
        role: "status",
        autoDismiss: true,
    },
    info: {
        icon: Info,
        border: "border-blue-300 dark:border-blue-700",
        bg: "bg-white dark:bg-slate-900",
        iconColor: "text-[#1D5BB8] dark:text-blue-400",
        role: "status",
        autoDismiss: true,
    },
    warning: {
        icon: AlertTriangle,
        border: "border-amber-400 dark:border-amber-600",
        bg: "bg-[#FFFBEB] dark:bg-amber-950/60",
        iconColor: "text-[#9B4500] dark:text-amber-400",
        role: "alert",
        autoDismiss: false,
    },
    error: {
        icon: XCircle,
        border: "border-red-400 dark:border-red-700",
        bg: "bg-[#FEE2E2] dark:bg-red-950/60",
        iconColor: "text-[#BF0715] dark:text-red-400",
        role: "alert",
        autoDismiss: false,
    },
    critical: {
        icon: ShieldAlert,
        border: "border-[#BF0715] dark:border-red-600",
        bg: "bg-[#FEE2E2] dark:bg-red-950/70",
        iconColor: "text-[#BF0715] dark:text-red-400",
        role: "alert",
        autoDismiss: false,
    },
};

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const dismiss = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const push = useCallback(
        ({ type = "info", title, message, duration = 5000 }) => {
            const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const style = TOAST_STYLES[type] || TOAST_STYLES.info;

            setToasts((prev) => [...prev, { id, type, title, message }]);

            if (style.autoDismiss && duration > 0) {
                setTimeout(() => {
                    dismiss(id);
                }, duration);
            }

            return id;
        },
        [dismiss]
    );

    const toast = {
        push,
        dismiss,
        success: (title, message, duration = 5000) =>
            push({ type: "success", title, message, duration }),
        info: (title, message, duration = 5000) =>
            push({ type: "info", title, message, duration }),
        warning: (title, message) =>
            push({ type: "warning", title, message, duration: 0 }),
        error: (title, message) =>
            push({ type: "error", title, message, duration: 0 }),
        critical: (title, message) =>
            push({ type: "critical", title, message, duration: 0 }),
    };

    return (
        <ToastContext.Provider value={toast}>
            {children}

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
                            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg ${style.border} ${style.bg}`}
                        >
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
                                aria-label="Close toast"
                                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1D5BB8] cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                                <X className="h-4 w-4" />
                            </button>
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