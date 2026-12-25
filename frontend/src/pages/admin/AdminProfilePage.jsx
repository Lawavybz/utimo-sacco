import { useState } from "react";
import { Link } from "react-router-dom";
import {
    CheckCircle2,
    Clock,
    Eye,
    EyeOff,
    KeyRound,
    Mail,
    Phone,
    Save,
    ShieldCheck,
    User,
} from "lucide-react";
import StaffLayout from "../../components/StaffLayout";

const RECENT_ACTIVITY = [
    { action: "Signed in via 2FA verification", time: "26 Dec 2026, 08:12", device: "Microsoft Edge · Windows" },
    { action: "Updated loan appraisal status (APP-2026-0891)", time: "25 Dec 2026, 16:40", device: "Microsoft Edge · Windows" },
    { action: "Exported monthly loan performance report", time: "24 Dec 2026, 11:05", device: "Microsoft Edge · Windows" },
];

export default function AdminProfilePage() {
    const [name, setName] = useState("Beatrice Njeri");
    const [phone, setPhone] = useState("+254 722 418 900");
    const [profileSaved, setProfileSaved] = useState(false);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPasswords, setShowPasswords] = useState(false);
    const [passwordStatus, setPasswordStatus] = useState(null);

    const handleSaveProfile = (e) => {
        e.preventDefault();
        setProfileSaved(true);
        setTimeout(() => setProfileSaved(false), 3000);
    };

    const handlePasswordChange = (e) => {
        e.preventDefault();
        if (!currentPassword || !newPassword || !confirmPassword) {
            setPasswordStatus({ type: "error", text: "Please fill in all password fields." });
            return;
        }
        if (newPassword.length < 8) {
            setPasswordStatus({ type: "error", text: "New password must be at least 8 characters." });
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordStatus({ type: "error", text: "New passwords do not match." });
            return;
        }
        setPasswordStatus({ type: "success", text: "Password updated (preview)." });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
    };

    return (
        <StaffLayout title="My Profile" icon={User}>
            <div className="space-y-5 max-w-4xl">
                {/* Breadcrumb */}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    <Link to="/admin/dashboard" className="hover:text-[#1D5BB8] dark:hover:text-blue-400">
                        Dashboard
                    </Link>{" "}
                    <span className="mx-1">›</span>
                    <span className="font-semibold text-[#0F294A] dark:text-white">My Profile</span>
                </p>

                {/* Staff Identity Card */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0F294A] dark:bg-[#1D5BB8] text-lg font-bold text-white">
                                BN
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-[#0F294A] dark:text-white">
                                    {name}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                    Administrator · Staff ID: STF-001 · Joined 04 Feb 2023
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[#DCFCE7] dark:bg-green-950/60 px-3 py-1 text-xs font-semibold text-[#006D30] dark:text-green-300">
                                Active Staff
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F0FA] dark:bg-blue-950/60 px-3 py-1 text-xs font-semibold text-[#002E6A] dark:text-blue-300">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                2FA Enabled
                            </span>
                        </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                        <div>
                            <p className="text-slate-500 dark:text-slate-400">Work Email</p>
                            <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                b.njeri@utimosacco.co.ke
                            </p>
                        </div>
                        <div>
                            <p className="text-slate-500 dark:text-slate-400">Department</p>
                            <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                Management & Credit Operations
                            </p>
                        </div>
                        <div>
                            <p className="text-slate-500 dark:text-slate-400">Last Sign-In</p>
                            <p className="font-semibold tabular-nums text-[#0F294A] dark:text-white mt-0.5">
                                26 Dec 2026, 08:12
                            </p>
                        </div>
                    </div>
                </section>

                {/* Contact Details Form */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                    <div>
                        <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Personal Details
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Update your display name and contact phone number. Role and work email changes
                            are managed under{" "}
                            <Link
                                to="/admin/staff/members"
                                className="text-[#1D5BB8] dark:text-blue-400 hover:underline font-medium"
                            >
                                Staff & Access
                            </Link>
                            .
                        </p>
                    </div>

                    {profileSaved && (
                        <div className="flex items-center gap-2 rounded-lg border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-950/40 px-3.5 py-2.5 text-xs text-[#006D30] dark:text-green-300">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            Profile details saved.
                        </div>
                    )}

                    <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                Full Name
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div>
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                <Phone className="w-3.5 h-3.5 text-slate-400" />
                                Phone Number
                            </label>
                            <input
                                type="text"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm tabular-nums text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div>
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                <Mail className="w-3.5 h-3.5 text-slate-400" />
                                Work Email (Read-only)
                            </label>
                            <input
                                type="email"
                                readOnly
                                value="b.njeri@utimosacco.co.ke"
                                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 px-3 py-2.5 text-sm text-slate-500 dark:text-slate-400 cursor-not-allowed"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                Assigned Role (Read-only)
                            </label>
                            <input
                                type="text"
                                readOnly
                                value="Administrator"
                                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 px-3 py-2.5 text-sm text-slate-500 dark:text-slate-400 cursor-not-allowed"
                            />
                        </div>

                        <div className="sm:col-span-2 flex justify-end">
                            <button
                                type="submit"
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                            >
                                <Save className="w-4 h-4" />
                                Save Changes
                            </button>
                        </div>
                    </form>
                </section>

                {/* Security & Password */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-[#1D5BB8] dark:text-blue-400" />
                            <div>
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Security & Password
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Two-factor authentication is enforced for privileged staff accounts.
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowPasswords((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0F294A] dark:text-slate-400 dark:hover:text-white"
                        >
                            {showPasswords ? (
                                <>
                                    <EyeOff className="w-3.5 h-3.5" /> Hide
                                </>
                            ) : (
                                <>
                                    <Eye className="w-3.5 h-3.5" /> Show
                                </>
                            )}
                        </button>
                    </div>

                    {passwordStatus && (
                        <div
                            className={`rounded-lg border px-3.5 py-2.5 text-xs ${passwordStatus.type === "success"
                                    ? "border-green-200 bg-green-50 text-[#006D30] dark:border-green-900/50 dark:bg-green-950/40 dark:text-green-300"
                                    : "border-red-200 bg-red-50 text-[#93000B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                                }`}
                        >
                            {passwordStatus.text}
                        </div>
                    )}

                    <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                Current Password
                            </label>
                            <input
                                type={showPasswords ? "text" : "password"}
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                New Password
                            </label>
                            <input
                                type={showPasswords ? "text" : "password"}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                Confirm New Password
                            </label>
                            <input
                                type={showPasswords ? "text" : "password"}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div className="sm:col-span-3 flex justify-end">
                            <button
                                type="submit"
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                            >
                                Update Password
                            </button>
                        </div>
                    </form>
                </section>

                {/* Recent Account Activity */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Recent Account Activity
                        </h3>
                        <Link
                            to="/admin/settings/audit-log"
                            className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                        >
                            View Audit Log
                        </Link>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {RECENT_ACTIVITY.map((item) => (
                            <div key={item.time} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
                                <p className="font-medium text-[#0F294A] dark:text-white">{item.action}</p>
                                <p className="flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
                                    <Clock className="w-3 h-3 shrink-0" />
                                    {item.time} · {item.device}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}