import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    Clock,
    Eye,
    EyeOff,
    KeyRound,
    Loader2,
    Mail,
    Phone,
    Save,
    ShieldCheck,
    User,
} from "lucide-react";
import StaffLayout from "../../components/StaffLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import FieldError from "../../components/alerts/FieldError";
import { useToast } from "../../context/ToastContext";
import { apiRequest, getDisplayUser } from "../../api/client";

function formatApiError(err, fallback = "Unable to complete the request.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    const detail = err?.data?.detail ?? err?.detail ?? err?.message;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
        return detail.map((item) => item?.msg || JSON.stringify(item)).join("; ");
    }
    return fallback;
}

function getInitials(name) {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "AD";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDate(iso, withTime = false) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    if (withTime) {
        return d.toLocaleString("en-KE", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    }
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function shortDevice(userAgent) {
    if (!userAgent) return "Web Portal";
    if (userAgent.length <= 42) return userAgent;
    return `${userAgent.slice(0, 39)}...`;
}

function formatStatusLabel(status) {
    const s = String(status || "ACTIVE").toUpperCase();
    if (s === "ACTIVE") return "Active Staff";
    if (s === "INVITED") return "Invited";
    if (s === "LOCKED") return "Locked";
    if (s === "DISABLED") return "Disabled";
    return s;
}

export default function AdminProfilePage() {
    const toast = useToast();
    const fallbackUser = getDisplayUser({
        name: "Administrator",
        role: "Administrator",
        initials: "AD",
    });

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [name, setName] = useState(fallbackUser.name || "");
    const [phone, setPhone] = useState("");
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPasswords, setShowPasswords] = useState(false);
    const [passwordStatus, setPasswordStatus] = useState(null);
    const [savingPassword, setSavingPassword] = useState(false);

    const loadProfile = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            const data = await apiRequest("/api/admin/profile");
            setProfile(data);
            setName(data.display_name || "");
            setPhone(data.phone_e164 || "");
        } catch (err) {
            setLoadError(formatApiError(err, "Failed to load profile details."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProfile();
    }, [loadProfile]);

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setProfileError("");
        const errs = {};

        const trimmedName = name.trim();
        if (trimmedName.length < 2) {
            errs.display_name = "Full name must be at least 2 characters.";
        }
        const trimmedPhone = phone.trim();
        if (trimmedPhone && trimmedPhone.length < 7) {
            errs.phone_e164 = "Enter a valid phone number (e.g. +254722000000).";
        }

        if (Object.keys(errs).length > 0) {
            setFieldErrors(errs);
            return;
        }
        setFieldErrors({});
        setSavingProfile(true);

        try {
            const res = await apiRequest("/api/admin/profile", {
                method: "PUT",
                body: JSON.stringify({
                    display_name: trimmedName,
                    phone_e164: trimmedPhone || null,
                }),
            });

            setProfile((prev) =>
                prev
                    ? {
                        ...prev,
                        display_name: res.display_name,
                        phone_e164: res.phone_e164,
                    }
                    : prev
            );

            // Keep cached display user in sync
            try {
                const raw = localStorage.getItem("utimo_user") || localStorage.getItem("user");
                if (raw) {
                    const parsed = JSON.parse(raw);
                    const updated = {
                        ...parsed,
                        display_name: res.display_name,
                        name: res.display_name,
                        phone_e164: res.phone_e164,
                    };
                    if (localStorage.getItem("utimo_user")) {
                        localStorage.setItem("utimo_user", JSON.stringify(updated));
                    }
                    if (localStorage.getItem("user")) {
                        localStorage.setItem("user", JSON.stringify(updated));
                    }
                }
            } catch {
                // Non-blocking storage sync
            }

            toast.success("Profile Updated", "Your personal details have been saved.");
            await loadProfile();
        } catch (err) {
            setProfileError(formatApiError(err, "Failed to update profile details."));
        } finally {
            setSavingProfile(false);
        }
    };

    const handlePasswordChange = async (e) => {
        e.preventDefault();
        setPasswordStatus(null);

        if (!currentPassword || !newPassword || !confirmPassword) {
            setPasswordStatus({
                type: "error",
                message: "Please fill in all password fields.",
            });
            return;
        }
        if (newPassword.length < 8) {
            setPasswordStatus({
                type: "error",
                message: "New password must be at least 8 characters.",
            });
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordStatus({
                type: "error",
                message: "New passwords do not match.",
            });
            return;
        }
        if (newPassword === currentPassword) {
            setPasswordStatus({
                type: "error",
                message: "New password must be different from your current password.",
            });
            return;
        }

        setSavingPassword(true);
        try {
            const res = await apiRequest("/api/admin/profile/password", {
                method: "POST",
                body: JSON.stringify({
                    current_password: currentPassword,
                    new_password: newPassword,
                    confirm_password: confirmPassword,
                }),
            });
            setPasswordStatus({
                type: "success",
                message: res?.message || "Password updated successfully.",
            });
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            toast.success("Password Updated", "Your account password has been changed.");
            await loadProfile();
        } catch (err) {
            setPasswordStatus({
                type: "error",
                message: formatApiError(err, "Failed to update password."),
            });
        } finally {
            setSavingPassword(false);
        }
    };

    const displayName = profile?.display_name || name || fallbackUser.name;
    const staffNumber = profile?.staff_number || "—";
    const email = profile?.email || "—";
    const primaryRole = profile?.roles?.[0] || profile?.staff_title || "Administrator";
    const departmentLabel = profile?.branch_name || "Head Office";
    const accountStatus = profile?.account_status || "ACTIVE";
    const mfaEnabled = Boolean(profile?.mfa_required);
    const recentActivity = profile?.recent_activity || [];

    return (
        <StaffLayout
            title="My Profile"
            icon={User}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "My Profile" },
            ]}
            subtitle="Manage your administrator account details and review recent activity"
        >
            <div className="max-w-4xl space-y-5">
                {loadError && (
                    <AlertBanner
                        type="error"
                        title="Could not load profile"
                        message={loadError}
                        onClose={() => setLoadError("")}
                    />
                )}

                {loading ? (
                    <div className="flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white py-20 text-sm text-[#475569] shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-[#1D5BB8]" />
                        Loading profile details...
                    </div>
                ) : (
                    <>
                        {/* Staff Identity Card */}
                        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-center gap-3.5">
                                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0F294A] text-lg font-bold text-white dark:bg-[#1D5BB8]">
                                        {getInitials(displayName)}
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold text-[#0F294A] dark:text-white">
                                            {displayName}
                                        </h2>
                                        <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                                            {primaryRole} · Staff ID: {staffNumber} · Joined{" "}
                                            {formatDate(profile?.created_at)}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#006D30] dark:bg-green-950/60 dark:text-green-300">
                                        {formatStatusLabel(accountStatus)}
                                    </span>
                                    {mfaEnabled && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F0FA] px-3 py-1 text-xs font-semibold text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-300">
                                            <ShieldCheck className="h-3.5 w-3.5" />
                                            2FA Required
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3 dark:border-slate-800">
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Work Email</p>
                                    <p className="mt-0.5 font-semibold text-[#0F294A] dark:text-white">
                                        {email}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Branch</p>
                                    <p className="mt-0.5 font-semibold text-[#0F294A] dark:text-white">
                                        {departmentLabel}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Last Sign-In</p>
                                    <p className="tabular-nums mt-0.5 font-semibold text-[#0F294A] dark:text-white">
                                        {formatDate(profile?.last_login_at, true)}
                                    </p>
                                </div>
                            </div>
                        </section>

                        {/* Contact Details Form */}
                        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div>
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Personal Details
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    Update your display name and contact phone number. Role and work
                                    email changes are managed under{" "}
                                    <Link
                                        to="/admin/staff/members"
                                        className="font-medium text-[#1D5BB8] hover:underline dark:text-blue-400"
                                    >
                                        Staff &amp; Access
                                    </Link>
                                    .
                                </p>
                            </div>

                            {profileError && (
                                <AlertBanner
                                    type="error"
                                    title="Could not save profile"
                                    message={profileError}
                                    onClose={() => setProfileError("")}
                                />
                            )}

                            <form
                                onSubmit={handleSaveProfile}
                                className="grid grid-cols-1 gap-4 sm:grid-cols-2"
                            >
                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                        Full Name
                                    </label>
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                    />
                                    <FieldError message={fieldErrors.display_name} />
                                </div>

                                <div>
                                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                                        Phone Number
                                    </label>
                                    <input
                                        type="text"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="+254722000000"
                                        className="tabular-nums w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                    />
                                    <FieldError message={fieldErrors.phone_e164} />
                                </div>

                                <div>
                                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                                        Work Email (Read-only)
                                    </label>
                                    <input
                                        type="email"
                                        readOnly
                                        value={email === "—" ? "" : email}
                                        className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                        Assigned Role (Read-only)
                                    </label>
                                    <input
                                        type="text"
                                        readOnly
                                        value={primaryRole}
                                        className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                                    />
                                </div>

                                <div className="flex justify-end sm:col-span-2">
                                    <button
                                        type="submit"
                                        disabled={savingProfile}
                                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#004395] disabled:opacity-60"
                                    >
                                        {savingProfile ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <Save className="h-4 w-4" />
                                        )}
                                        {savingProfile ? "Saving..." : "Save Changes"}
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* Security & Password */}
                        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <KeyRound className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                                    <div>
                                        <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                            Security &amp; Password
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Two-factor authentication is enforced for privileged staff
                                            accounts.
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setShowPasswords((prev) => !prev)}
                                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0F294A] dark:text-slate-400 dark:hover:text-white"
                                >
                                    {showPasswords ? (
                                        <>
                                            <EyeOff className="h-3.5 w-3.5" /> Hide
                                        </>
                                    ) : (
                                        <>
                                            <Eye className="h-3.5 w-3.5" /> Show
                                        </>
                                    )}
                                </button>
                            </div>

                            {passwordStatus && (
                                <AlertBanner
                                    type={passwordStatus.type}
                                    message={passwordStatus.message}
                                    onClose={() => setPasswordStatus(null)}
                                />
                            )}

                            <form
                                onSubmit={handlePasswordChange}
                                className="grid grid-cols-1 gap-4 sm:grid-cols-3"
                            >
                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                        Current Password
                                    </label>
                                    <input
                                        type={showPasswords ? "text" : "password"}
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                        New Password
                                    </label>
                                    <input
                                        type={showPasswords ? "text" : "password"}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                        Confirm New Password
                                    </label>
                                    <input
                                        type={showPasswords ? "text" : "password"}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                    />
                                </div>

                                <div className="flex justify-end sm:col-span-3">
                                    <button
                                        type="submit"
                                        disabled={savingPassword}
                                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F294A] transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                                    >
                                        {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                        {savingPassword ? "Updating..." : "Update Password"}
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* Recent Account Activity */}
                        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Recent Account Activity
                                </h3>
                                <Link
                                    to="/admin/settings/audit-log"
                                    className="text-xs font-semibold text-[#1D5BB8] hover:underline dark:text-blue-400"
                                >
                                    View Audit Log
                                </Link>
                            </div>
                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {recentActivity.length === 0 ? (
                                    <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                        No recorded actions for this account yet.
                                    </p>
                                ) : (
                                    recentActivity.map((item) => (
                                        <div
                                            key={item.id}
                                            className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                                        >
                                            <div>
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {item.action}
                                                </p>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                    {item.entity}
                                                </p>
                                            </div>
                                            <p className="tabular-nums flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                                <Clock className="h-3 w-3 shrink-0" />
                                                {formatDate(item.created_at, true)} ·{" "}
                                                {shortDevice(item.device)}
                                            </p>
                                        </div>
                                    ))
                                )}
                            </div>
                        </section>
                    </>
                )}
            </div>
        </StaffLayout>
    );
}