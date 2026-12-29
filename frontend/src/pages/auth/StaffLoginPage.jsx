import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    ArrowRight,
    Eye,
    EyeOff,
    Info,
    Landmark,
    Loader2,
    Lock,
    Mail,
    ShieldCheck,
} from "lucide-react";
import AuthBrandPanel from "../../components/AuthBrandPanel";
import AlertBanner from "../../components/alerts/AlertBanner";
import { useToast } from "../../context/ToastContext";
import { apiRequest, saveSession } from "../../api/client";

export default function StaffLoginPage() {
    const navigate = useNavigate();
    const toast = useToast();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPwd, setShowPwd] = useState(false);
    const [remember, setRemember] = useState(true);
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    // First-login password change state
    const [activationToken, setActivationToken] = useState("");
    const [invitedUser, setInvitedUser] = useState(null);
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showNewPwd, setShowNewPwd] = useState(false);
    const [showConfirmPwd, setShowConfirmPwd] = useState(false);

    const handleResetToLogin = () => {
        setActivationToken("");
        setInvitedUser(null);
        setNewPassword("");
        setConfirmPassword("");
        setPassword("");
        setError("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;

        const trimmedEmail = email.trim().toLowerCase();
        if (!trimmedEmail.includes("@")) {
            const msg = "Enter a valid work email address.";
            setError(msg);
            toast.warning("Invalid Email", msg);
            return;
        }
        if (password.length < 4) {
            const msg = "Please enter your password.";
            setError(msg);
            toast.warning("Password Required", msg);
            return;
        }

        setError("");
        setIsSubmitting(true);

        try {
            const data = await apiRequest("/api/auth/staff/login", {
                method: "POST",
                body: JSON.stringify({
                    email: trimmedEmail,
                    password,
                }),
            });

            if (data.password_change_required && data.activation_token) {
                setActivationToken(data.activation_token);
                setInvitedUser(data.user || null);
                setPassword("");
                toast.info(
                    "Password Change Required",
                    "Set a new permanent password to activate your account."
                );
                return;
            }

            saveSession(data.access_token, data.user);
            toast.success(
                "Signed In",
                `Welcome back, ${data.user?.display_name || "Staff Member"}.`
            );
            navigate(data.redirect_path || "/admin", { replace: true });
        } catch (err) {
            const msg =
                err.message ||
                "Unable to sign in. Check your work email and password.";
            setError(msg);
            toast.error("Sign-in Failed", msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handlePasswordChangeSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;

        if (newPassword.length < 8) {
            const msg = "New password must be at least 8 characters long.";
            setError(msg);
            toast.warning("Weak Password", msg);
            return;
        }
        if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
            const msg = "New password must include both letters and numbers.";
            setError(msg);
            toast.warning("Weak Password", msg);
            return;
        }
        if (newPassword !== confirmPassword) {
            const msg = "New password and confirmation do not match.";
            setError(msg);
            toast.warning("Password Mismatch", msg);
            return;
        }

        setError("");
        setIsSubmitting(true);

        try {
            const data = await apiRequest("/api/auth/staff/first-login-password", {
                method: "POST",
                body: JSON.stringify({
                    activation_token: activationToken,
                    new_password: newPassword,
                    confirm_password: confirmPassword,
                }),
            });

            saveSession(data.access_token, data.user);
            toast.success(
                "Account Activated",
                `Welcome, ${data.user?.display_name || "Staff Member"}!`
            );
            navigate(data.redirect_path || "/admin", { replace: true });
        } catch (err) {
            const msg =
                err.message ||
                "Could not update your password. Please try again.";
            setError(msg);
            toast.error("Activation Failed", msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-white p-3 sm:p-4 flex items-center justify-center">
            <div className="w-full lg:min-h-[calc(100vh-2rem)] grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                {/* Left Brand Panel (hidden on mobile & tablet) */}
                <AuthBrandPanel
                    variant="staff"
                    headline="Utimo SACCO Operations Console"
                    description="Manage member records, daily vehicle remittances, loan appraisals, credit risk assessments, and financial reporting securely."
                    imageSrc="/staff-hero.jpg"
                    imageAlt="Utimo SACCO Staff Console"
                    highlights={[
                        "Role-based access & audit logging",
                        "Loan appraisal & risk workflow tools",
                        "2FA enforced for privileged accounts",
                    ]}
                />

                {/* Right Centered Login Card */}
                <main className="flex flex-col items-center justify-between bg-transparent p-4 sm:p-8 lg:p-12">
                    <div className="w-full max-w-sm my-auto">
                        {/* Horizontal Logo & Title */}
                        <div className="flex flex-col items-center text-center mb-7">
                            <div className="flex items-center gap-2.5 mb-5">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F294A] text-white">
                                    <Landmark className="h-5 w-5" />
                                </div>
                                <span className="text-lg font-bold text-[#0F294A] tracking-tight">
                                    Utimo SACCO
                                </span>
                            </div>
                            <h2 className="text-2xl font-bold text-[#0F294A] tracking-tight">
                                {activationToken
                                    ? "Set Your New Password"
                                    : "Staff Sign In"}
                            </h2>
                            <p className="text-xs text-slate-500 mt-1">
                                {activationToken
                                    ? `Welcome${invitedUser?.display_name ? `, ${invitedUser.display_name}` : ""}. Replace your temporary password to activate your account.`
                                    : "Sign in with your authorized work email and password."}
                            </p>
                        </div>

                        {error && (
                            <div className="mb-4">
                                <AlertBanner
                                    type="error"
                                    title={
                                        activationToken
                                            ? "Activation Error"
                                            : "Unable to Sign In"
                                    }
                                    message={error}
                                    dismissible
                                    onDismiss={() => setError("")}
                                />
                            </div>
                        )}

                        {!activationToken ? (
                            <form onSubmit={handleSubmit} className="space-y-4">
                                {/* Work Email */}
                                <div>
                                    <label
                                        htmlFor="staffEmail"
                                        className="block text-xs font-semibold text-[#0F294A] mb-1.5"
                                    >
                                        Work Email
                                    </label>
                                    <div className="relative">
                                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="staffEmail"
                                            type="email"
                                            disabled={isSubmitting}
                                            value={email}
                                            onChange={(e) => {
                                                setEmail(e.target.value);
                                                setError("");
                                            }}
                                            placeholder="name@utimosacco.co.ke"
                                            className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] pl-10 pr-4 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                                        />
                                    </div>
                                </div>

                                {/* Password */}
                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <label
                                            htmlFor="staffPassword"
                                            className="block text-xs font-semibold text-[#0F294A]"
                                        >
                                            Password
                                        </label>
                                        <span className="text-[11px] font-medium text-[#1D5BB8]">
                                            Contact Admin to reset
                                        </span>
                                    </div>
                                    <div className="relative">
                                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="staffPassword"
                                            type={showPwd ? "text" : "password"}
                                            disabled={isSubmitting}
                                            value={password}
                                            onChange={(e) => {
                                                setPassword(e.target.value);
                                                setError("");
                                            }}
                                            placeholder="Enter password"
                                            className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] pl-10 pr-10 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                                        />
                                        <button
                                            type="button"
                                            disabled={isSubmitting}
                                            onClick={() => setShowPwd((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F294A] cursor-pointer disabled:opacity-50"
                                            aria-label="Toggle password visibility"
                                        >
                                            {showPwd ? (
                                                <EyeOff className="w-4 h-4" />
                                            ) : (
                                                <Eye className="w-4 h-4" />
                                            )}
                                        </button>
                                    </div>
                                </div>

                                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        disabled={isSubmitting}
                                        checked={remember}
                                        onChange={(e) => setRemember(e.target.checked)}
                                        className="w-4 h-4 accent-[#1D5BB8] rounded"
                                    />
                                    Remember me on this device
                                </label>

                                {/* Submit Button */}
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0F294A] hover:bg-[#1D5BB8] disabled:bg-[#0F294A]/75 disabled:cursor-not-allowed py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            Processing...
                                        </>
                                    ) : (
                                        <>
                                            Sign In to Workspace
                                            <ArrowRight className="h-4 w-4" />
                                        </>
                                    )}
                                </button>

                                <div className="rounded-xl bg-[#E6F0FA] px-3.5 py-2.5 text-[11px] text-[#002E6A] flex items-start gap-2">
                                    <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#1D5BB8]" />
                                    <span>
                                        Authorized staff only: Admin, Credit Officer, Credit Committee, and Finance.
                                    </span>
                                </div>
                            </form>
                        ) : (
                            <form
                                onSubmit={handlePasswordChangeSubmit}
                                className="space-y-4"
                            >
                                <div className="rounded-xl bg-[#E6F0FA] px-3.5 py-2.5 text-[11px] text-[#002E6A] flex items-start gap-2">
                                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#1D5BB8]" />
                                    <span>
                                        First-time sign-in for{" "}
                                        <strong>
                                            {invitedUser?.email || email}
                                        </strong>
                                        . Choose a password with at least 8
                                        characters, including letters and numbers.
                                    </span>
                                </div>

                                {/* New Password */}
                                <div>
                                    <label
                                        htmlFor="newStaffPassword"
                                        className="block text-xs font-semibold text-[#0F294A] mb-1.5"
                                    >
                                        New Password
                                    </label>
                                    <div className="relative">
                                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="newStaffPassword"
                                            type={showNewPwd ? "text" : "password"}
                                            disabled={isSubmitting}
                                            value={newPassword}
                                            onChange={(e) => {
                                                setNewPassword(e.target.value);
                                                setError("");
                                            }}
                                            placeholder="Create a strong password"
                                            className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] pl-10 pr-10 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                                        />
                                        <button
                                            type="button"
                                            disabled={isSubmitting}
                                            onClick={() => setShowNewPwd((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F294A] cursor-pointer disabled:opacity-50"
                                            aria-label="Toggle new password visibility"
                                        >
                                            {showNewPwd ? (
                                                <EyeOff className="w-4 h-4" />
                                            ) : (
                                                <Eye className="w-4 h-4" />
                                            )}
                                        </button>
                                    </div>
                                </div>

                                {/* Confirm Password */}
                                <div>
                                    <label
                                        htmlFor="confirmStaffPassword"
                                        className="block text-xs font-semibold text-[#0F294A] mb-1.5"
                                    >
                                        Confirm New Password
                                    </label>
                                    <div className="relative">
                                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="confirmStaffPassword"
                                            type={
                                                showConfirmPwd
                                                    ? "text"
                                                    : "password"
                                            }
                                            disabled={isSubmitting}
                                            value={confirmPassword}
                                            onChange={(e) => {
                                                setConfirmPassword(e.target.value);
                                                setError("");
                                            }}
                                            placeholder="Re-enter new password"
                                            className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] pl-10 pr-10 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                                        />
                                        <button
                                            type="button"
                                            disabled={isSubmitting}
                                            onClick={() =>
                                                setShowConfirmPwd((v) => !v)
                                            }
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F294A] cursor-pointer disabled:opacity-50"
                                            aria-label="Toggle confirm password visibility"
                                        >
                                            {showConfirmPwd ? (
                                                <EyeOff className="w-4 h-4" />
                                            ) : (
                                                <Eye className="w-4 h-4" />
                                            )}
                                        </button>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0F294A] hover:bg-[#1D5BB8] disabled:bg-[#0F294A]/75 disabled:cursor-not-allowed py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            Activating...
                                        </>
                                    ) : (
                                        <>
                                            Activate Account & Sign In
                                            <ArrowRight className="h-4 w-4" />
                                        </>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={handleResetToLogin}
                                    className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-500 hover:text-[#0F294A] cursor-pointer"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    Back to Sign In
                                </button>
                            </form>
                        )}
                    </div>
                    <p className="mt-8 text-center text-[11px] text-slate-400">
                        Utimo SACCO Admin Console · Version 1.0
                    </p>
                </main>
            </div>
        </div>
    );
}