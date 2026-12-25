import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Landmark } from "lucide-react";

export default function OtpVerifyPage() {
    const navigate = useNavigate();
    const { state } = useLocation();
    const maskedPhone = state?.maskedPhone || "+254••••••360";
    const [expectedOtp, setExpectedOtp] = useState(state?.demoOtp || "48291");

    const [otp, setOtp] = useState(["", "", "", "", ""]);
    const [secondsLeft, setSecondsLeft] = useState(300);
    const [error, setError] = useState("");
    const inputRefs = useRef([]);

    useEffect(() => {
        inputRefs.current[0]?.focus();
    }, []);

    useEffect(() => {
        if (secondsLeft <= 0) return;
        const id = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
        return () => clearInterval(id);
    }, [secondsLeft]);

    const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
        secondsLeft % 60
    ).padStart(2, "0")}`;

    const handleChange = (idx, value) => {
        const digit = value.replace(/\D/g, "").slice(0, 1);
        const next = [...otp];
        next[idx] = digit;
        setOtp(next);
        setError("");
        if (digit && idx < 4) inputRefs.current[idx + 1]?.focus();
    };

    const handleKeyDown = (idx, e) => {
        if (e.key === "Backspace" && !otp[idx] && idx > 0) {
            inputRefs.current[idx - 1]?.focus();
        }
    };

    const handlePaste = (e) => {
        e.preventDefault();
        const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 5);
        if (!digits) return;
        const next = ["", "", "", "", ""];
        digits.split("").forEach((d, i) => (next[i] = d));
        setOtp(next);
        inputRefs.current[Math.min(digits.length, 4)]?.focus();
    };

    const handleProceed = () => {
        const entered = otp.join("");
        if (secondsLeft <= 0) return setError("Code expired. Please resend a new OTP.");
        if (entered !== expectedOtp) return setError(`Incorrect OTP. Demo code: ${expectedOtp}`);

        navigate("/member");
    };

    const handleResend = () => {
        const newCode = String(Math.floor(10000 + Math.random() * 90000));
        setExpectedOtp(newCode);
        setOtp(["", "", "", "", ""]);
        setSecondsLeft(300);
        setError("");
        inputRefs.current[0]?.focus();
    };

    const isComplete = otp.every((d) => d !== "");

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
                    OTP sent successfully to{" "}
                    <span className="font-semibold text-[#0F294A]">{maskedPhone}</span>
                </p>

                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6F0FA] text-[#002E6A] text-xs font-medium">
                    <span>Demo SMS Code:</span>
                    <span className="font-bold tabular-nums tracking-widest">{expectedOtp}</span>
                </div>

                <div className="mt-8 text-left">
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
                                value={digit}
                                onChange={(e) => handleChange(idx, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(idx, e)}
                                className="h-14 sm:h-16 text-center text-2xl font-bold tabular-nums text-[#0F294A] rounded-xl bg-[#E6F0FA]/60 border border-slate-200 focus:outline-none focus:bg-white focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/20 transition"
                            />
                        ))}
                    </div>
                </div>

                {error && (
                    <p className="mt-3 text-xs font-medium text-[#BF0715]">{error}</p>
                )}

                <p className="mt-6 text-sm text-slate-500">
                    Your code will expire in{" "}
                    <span
                        className={`font-bold tabular-nums ${secondsLeft <= 30 ? "text-[#BF0715]" : "text-[#006D30]"
                            }`}
                    >
                        {formattedTime}
                    </span>
                </p>

                <button
                    type="button"
                    disabled={secondsLeft > 0}
                    onClick={handleResend}
                    className={`mt-1 text-xs font-semibold transition ${secondsLeft > 0
                            ? "text-slate-400 cursor-not-allowed"
                            : "text-[#1D5BB8] hover:underline cursor-pointer"
                        }`}
                >
                    Resend code
                </button>

                <div className="mt-8 grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => navigate("/login")}
                        className="py-3 rounded-xl border border-[#1D5BB8] bg-white text-[#1D5BB8] text-sm font-semibold hover:bg-[#E6F0FA] transition cursor-pointer"
                    >
                        Back
                    </button>
                    <button
                        type="button"
                        disabled={!isComplete}
                        onClick={handleProceed}
                        className={`py-3 rounded-xl text-white text-sm font-semibold transition ${isComplete
                                ? "bg-[#1D5BB8] hover:bg-[#004395] cursor-pointer"
                                : "bg-slate-300 cursor-not-allowed"
                            }`}
                    >
                        Proceed
                    </button>
                </div>
            </div>

            <footer className="text-[11px] text-slate-400 mt-10">
                Utimo SACCO Member Portal · Version 1.0
            </footer>
        </div>
    );
}