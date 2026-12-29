import { useEffect, useState } from "react";
import { Building2, CheckCircle2, Loader2, Save } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

export default function SaccoProfilePage() {
    const toast = useToast();

    const [profile, setProfile] = useState({
        name: "",
        registrationNo: "",
        paybill: "",
        phone: "",
        email: "",
        website: "",
        address: "",
        currency: "KES (KSh)",
    });
    const [meta, setMeta] = useState({ updatedBy: null, updatedAt: null });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        apiRequest("/api/admin/settings/profile")
            .then((res) => {
                if (cancelled) return;
                if (res?.profile) setProfile(res.profile);
                setMeta({
                    updatedBy: res?.updated_by || null,
                    updatedAt: res?.updated_at || null,
                });
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(err?.message || "Failed to load SACCO profile.");
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const handleChange = (e) => {
        setSaved(false);
        setError("");
        setProfile((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setSaved(false);
        setError("");
        try {
            const res = await apiRequest("/api/admin/settings/profile", {
                method: "PUT",
                body: JSON.stringify(profile),
            });
            setSaved(true);
            setMeta({
                updatedBy: res?.updated_by || "You",
                updatedAt: new Date().toISOString(),
            });
            toast.success(
                "SACCO Profile Saved",
                "Institution details updated and logged to the audit trail."
            );
        } catch (err) {
            const msg = err?.message || "Could not save SACCO profile.";
            setError(msg);
            toast.error("Save Failed", msg);
        } finally {
            setSaving(false);
        }
    };

    const inputClass =
        "h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white";
    const labelClass =
        "mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]";

    return (
        <StaffLayout
            title="SACCO Profile"
            icon={Building2}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Settings", path: "/admin/settings/profile" },
                { label: "SACCO Profile" },
            ]}
            subtitle="Manage official institution details shown on receipts, statements, and reports"
        >
            <div className="mx-auto max-w-3xl space-y-5">
                {saved && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        SACCO profile updated successfully.
                    </div>
                )}

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] sm:text-sm dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B] shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                        Loading SACCO profile...
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="block sm:col-span-2">
                                <span className={labelClass}>Registered Name</span>
                                <input
                                    required
                                    name="name"
                                    value={profile.name}
                                    onChange={handleChange}
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Registration / License No.</span>
                                <input
                                    name="registrationNo"
                                    value={profile.registrationNo}
                                    onChange={handleChange}
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>M-Pesa Paybill Number</span>
                                <input
                                    name="paybill"
                                    value={profile.paybill}
                                    onChange={handleChange}
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Official Phone</span>
                                <input
                                    name="phone"
                                    value={profile.phone}
                                    onChange={handleChange}
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Official Email</span>
                                <input
                                    type="email"
                                    name="email"
                                    value={profile.email}
                                    onChange={handleChange}
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Website</span>
                                <input
                                    name="website"
                                    value={profile.website}
                                    onChange={handleChange}
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Reporting Currency</span>
                                <input
                                    name="currency"
                                    value={profile.currency}
                                    onChange={handleChange}
                                    className={inputClass}
                                />
                            </label>
                            <label className="block sm:col-span-2">
                                <span className={labelClass}>Headquarters Address</span>
                                <input
                                    name="address"
                                    value={profile.address}
                                    onChange={handleChange}
                                    className={inputClass}
                                />
                            </label>
                        </div>

                        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs text-[#64748B] dark:text-[#95ACD4]">
                                {meta.updatedAt
                                    ? `Last updated by ${meta.updatedBy || "Administrator"} on ${new Date(
                                        meta.updatedAt
                                    ).toLocaleString("en-KE", {
                                        timeZone: "Africa/Nairobi",
                                        day: "2-digit",
                                        month: "short",
                                        year: "numeric",
                                    })}`
                                    : "Using default profile — save to persist to database."}
                            </p>
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#004395] disabled:opacity-60"
                            >
                                {saving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4" />
                                )}
                                {saving ? "Saving..." : "Save Profile"}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </StaffLayout>
    );
}