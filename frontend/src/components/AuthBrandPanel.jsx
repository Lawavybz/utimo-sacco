import { useState } from "react";
import { Bus, CheckCircle2, ShieldCheck } from "lucide-react";

export default function AuthBrandPanel({
    headline = "Drive Your Future with Utimo SACCO",
    description = "Track daily vehicle contributions, monitor your savings and shares, and manage loan applications all in one secure portal.",
    imageSrc = "",
    imageAlt = "Utimo SACCO",
    highlights = [
        "Daily per-vehicle contribution tracking",
        "Read-only verified statements & balances",
        "Protected with SMS OTP verification",
    ],
    variant = "member",
}) {
    const [imgFailed, setImgFailed] = useState(false);
    const showImage = Boolean(imageSrc) && !imgFailed;

    return (
        <aside
            className={`hidden lg:flex flex-col justify-between rounded-3xl p-8 xl:p-10 overflow-hidden relative ${variant === "staff"
                    ? "bg-[#0F294A] text-white"
                    : "bg-[#E6F0FA] text-[#0F294A]"
                }`}
        >
            {/* Subtle decorative rings */}
            <div
                aria-hidden="true"
                className={`pointer-events-none absolute -right-16 top-24 h-64 w-64 rounded-full ${variant === "staff" ? "bg-[#1D5BB8]/20" : "bg-[#1D5BB8]/10"
                    }`}
            />
            <div
                aria-hidden="true"
                className={`pointer-events-none absolute -left-12 bottom-20 h-44 w-44 rounded-full ${variant === "staff" ? "bg-white/5" : "bg-white/60"
                    }`}
            />

            {/* Copy */}
            <div className="relative z-10 space-y-4 max-w-md">
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${variant === "staff"
                            ? "bg-white/10 text-[#EBF1FF]"
                            : "bg-white text-[#1D5BB8]"
                        }`}
                >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {variant === "staff" ? "Staff & Credit Operations" : "Utimo Matatu SACCO"}
                </span>

                <h1 className="text-3xl xl:text-4xl font-bold leading-tight tracking-tight">
                    {headline}
                </h1>

                <p
                    className={`text-sm leading-relaxed ${variant === "staff" ? "text-[#C8D6EE]" : "text-slate-600"
                        }`}
                >
                    {description}
                </p>

                <ul className="space-y-2 pt-2">
                    {highlights.map((item) => (
                        <li key={item} className="flex items-center gap-2 text-xs font-medium">
                            <CheckCircle2
                                className={`h-4 w-4 shrink-0 ${variant === "staff" ? "text-[#60A5FA]" : "text-[#1D5BB8]"
                                    }`}
                            />
                            <span>{item}</span>
                        </li>
                    ))}
                </ul>
            </div>

            {/* Bottom Visual / Image Slot */}
            <div className="relative z-10 mt-8">
                {showImage ? (
                    <div className="overflow-hidden rounded-2xl border border-black/5 shadow-md bg-white">
                        <img
                            src={imageSrc}
                            alt={imageAlt}
                            onError={() => setImgFailed(true)}
                            className="h-56 w-full object-cover"
                        />
                    </div>
                ) : (
                    <div
                        className={`rounded-2xl border p-5 backdrop-blur-xs ${variant === "staff"
                                ? "border-white/10 bg-[#183152]/90"
                                : "border-white bg-white/80 shadow-xs"
                            }`}
                    >
                        <div className="flex items-center gap-3">
                            <div
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${variant === "staff"
                                        ? "bg-[#1D5BB8] text-white"
                                        : "bg-[#0F294A] text-white"
                                    }`}
                            >
                                <Bus className="h-5 w-5" />
                            </div>
                            <div>
                                <p className="text-sm font-bold">
                                    {variant === "staff"
                                        ? "SACCO Risk & Operations Hub"
                                        : "Trusted by Route Operators"}
                                </p>
                                <p
                                    className={`text-xs ${variant === "staff" ? "text-[#95ACD4]" : "text-slate-500"
                                        }`}
                                >
                                    {variant === "staff"
                                        ? "Authorized staff access · 2FA protected"
                                        : "Transparent savings, shares & loan tracking"}
                                </p>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </aside>
    );
}