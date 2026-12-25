import { useState } from "react";
import { CheckCircle2, Save, Settings } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

export default function SystemSettingsPage() {
    const [config, setConfig] = useState({
        require2fa: true,
        otpExpiryMinutes: 5,
        sessionTimeoutMinutes: 30,
        crbStaleDays: 30,
        lowRiskThreshold: 20,
        elevatedRiskThreshold: 35,
        smsReminders: true,
        autoFlagStaleInputs: true,
    });
    const [saved, setSaved] = useState(false);

    const toggle = (key) => {
        setSaved(false);
        setConfig((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const handleNumber = (e) => {
        setSaved(false);
        setConfig((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSave = (e) => {
        e.preventDefault();
        setSaved(true);
    };

    const inputClass =
        "tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white";

    return (
        <StaffLayout
            title="System Settings"
            icon={Settings}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Settings", path: "/admin/settings/profile" },
                { label: "System Settings" },
            ]}
            subtitle="Configure authentication security, SMS OTP timing, and ML risk tier thresholds"
        >
            <div className="mx-auto max-w-3xl space-y-5">
                {saved && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        System settings saved.
                    </div>
                )}

                <form onSubmit={handleSave} className="space-y-5">
                    {/* Security & Auth */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            Security &amp; Authentication
                        </h2>
                        <div className="mt-4 space-y-4">
                            <label className="flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-sm font-medium text-[#0F294A] dark:text-white">
                                        Enforce 2FA for Staff &amp; Committee
                                    </p>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Require second-factor verification on privileged sign-ins
                                    </p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.require2fa}
                                    onChange={() => toggle("require2fa")}
                                    className="h-4 w-4 accent-[#1D5BB8]"
                                />
                            </label>

                            <label className="flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-sm font-medium text-[#0F294A] dark:text-white">
                                        Automated SMS Arrears Reminders
                                    </p>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Notify members 3 days before and after due dates
                                    </p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.smsReminders}
                                    onChange={() => toggle("smsReminders")}
                                    className="h-4 w-4 accent-[#1D5BB8]"
                                />
                            </label>

                            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                                <label className="block">
                                    <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        Member SMS OTP Expiry (minutes)
                                    </span>
                                    <input
                                        type="number"
                                        min="1"
                                        max="15"
                                        name="otpExpiryMinutes"
                                        value={config.otpExpiryMinutes}
                                        onChange={handleNumber}
                                        className={inputClass}
                                    />
                                </label>
                                <label className="block">
                                    <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        Staff Session Timeout (minutes)
                                    </span>
                                    <input
                                        type="number"
                                        min="5"
                                        max="120"
                                        name="sessionTimeoutMinutes"
                                        value={config.sessionTimeoutMinutes}
                                        onChange={handleNumber}
                                        className={inputClass}
                                    />
                                </label>
                            </div>
                        </div>
                    </section>

                    {/* ML Risk Model Thresholds */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            ML Risk Model Thresholds (Utimo-PD v2.4)
                        </h2>
                        <p className="mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Controls risk-tier labels shown strictly to staff as decision support.
                        </p>
                        <div className="mt-4 space-y-4">
                            <label className="flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-sm font-medium text-[#0F294A] dark:text-white">
                                        Auto-flag Stale Input Data
                                    </p>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Display warning when CRB or payslip data exceeds freshness window
                                    </p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.autoFlagStaleInputs}
                                    onChange={() => toggle("autoFlagStaleInputs")}
                                    className="h-4 w-4 accent-[#1D5BB8]"
                                />
                            </label>

                            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
                                <label className="block">
                                    <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        Low Risk Max (%)
                                    </span>
                                    <input
                                        type="number"
                                        min="5"
                                        max="50"
                                        name="lowRiskThreshold"
                                        value={config.lowRiskThreshold}
                                        onChange={handleNumber}
                                        className={inputClass}
                                    />
                                </label>
                                <label className="block">
                                    <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        Elevated Risk Min (%)
                                    </span>
                                    <input
                                        type="number"
                                        min="20"
                                        max="90"
                                        name="elevatedRiskThreshold"
                                        value={config.elevatedRiskThreshold}
                                        onChange={handleNumber}
                                        className={inputClass}
                                    />
                                </label>
                                <label className="block">
                                    <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                        CRB Freshness (days)
                                    </span>
                                    <input
                                        type="number"
                                        min="7"
                                        max="90"
                                        name="crbStaleDays"
                                        value={config.crbStaleDays}
                                        onChange={handleNumber}
                                        className={inputClass}
                                    />
                                </label>
                            </div>
                        </div>
                    </section>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#004395]"
                        >
                            <Save className="h-4 w-4" />
                            Save Settings
                        </button>
                    </div>
                </form>
            </div>
        </StaffLayout>
    );
}