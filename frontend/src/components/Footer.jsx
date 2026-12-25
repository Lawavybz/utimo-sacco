export default function Footer({
    subtitle = "Internal Staff & Credit Operations Portal.",
    versionLabel = "Admin Console · v1.0",
}) {
    return (
        <footer className="mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 py-3.5 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs text-slate-500 dark:text-slate-400">
                <p>
                    © 2026 <strong className="text-[#0F294A] dark:text-white">Utimo SACCO</strong>.{" "}
                    {subtitle}
                </p>
                <p>{versionLabel}</p>
            </div>
        </footer>
    );
}