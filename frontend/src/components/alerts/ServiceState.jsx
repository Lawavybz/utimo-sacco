import { CloudOff, Inbox, RefreshCw } from "lucide-react";

export default function ServiceState({
    type = "empty", // "empty" | "unavailable"
    title,
    message,
    retryLabel = "Retry",
    onRetry,
    className = "",
}) {
    const isUnavailable = type === "unavailable";
    const Icon = isUnavailable ? CloudOff : Inbox;

    return (
        <div
            role={isUnavailable ? "alert" : "status"}
            className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900 ${className}`}
        >
            <div
                className={`mb-3 flex h-12 w-12 items-center justify-center rounded-full ${isUnavailable
                        ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/50 dark:text-red-400"
                        : "bg-[#F1F5F9] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
            >
                <Icon className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                {title || (isUnavailable ? "Service unavailable" : "You're all caught up")}
            </h3>
            {message && (
                <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    {message}
                </p>
            )}
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004395] cursor-pointer"
                >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {retryLabel}
                </button>
            )}
        </div>
    );
}