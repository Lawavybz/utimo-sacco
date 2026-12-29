import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    Bell,
    Menu,
    Moon,
    MoreVertical,
    Search,
    SlidersHorizontal,
    Sun,
} from "lucide-react";
import { getDisplayUser } from "../api/client";

export default function Navbar({
    title,
    icon: PageIcon,
    onToggleSidebar,
    isDark,
    onToggleTheme,
    user,
    notificationCount = 0,
    onSearch,
    profilePath = "/admin/profile",
    notificationsPath = "/admin/notifications",
}) {
    const activeUser = user || getDisplayUser();
    const [searchFocused, setSearchFocused] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const navigate = useNavigate();
    const menuRef = useRef(null);

    // Close mobile 3-dot menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setMobileMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleSearchChange = (e) => {
        const value = e.target.value;
        setSearchQuery(value);
        if (onSearch) onSearch(value);
    };

    return (
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 py-2 transition-colors sm:px-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
            {/* LEFT: Page Icon + Wrapping Page Name */}
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                {PageIcon && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#95ACD4]">
                        <PageIcon className="h-[18px] w-[18px]" />
                    </div>
                )}
                <h1 className="min-w-0 break-words text-base font-semibold leading-snug text-[#0F294A] sm:text-lg dark:text-white">
                    {title}
                </h1>
            </div>

            {/* RIGHT: Controls + Hamburger on far right */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                {/* Desktop Controls */}
                <div className="hidden items-center gap-2 md:flex">
                    {/* Expandable Search Bar (expands left on focus) */}
                    <div
                        className={`relative flex items-center rounded-lg border transition-all duration-300 ease-in-out ${searchFocused
                            ? "w-72 border-[#1D5BB8] bg-white ring-2 ring-[#1D5BB8]/15 dark:border-[#60A5FA] dark:bg-[#183152]"
                            : "w-10 border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1] dark:border-white/10 dark:bg-[#183152]"
                            }`}
                    >
                        <Search
                            className={`pointer-events-none absolute left-2.5 h-4 w-4 ${searchFocused ? "text-[#1D5BB8] dark:text-[#95ACD4]" : "text-[#475569] dark:text-[#95ACD4]"
                                }`}
                        />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={handleSearchChange}
                            onFocus={() => setSearchFocused(true)}
                            onBlur={() => {
                                if (!searchQuery) setSearchFocused(false);
                            }}
                            placeholder="Search member, loan ref, or staff..."
                            aria-label="Search"
                            className={`h-9 w-full bg-transparent pl-9 pr-9 text-sm text-[#0F294A] placeholder-[#64748B] outline-none transition-opacity dark:text-white dark:placeholder-[#95ACD4] ${searchFocused ? "opacity-100" : "cursor-pointer opacity-0"
                                }`}
                        />
                        {searchFocused && (
                            <button
                                type="button"
                                title="Search filters"
                                aria-label="Search filters"
                                onMouseDown={(e) => e.preventDefault()}
                                className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-md text-[#475569] transition-colors hover:bg-[#E6F0FA] hover:text-[#1D5BB8] dark:text-[#95ACD4] dark:hover:bg-white/10"
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Notifications Bell */}
                    <button
                        type="button"
                        onClick={() => navigate(notificationsPath)}
                        aria-label="Notifications"
                        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F294A] dark:border-white/10 dark:bg-[#183152] dark:text-[#EBF1FF] dark:hover:bg-[#1E3A5F]"
                    >
                        <Bell className="h-[18px] w-[18px]" />
                        {notificationCount > 0 && (
                            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#BF0715] ring-2 ring-white dark:ring-[#183152]" />
                        )}
                    </button>

                    {/* Light / Dark Mode Toggle */}
                    <button
                        type="button"
                        onClick={onToggleTheme}
                        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F294A] dark:border-white/10 dark:bg-[#183152] dark:text-[#EBF1FF] dark:hover:bg-[#1E3A5F]"
                    >
                        {isDark ? (
                            <Sun className="h-[18px] w-[18px]" />
                        ) : (
                            <Moon className="h-[18px] w-[18px]" />
                        )}
                    </button>

                    {/* Initials-Only Avatar Circle (no name/role next to it) */}
                    <Link
                        to={profilePath}
                        title={activeUser.name}
                        aria-label="View Profile"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F294A] text-xs font-bold text-white hover:bg-[#1D5BB8] dark:bg-[#1D5BB8] dark:hover:bg-[#004395] transition-colors cursor-pointer"
                    >
                        {activeUser.initials}
                    </Link>
                </div>

                {/* Mobile 3-Dot Overflow Menu */}
                <div className="relative md:hidden" ref={menuRef}>
                    <button
                        type="button"
                        onClick={() => setMobileMenuOpen((prev) => !prev)}
                        aria-label="More options"
                        aria-expanded={mobileMenuOpen}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/10 dark:bg-[#183152] dark:text-white"
                    >
                        <MoreVertical className="h-[18px] w-[18px]" />
                    </button>

                    {mobileMenuOpen && (
                        <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-lg dark:border-[#1E3A5F] dark:bg-[#183152]">
                            {/* Mobile Search */}
                            <div className="relative mb-2.5 flex items-center">
                                <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-[#64748B]" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={handleSearchChange}
                                    placeholder="Search..."
                                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] pl-8 pr-8 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                                />
                                <SlidersHorizontal className="absolute right-2.5 h-3.5 w-3.5 text-[#64748B]" />
                            </div>

                            <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 dark:border-white/10">
                                <button
                                    type="button"
                                    onClick={onToggleTheme}
                                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-[#EFF4FF] dark:text-white dark:hover:bg-white/10"
                                >
                                    {isDark ? (
                                        <>
                                            <Sun className="h-4 w-4" /> Light
                                        </>
                                    ) : (
                                        <>
                                            <Moon className="h-4 w-4" /> Dark
                                        </>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        navigate(notificationsPath);
                                    }}
                                    className="relative flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-[#EFF4FF] dark:text-white dark:hover:bg-white/10"
                                >
                                    <Bell className="h-4 w-4" />
                                    <span>Alerts</span>
                                    {notificationCount > 0 && (
                                        <span className="tabular-nums rounded-full bg-[#BF0715] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                            {notificationCount}
                                        </span>
                                    )}
                                </button>

                                <Link
                                    to={profilePath}
                                    title={activeUser.name}
                                    aria-label="View Profile"
                                    onClick={() => setMobileMenuOpen(false)}
                                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F294A] text-xs font-semibold text-white hover:bg-[#1D5BB8] dark:bg-[#1D5BB8] dark:hover:bg-[#004395] transition-colors"
                                >
                                    {activeUser.initials}
                                </Link>
                            </div>
                        </div>
                    )}
                </div>

                {/* Hamburger Toggle on the RIGHT */}
                <button
                    type="button"
                    onClick={onToggleSidebar}
                    aria-label="Toggle sidebar"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F294A] transition-colors hover:bg-[#E6F0FA] hover:text-[#1D5BB8] dark:border-white/10 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1D5BB8]/30"
                >
                    <Menu className="h-5 w-5" />
                </button>
            </div>
        </header>
    );
}