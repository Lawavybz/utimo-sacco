import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Landmark, Loader2 } from "lucide-react";
import AuthBrandPanel from "../../components/AuthBrandPanel";
import AlertBanner from "../../components/alerts/AlertBanner";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

export default function MemberLoginPage() {
    const navigate = useNavigate();
    const toast = useToast();

    const [memberId, setMemberId] = useState("");
    const [pin, setPin] = useState(["", "", "", ""]);
    const [showPin, setShowPin] = useState(false);
    const [error, setError] = useState("");
    // idle | checking | checking-success | checking-error
    const [pinStatus, setPinStatus] = useState("idle");
    const inputRefs = useRef([]);

    const isChecking = pinStatus !== "idle";

    const handlePinChange = (idx, value) => {
        const digit = value.replace(/\D/g, "").slice(-1);
        const next = [...pin];
        next[idx] = digit;
        setPin(next);
        setError("");
        if (digit && idx < 3) {
            inputRefs.current[idx + 1]?.focus();
        }
    };

    const handlePinKeyDown = (idx, e) => {
        if (e.key === "Backspace" && !pin[idx] && idx > 0) {
            inputRefs.current[idx - 1]?.focus();
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isChecking) return;

        const cleanId = memberId.trim().toUpperCase();
        const pinStr = pin.join("");

        if (!cleanId) {
            const msg = "Please enter your Member ID (e.g., UTM-01042).";
            setError(msg);
            toast.warning("Member ID Required", msg);
            return;
        }
        if (pinStr.length !== 4) {
            const msg = "Please enter your full 4-digit PIN.";
            setError(msg);
            toast.warning("Incomplete PIN", msg);
            return;
        }

        setError("");
        setPinStatus("checking");

        try {
            const data = await apiRequest("/api/auth/member/login", {
                method: "POST",
                body: JSON.stringify({
                    member_number: cleanId,
                    pin: pinStr,
                }),
            });

            const target = data.masked_target || data.masked_phone;
            setPinStatus("checking-success");
            toast.success(
                "Verification Code Sent",
                `We sent a 5-digit OTP to ${target}.`
            );

            setTimeout(() => {
                navigate("/verify-otp", {
                    state: {
                        memberId: cleanId,
                        challengeId: data.challenge_id,
                        maskedTarget: target,
                        deliveryChannel: data.delivery_channel || "EMAIL",
                        expiresIn: data.expires_in_seconds || 300,
                        devOtp: data.dev_otp_code || null,
                    },
                });
            }, 600);
        } catch (err) {
            const msg =
                err.message ||
                "Incorrect Member ID or PIN. Please check your details and try again.";
            setPinStatus("checking-error");
            setTimeout(() => {
                setPinStatus("idle");
                setPin(["", "", "", ""]);
                setError(msg);
                toast.error("Sign-in Failed", msg);
                setTimeout(() => inputRefs.current[0]?.focus(), 50);
            }, 700);
        }
    };

    const waveDotClass =
        pinStatus === "checking-error"
            ? "bg-[#DC2626] ring-4 ring-[#DC2626]/20"
            : pinStatus === "checking-success"
                ? "bg-[#16A34A] ring-4 ring-[#16A34A]/20"
                : "bg-[#1D5BB8] ring-4 ring-[#1D5BB8]/20";

    const statusTextClass =
        pinStatus === "checking-error"
            ? "text-[#DC2626]"
            : pinStatus === "checking-success"
                ? "text-[#16A34A]"
                : "text-[#1D5BB8]";

    return (
        <div className="min-h-screen bg-white p-3 sm:p-4 flex items-center justify-center">
            <div className="w-full lg:min-h-[calc(100vh-2rem)] grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                {/* Left Brand Panel (hidden on mobile & tablet) */}
                <AuthBrandPanel
                    variant="member"
                    headline="Take charge of your SACCO journey"
                    description="Monitor daily vehicle contributions, check your savings and share capital, and follow your loan applications with confidence."
                    imageSrc="/member-hero.jpg"
                    imageAlt="Utimo Matatu SACCO Member Portal"
                />

                {/* Right Centered Login Card */}
                <main className="flex flex-col items-center justify-between bg-transparent p-4 sm:p-8 lg:p-12">
                    <div className="w-full max-w-sm my-auto">
                        {/* Horizontal Logo & Title (matches OTP screen) */}
                        <div className="flex flex-col items-center text-center mb-7">
                            <div className="flex items-center gap-2.5 mb-5">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D5BB8] text-white">
                                    <Landmark className="h-5 w-5" />
                                </div>
                                <span className="text-lg font-bold text-[#0F294A] tracking-tight">
                                    Utimo SACCO
                                </span>
                            </div>
                            <h2 className="text-2xl font-bold text-[#0F294A] tracking-tight">
                                Sign in
                            </h2>
                            <p className="text-xs text-slate-500 mt-1">
                                Enter your Member ID and 4-digit PIN to continue.
                            </p>
                        </div>

                        {error && (
                            <div className="mb-4">
                                <AlertBanner
                                    type="error"
                                    title="Unable to Sign In"
                                    message={error}
                                    dismissible
                                    onDismiss={() => setError("")}
                                />
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-5">
                            {/* Member ID */}
                            <div>
                                <label
                                    htmlFor="memberId"
                                    className="block text-xs font-semibold text-[#0F294A] mb-1.5"
                                >
                                    Member ID
                                </label>
                                <input
                                    id="memberId"
                                    type="text"
                                    disabled={isChecking}
                                    value={memberId}
                                    onChange={(e) => {
                                        setMemberId(e.target.value);
                                        setError("");
                                    }}
                                    placeholder="e.g., UTM-01042"
                                    className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 py-2.5 text-sm uppercase text-[#0F294A] placeholder-slate-400 focus:border-[#1D5BB8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                                />
                            </div>

                            {/* 4-Digit PIN + Single Outside Eye Toggle (shows/hides all 4 digits) */}
                            <div>
                                <label className="block text-xs font-semibold text-[#0F294A] mb-2">
                                    Enter your 4-digit PIN
                                </label>

                                {isChecking ? (
                                    <div className="flex h-14 items-center justify-center gap-4">
                                        {[0, 1, 2, 3].map((idx) => (
                                            <span
                                                key={idx}
                                                style={{ animationDelay: `${idx * 120}ms` }}
                                                className={`h-4 w-4 rounded-full animate-pin-wave ${waveDotClass}`}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2.5">
                                        <div className="grid flex-1 grid-cols-4 gap-2.5">
                                            {pin.map((digit, idx) => (
                                                <input
                                                    key={idx}
                                                    ref={(el) => (inputRefs.current[idx] = el)}
                                                    type={showPin ? "text" : "password"}
                                                    inputMode="numeric"
                                                    maxLength={1}
                                                    autoComplete="off"
                                                    value={digit}
                                                    onChange={(e) => handlePinChange(idx, e.target.value)}
                                                    onKeyDown={(e) => handlePinKeyDown(idx, e)}
                                                    aria-label={`PIN digit ${idx + 1}`}
                                                    className="h-14 w-full rounded-xl border border-slate-200 bg-[#E6F0FA]/60 text-center text-xl font-bold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 transition"
                                                />
                                            ))}
                                        </div>

                                        {/* Single Eye toggle OUTSIDE the 4 PIN boxes */}
                                        <button
                                            type="button"
                                            onClick={() => setShowPin((prev) => !prev)}
                                            title={showPin ? "Hide PIN" : "Show PIN"}
                                            aria-label={showPin ? "Hide PIN" : "Show PIN"}
                                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-[#E6F0FA] hover:text-[#1D5BB8] transition-colors cursor-pointer"
                                        >
                                            {showPin ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                )}

                                <p className="mt-2.5 text-[11px] text-slate-500 text-center">
                                    A 5-digit OTP will be sent to your registered email address.
                                </p>
                            </div>

                            {/* Submit Button → Replaced by spinner + "Processing..." while checking */}
                            {isChecking ? (
                                <div className={`flex h-11 items-center justify-center gap-2 text-sm font-semibold ${statusTextClass}`}>
                                    <Loader2 className={`h-5 w-5 animate-spin ${statusTextClass}`} />
                                    <span>Processing...</span>
                                </div>
                            ) : (
                                <button
                                    type="submit"
                                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1D5BB8] hover:bg-[#004395] py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
                                >
                                    Continue to OTP
                                    <ArrowRight className="h-4 w-4" />
                                </button>
                            )}

                            <p className="text-center text-xs text-slate-500 pt-3 border-t border-slate-100">
                                Forgot PIN? Visit or call the Utimo SACCO office.
                            </p>
                        </form>
                    </div>
                    <p className="mt-8 text-center text-[11px] text-slate-400">
                        Utimo SACCO Member Portal · Version 1.0
                    </p>
                </main>
            </div>
        </div>
    );
}