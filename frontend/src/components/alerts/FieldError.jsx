import { AlertCircle } from "lucide-react";

export default function FieldError({ message, helperText, className = "" }) {
    if (!message) {
        return helperText ? (
            <p className={`mt-1 text-xs text-slate-500 dark:text-slate-400 ${className}`}>
                {helperText}
            </p>
        ) : null;
    }

    return (
        <p
            role="alert"
            className={`mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#BF0715] dark:text-red-400 ${className}`}
        >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{message}</span>
        </p>
    );
}