import { useState } from "react";
import { Building2, CheckCircle2, Save } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

export default function SaccoProfilePage() {
    const [profile, setProfile] = useState({
        name: "Utimo SACCO Society Ltd",
        registrationNo: "CS/19482",
        paybill: "542100",
        phone: "+254 711 200 100",
        email: "info@utimosacco.co.ke",
        website: "https://utimosacco.co.ke",
        address: "Moi Avenue, Mombasa County, Kenya",
        currency: "KES (KSh)",
    });
    const [saved, setSaved] = useState(false);

    const handleChange = (e) => {
        setSaved(false);
        setProfile((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setSaved(true);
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

                <form
                    onSubmit={handleSubmit}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <label className="block sm:col-span-2">
                            <span className={labelClass}>Registered Name</span>
                            <input name="name" value={profile.name} onChange={handleChange} className={inputClass} />
                        </label>
                        <label className="block">
                            <span className={labelClass}>Registration / License No.</span>
                            <input name="registrationNo" value={profile.registrationNo} onChange={handleChange} className={`${inputClass} tabular-nums`} />
                        </label>
                        <label className="block">
                            <span className={labelClass}>M-Pesa Paybill Number</span>
                            <input name="paybill" value={profile.paybill} onChange={handleChange} className={`${inputClass} tabular-nums`} />
                        </label>
                        <label className="block">
                            <span className={labelClass}>Official Phone</span>
                            <input name="phone" value={profile.phone} onChange={handleChange} className={`${inputClass} tabular-nums`} />
                        </label>
                        <label className="block">
                            <span className={labelClass}>Official Email</span>
                            <input type="email" name="email" value={profile.email} onChange={handleChange} className={inputClass} />
                        </label>
                        <label className="block">
                            <span className={labelClass}>Website</span>
                            <input name="website" value={profile.website} onChange={handleChange} className={inputClass} />
                        </label>
                        <label className="block">
                            <span className={labelClass}>Reporting Currency</span>
                            <input name="currency" value={profile.currency} onChange={handleChange} className={inputClass} />
                        </label>
                        <label className="block sm:col-span-2">
                            <span className={labelClass}>Headquarters Address</span>
                            <input name="address" value={profile.address} onChange={handleChange} className={inputClass} />
                        </label>
                    </div>

                    <div className="mt-6 flex justify-end">
                        <button
                            type="submit"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#004395]"
                        >
                            <Save className="h-4 w-4" />
                            Save Profile
                        </button>
                    </div>
                </form>
            </div>
        </StaffLayout>
    );
}