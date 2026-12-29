import { useCallback, useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import PageHeader from "./PageHeader";
import Footer from "./Footer";
import { apiRequest, getDisplayUser } from "../api/client";

const EMPTY_COUNTS = {
    pending_membership_apps: 0,
    active_members: 0,
    loan_applications_queue: 0,
    active_loans: 0,
    overdue_loans: 0,
    pending_reversals: 0,
    pending_withdrawals: 0,
    unread_notifications: 0,
};

export default function StaffLayout({
    title = "Dashboard",
    icon,
    breadcrumbs = [{ label: "Dashboard", path: "/admin/dashboard" }],
    subtitle,
    headerActions,
    user,
    onSearch,
    children,
}) {
    const activeUser =
        user ||
        getDisplayUser({ name: "Administrator", role: "Staff", initials: "AD" });

    // Open by default on desktop (>= 1024px), closed on mobile
    const [sidebarOpen, setSidebarOpen] = useState(() =>
        typeof window !== "undefined" ? window.innerWidth >= 1024 : true
    );

    const [sidebarCounts, setSidebarCounts] = useState(EMPTY_COUNTS);

    // Dark mode persisted in localStorage
    const [isDark, setIsDark] = useState(() => {
        if (typeof window === "undefined") return false;
        return localStorage.getItem("utimo-theme") === "dark";
    });

    const loadCounts = useCallback(async () => {
        try {
            const data = await apiRequest("/api/admin/dashboard");
            if (data?.sidebar_counts) {
                setSidebarCounts({ ...EMPTY_COUNTS, ...data.sidebar_counts });
            }
        } catch {
            // Keep existing counts if background refresh fails
        }
    }, []);

    useEffect(() => {
        loadCounts();
        const handler = (event) => {
            if (event?.detail) {
                setSidebarCounts((prev) => ({ ...prev, ...event.detail }));
            } else {
                loadCounts();
            }
        };
        window.addEventListener("utimo:admin-counts-updated", handler);
        return () => window.removeEventListener("utimo:admin-counts-updated", handler);
    }, [loadCounts]);

    useEffect(() => {
        document.title = `${title} — Utimo SACCO Admin Portal`;
    }, [title]);

    useEffect(() => {
        const root = document.documentElement;
        if (isDark) {
            root.classList.add("dark");
            localStorage.setItem("utimo-theme", "dark");
        } else {
            root.classList.remove("dark");
            localStorage.setItem("utimo-theme", "light");
        }
    }, [isDark]);

    return (
        <div className="flex h-screen overflow-hidden bg-[#F4F6F9] text-[#0F294A] transition-colors dark:bg-[#0B192C] dark:text-[#EBF1FF]">
            <Sidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                user={activeUser}
                sidebarCounts={sidebarCounts}
            />

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Navbar
                    title={title}
                    icon={icon}
                    onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((prev) => !prev)}
                    user={activeUser}
                    notificationCount={sidebarCounts.unread_notifications}
                    onSearch={onSearch}
                />

                <main className="flex flex-1 flex-col overflow-y-auto">
                    <div className="flex-1 p-4 sm:p-6">
                        <PageHeader
                            breadcrumbs={breadcrumbs}
                            subtitle={subtitle}
                            actions={headerActions}
                        />
                        {children}
                    </div>
                    <Footer />
                </main>
            </div>
        </div>
    );
}