export default function Footer() {
    const year = new Date().getFullYear();

    return (
        <footer className="mt-auto border-t border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#475569] transition-colors sm:px-6 dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
            <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
                <p>
                    &copy; {year}{" "}
                    <span className="font-semibold text-[#0F294A] dark:text-white">
                        Utimo SACCO
                    </span>
                    . Internal Staff &amp; Credit Operations Portal.
                </p>
                <p className="tabular-nums text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                    Admin Console &middot; v1.0
                </p>
            </div>
        </footer>
    );
}