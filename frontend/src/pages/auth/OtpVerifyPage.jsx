import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Landmark, Loader2 } from "lucide-react";
import AlertBanner from "../../components/alerts/AlertBanner";
import { useToast } from "../../context/ToastContext";
import { apiRequest, saveSession } from "../../api/client";

export default function OtpVerifyPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const { state } = useLocation();

    const [challengeId, setChallengeId] = useState(state?.challengeId ?? null);
    const [maskedTarget, setMaskedTarget] = useState(
        state?.maskedTarget || state?.maskedPhone || "your registered email"
    );
    const [deliveryChannel, setDeliveryChannel] = useState(
        state?.deliveryChannel || "EMAIL"
    );
    const [devOtp, setDevOtp] = useState(state?.devOtp || null);

    const [otp, setOtp] = useState(["", "", "", "", ""]);
    const [secondsLeft, setSecondsLeft] = useState(state?.expiresIn || 300);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isResending, setIsResending] = useState(false);
    const inputRefs = useRef([]);

    useEffect(() => {
        if (!challengeId) {
            navigate("/login", { replace: true });
            return;
        }
        inputRefs.current[0]?.focus();
    }, [challengeId, navigate]);

    useEffect(() => {
        if (secondsLeft <= 0) return;
        const id = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
        return () => clearInterval(id);
    }, [secondsLeft]);

    const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(
        2,
        "0"
    )}:${String(secondsLeft % 60).padStart(2, "0")}`;

    const handleChange = (idx, value) => {
        const digit = value.replace(/\D/g, "").slice(0, 1);
        const next = [...otp];
        next[idx] = digit;
        setOtp(next);
        setError("");
        setNotice("");
        if (digit && idx < 4) inputRefs.current[idx + 1]?.focus();
    };

    const handleKeyDown = (idx, e) => {
        if (e.key === "Backspace" && !otp[idx] && idx > 0) {
            inputRefs.current[idx - 1]?.focus();
        }
    };

    const handlePaste = (e) => {
        e.preventDefault();
        const digits = e.clipboardData
            .getData("text")
            .replace(/\D/g, "")
            .slice(0, 5);
        if (!digits) return;
        const next = ["", "", "", "", ""];
        digits.split("").forEach((d, i) => (next[i] = d));
        setOtp(next);
        setError("");
        setNotice("");
        inputRefs.current[Math.min(digits.length, 4)]?.focus();
    };

    const handleProceed = async () => {
        if (isSubmitting || isResending) return;
        const entered = otp.join("");

        if (secondsLeft <= 0) {
            const msg = "This verification code has expired. Please request a new OTP.";
            setError(msg);
            toast.warning("Code Expired", msg);
            return;
        }
        if (entered.length !== 5) {
            const msg = "Please enter the full 5-digit OTP code.";
            setError(msg);
            toast.warning("Incomplete Code", msg);
            return;
        }

        setError("");
        setNotice("");
        setIsSubmitting(true);

        try {
            const data = await apiRequest("/api/auth/member/verify-otp", {
                method: "POST",
                body: JSON.stringify({
                    challenge_id: Number(challengeId),
                    otp_code: entered,
                }),
            });

            saveSession(data.access_token, data.user);
            toast.success(
                "Welcome Back",
                `Signed in as ${data.user?.display_name || "Member"}.`
            );
            navigate(data.redirect_path || "/member", { replace: true });
        } catch (err) {
            const msg = err.message || "Invalid or expired OTP code.";
            setError(msg);
            toast.error("Verification Failed", msg);
            setOtp(["", "", "", "", ""]);
            setTimeout(() => inputRefs.current[0]?.focus(), 50);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResend = async () => {
        if (secondsLeft > 0 || isResending || !challengeId) return;

        setError("");
        setNotice("");
        setIsResending(true);

        try {
            const data = await apiRequest("/api/auth/member/resend-otp", {
                method: "POST",
                body: JSON.stringify({ challenge_id: Number(challengeId) }),
            });

            const target = data.masked_target || maskedTarget;
            setChallengeId(data.challenge_id);
            setMaskedTarget(target);
            setDeliveryChannel(data.delivery_channel || deliveryChannel);
            setDevOtp(data.dev_otp_code || null);
            setOtp(["", "", "", "", ""]);
            setSecondsLeft(data.expires_in_seconds || 300);

            const msg = `A new 5-digit code has been sent to ${target}.`;
            setNotice(msg);
            toast.success("New Code Sent", msg);
            setTimeout(() => inputRefs.current[0]?.focus(), 50);
        } catch (err) {
            const msg = err.message || "Could not resend OTP. Please try again.";
            setError(msg);
            toast.error("Resend Failed", msg);
        } finally {
            setIsResending(false);
        }
    };

    const isComplete = otp.every((d) => d !== "");
    const channelLabel =
        deliveryChannel === "EMAIL"
            ? "email"
            : deliveryChannel === "WHATSAPP"
                ? "WhatsApp"
                : "SMS";

    return (
        <div className="min-h-screen bg-white flex flex-col justify-between items-center px-6 py-10">
            <div />

            <div className="w-full max-w-md text-center">
                <div className="inline-flex items-center gap-2.5 mb-7">
                    <div className="w-10 h-10 rounded-xl bg-[#1D5BB8] flex items-center justify-center">
                        <Landmark className="w-5 h-5 text-white" />
                    </div>
                    <span className="text-lg font-bold text-[#0F294A] tracking-tight">
                        Utimo SACCO
                    </span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F294A] tracking-tight">
                    OTP Verification
                </h1>
                <p className="text-sm text-slate-500 mt-2">
                    OTP sent via {channelLabel} to{" "}
                    <span className="font-semibold text-[#0F294A]">
                        {maskedTarget}
                    </span>
                </p>

                {devOtp && (
                    <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6F0FA] text-[#002E6A] text-xs font-medium">
                        <span>Dev Code:</span>
                        <span className="font-bold tabular-nums tracking-widest">
                            {devOtp}
                        </span>
                    </div>
                )}

                <div className="mt-6 text-left space-y-3">
                    {error && (
                        <AlertBanner
                            type="error"
                            title="Verification Error"
                            message={error}
                            dismissible
                            onDismiss={() => setError("")}
                        />
                    )}
                    {notice && (
                        <AlertBanner
                            type="success"
                            title="Code Sent"
                            message={notice}
                            dismissible
                            onDismiss={() => setNotice("")}
                        />
                    )}
                    {secondsLeft <= 0 && !error && (
                        <AlertBanner
                            type="warning"
                            title="Code Expired"
                            message="Your previous code has expired. Click Resend code below to get a new one."
                        />
                    )}
                </div>

                <div className="mt-6 text-left">
                    <label className="block text-xs font-semibold text-[#0F294A] mb-2.5">
                        Enter OTP
                    </label>
                    <div className="grid grid-cols-5 gap-3" onPaste={handlePaste}>
                        {otp.map((digit, idx) => (
                            <input
                                key={idx}
                                ref={(el) => (inputRefs.current[idx] = el)}
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                disabled={isSubmitting || isResending}
                                value={digit}
                                onChange={(e) => handleChange(idx, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(idx, e)}
                                className="h-14 sm:h-16 text-center text-2xl font-bold tabular-nums text-[#0F294A] rounded-xl bg-[#E6F0FA]/60 border border-slate-200 focus:outline-none focus:bg-white focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/20 transition disabled:opacity-60"
                            />
                        ))}
                    </div>
                </div>

                {secondsLeft > 0 ? (
                    <p className="mt-6 text-sm text-slate-500">
                        Your code will expire in{" "}
                        <span
                            className={`font-bold tabular-nums ${secondsLeft <= 30
                                    ? "text-[#BF0715]"
                                    : "text-[#006D30]"
                                }`}
                        >
                            {formattedTime}
                        </span>
                    </p>
                ) : (
                    <p className="mt-6 text-sm text-slate-500">
                        Didn&apos;t receive the code or it expired?{" "}
                        <button
                            type="button"
                            disabled={isResending}
                            onClick={handleResend}
                            className="font-semibold text-[#1D5BB8] hover:underline cursor-pointer disabled:opacity-60"
                        >
                            {isResending ? "Sending..." : "Resend code"}
                        </button>
                    </p>
                )}

                <div className="mt-8 grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        disabled={isSubmitting || isResending}
                        onClick={() => navigate("/login")}
                        className="py-3 rounded-xl border border-[#1D5BB8] bg-white text-[#1D5BB8] text-sm font-semibold hover:bg-[#E6F0FA] transition cursor-pointer disabled:opacity-60"
                    >
                        Back
                    </button>
                    <button
                        type="button"
                        disabled={
                            !isComplete ||
                            isSubmitting ||
                            isResending ||
                            secondsLeft <= 0
                        }
                        onClick={handleProceed}
                        className={`py-3 rounded-xl text-white text-sm font-semibold transition flex items-center justify-center gap-2 ${isComplete &&
                                !isSubmitting &&
                                !isResending &&
                                secondsLeft > 0
                                ? "bg-[#1D5BB8] hover:bg-[#004395] cursor-pointer"
                                : "bg-slate-300 cursor-not-allowed"
                            }`}
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Verifying...
                            </>
                        ) : (
                            "Proceed"
                        )}
                    </button>
                </div>
            </div>

            <footer className="text-[11px] text-slate-400 mt-10">
                Utimo SACCO Member Portal · Version 1.0
            </footer>
        </div>
    );
}