import { useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import PageHeader from "./PageHeader";
import Footer from "./Footer";
import { getDisplayUser } from "../api/client";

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

    // Dark mode persisted in localStorage
    const [isDark, setIsDark] = useState(() => {
        if (typeof window === "undefined") return false;
        return localStorage.getItem("utimo-theme") === "dark";
    });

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
            />

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Navbar
                    title={title}
                    icon={icon}
                    onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((prev) => !prev)}
                    user={activeUser}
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