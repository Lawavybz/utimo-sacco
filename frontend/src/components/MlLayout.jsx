import { useEffect, useState } from "react";
import MlSidebar from "./MlSidebar";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function MlLayout({
    title = "ML Service Dashboard",
    icon,
    activeTab,
    onSelectTab,
    serviceOnline = false,
    serviceLoading = false,
    serviceUrl = "http://127.0.0.1:8001",
    counts = {},
    navbarActions = null,
    children,
}) {
    // Open by default on desktop (>= 1024px), closed on mobile
    const [sidebarOpen, setSidebarOpen] = useState(() =>
        typeof window !== "undefined" ? window.innerWidth >= 1024 : true
    );

    // Dark mode persisted in localStorage (shared with Admin/Staff portals)
    const [isDark, setIsDark] = useState(() => {
        if (typeof window === "undefined") return false;
        return localStorage.getItem("utimo-theme") === "dark";
    });

    useEffect(() => {
        document.title = `${title} — Utimo SACCO ML Console`;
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
            <MlSidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                activeTab={activeTab}
                onSelectTab={onSelectTab}
                serviceOnline={serviceOnline}
                serviceLoading={serviceLoading}
                serviceUrl={serviceUrl}
                counts={counts}
            />

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Navbar
                    title={title}
                    icon={icon}
                    onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((prev) => !prev)}
                    showSearch={false}
                    showNotifications={false}
                    showProfile={false}
                    rightSlot={navbarActions}
                />

                <main className="flex flex-1 flex-col overflow-y-auto">
                    <div className="w-full flex-1 p-4 sm:p-6">
                        {children}
                    </div>
                    <Footer
                        subtitle="Independent ML Scoring & MLOps Governance Console (/ml_service)."
                        versionLabel={`Endpoint: ${serviceUrl || "http://127.0.0.1:8001"}`}
                    />
                </main>
            </div>
        </div>
    );
}
