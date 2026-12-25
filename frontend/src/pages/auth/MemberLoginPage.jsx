import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    AlertCircle,
    ArrowRight,
    Eye,
    EyeOff,
    Landmark,
    Loader2,
} from "lucide-react";
import AuthBrandPanel from "../../components/AuthBrandPanel";

export default function MemberLoginPage() {
    const navigate = useNavigate();
    const [memberId, setMemberId] = useState("");
    const [pin, setPin] = useState(["", "", "", ""]);
    const [showLastDigit, setShowLastDigit] = useState(false);
    const [error, setError] = useState("");
    // idle | checking-success | checking-error
    const [pinStatus, setPinStatus] = useState("idle");
    const inputRefs = useRef([]);

    const isChecking = pinStatus !== "idle";

    // Index of the last entered digit (defaults to 3 when all 4 are entered)
    const lastFilledIndex = pin.reduce(
        (lastIdx, val, idx) => (val !== "" ? idx : lastIdx),
        -1
    );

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

    const handleSubmit = (e) => {
        e.preventDefault();
        if (isChecking) return;

        const cleanId = memberId.trim().toUpperCase();
        const pinStr = pin.join("");

        if (!cleanId) {
            return setError("Please enter your Member ID (e.g., UTM-01042).");
        }
        if (pinStr.length !== 4) {
            return setError("Please enter your full 4-digit PIN.");
        }

        setError("");

        // Demo rule: "0000" simulates an incorrect PIN (red wave); any other 4 digits succeed (green wave)
        const isCorrect = pinStr !== "0000";
        setPinStatus(isCorrect ? "checking-success" : "checking-error");

        setTimeout(() => {
            if (isCorrect) {
                navigate("/verify-otp", {
                    state: {
                        memberId: cleanId,
                        maskedPhone: "+254••••••360",
                        demoOtp: "48291",
                    },
                });
            } else {
                setPinStatus("idle");
                setPin(["", "", "", ""]);
                setError("Incorrect PIN. Please check your 4-digit PIN and try again.");
                setTimeout(() => inputRefs.current[0]?.focus(), 50);
            }
        }, 1600);
    };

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
                            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#93000B]">
                                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#BF0715]" />
                                <span>{error}</span>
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

                            {/* 4-Digit PIN + Outside Eye Toggle (reveals only last digit) */}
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
                                                className={`h-4 w-4 rounded-full animate-pin-wave ${pinStatus === "checking-error"
                                                    ? "bg-[#DC2626] ring-4 ring-[#DC2626]/20"
                                                    : "bg-[#16A34A] ring-4 ring-[#16A34A]/20"
                                                    }`}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2.5">
                                        <div className="grid flex-1 grid-cols-4 gap-2.5">
                                            {pin.map((digit, idx) => {
                                                const isVisible =
                                                    showLastDigit &&
                                                    lastFilledIndex !== -1 &&
                                                    idx === lastFilledIndex;
                                                return (
                                                    <input
                                                        key={idx}
                                                        ref={(el) => (inputRefs.current[idx] = el)}
                                                        type={isVisible ? "text" : "password"}
                                                        inputMode="numeric"
                                                        maxLength={1}
                                                        value={digit}
                                                        onChange={(e) => handlePinChange(idx, e.target.value)}
                                                        onKeyDown={(e) => handlePinKeyDown(idx, e)}
                                                        aria-label={`PIN digit ${idx + 1}`}
                                                        className="h-14 w-full rounded-xl border border-slate-200 bg-[#E6F0FA]/60 text-center text-xl font-bold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 transition"
                                                    />
                                                );
                                            })}
                                        </div>

                                        {/* Eye toggle OUTSIDE the 4 PIN boxes */}
                                        <button
                                            type="button"
                                            onClick={() => setShowLastDigit((prev) => !prev)}
                                            title={
                                                showLastDigit
                                                    ? "Hide last PIN digit"
                                                    : "Show last PIN digit"
                                            }
                                            aria-label={
                                                showLastDigit
                                                    ? "Hide last PIN digit"
                                                    : "Show last PIN digit"
                                            }
                                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-[#E6F0FA] hover:text-[#1D5BB8] transition-colors cursor-pointer"
                                        >
                                            {showLastDigit ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                )}

                                <p className="mt-2.5 text-[11px] text-slate-500 text-center">
                                    A 5-digit OTP will be sent to your registered phone number.
                                </p>
                            </div>

                            {/* Submit Button → Replaced by green spinner + "Processing..." while checking */}
                            {isChecking ? (
                                <div className="flex h-11 items-center justify-center gap-2 text-sm font-semibold text-[#16A34A]">
                                    <Loader2 className="h-5 w-5 animate-spin text-[#16A34A]" />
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