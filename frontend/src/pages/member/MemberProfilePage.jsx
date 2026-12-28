import { useEffect, useState } from "react";
import { Bus, FileEdit, Loader2, Save, ShieldCheck, User, X } from "lucide-react";
import MemberLayout from "../../components/MemberLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatKES(amount) {
    return `KSh ${Number(amount || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
}

function formatDate(dateStr) {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function humanize(val) {
    if (!val) return "—";
    return String(val)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getInitials(name) {
    if (!name) return "MB";
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function MemberProfilePage() {
    const toast = useToast();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [contact, setContact] = useState({ phone_e164: "", email: "" });

    const [requestOpen, setRequestOpen] = useState(false);
    const [requestForm, setRequestForm] = useState({
        field: "Linked Vehicle Fleet",
        reason: "",
    });

    const loadProfile = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/members/me/profile");
            setProfile(data);
            setContact({
                phone_e164: data.member?.phone_e164 || "",
                email: data.member?.email || "",
            });
        } catch (err) {
            setError(err.message || "Could not load your profile.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProfile();
    }, []);

    const handleSaveContact = async (e) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setError("");
        try {
            const res = await apiRequest("/api/members/me/contact", {
                method: "PATCH",
                body: JSON.stringify({
                    phone_e164: contact.phone_e164.trim(),
                    email: contact.email.trim(),
                }),
            });
            setProfile((prev) => (prev ? { ...prev, member: res.member } : prev));
            toast.success("Contact Updated", res.message || "Your contact details were saved.");
        } catch (err) {
            setError(err.message || "Failed to update contact details.");
            toast.error("Update Failed", err.message || "Could not save contact details.");
        } finally {
            setSaving(false);
        }
    };

    const handleUpdateRequest = (e) => {
        e.preventDefault();
        toast.info(
            "Use Support Requests",
            `To update "${requestForm.field}", please submit a Profile Update ticket under Help & Support once that endpoint is enabled.`
        );
        setRequestForm({ field: "Linked Vehicle Fleet", reason: "" });
        setRequestOpen(false);
    };

    const member = profile?.member;
    const vehicles = profile?.vehicles || [];
    const documents = profile?.documents || [];

    const inputClass =
        "h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white";
    const labelClass =
        "mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]";

    return (
        <MemberLayout
            title="My Profile"
            icon={User}
            breadcrumbs={[
                { label: "Home", path: "/member" },
                { label: "My Profile" },
            ]}
            subtitle="View your membership record, linked vehicle fleet, documents, and update your contact details"
            headerActions={
                <button
                    type="button"
                    onClick={() => setRequestOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <FileEdit className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    Request Protected Change
                </button>
            }
        >
            <div className="mx-auto max-w-4xl space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Profile Error"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {loading && !member ? (
                    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-8 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <Loader2 className="h-6 w-6 animate-spin text-[#1D5BB8]" />
                        <p className="mt-2 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Loading your profile from MySQL...
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Membership Summary (Read-Only) */}
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3A5F]">
                                <div className="flex items-center gap-3.5">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0F294A] text-base font-bold text-white dark:bg-[#1D5BB8]">
                                        {getInitials(member?.full_name)}
                                    </div>
                                    <div>
                                        <h2 className="text-base font-bold text-[#0F294A] sm:text-lg dark:text-white">
                                            {member?.full_name || "Member"}
                                        </h2>
                                        <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                            Member No: {member?.member_number} &middot; Joined {formatDate(member?.joined_on)}
                                        </p>
                                    </div>
                                </div>
                                <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#006D30] dark:bg-emerald-950/70 dark:text-emerald-300">
                                    {humanize(member?.status)} Member
                                </span>
                            </div>

                            <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3 sm:text-sm">
                                <div>
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">National ID (Last 4)</dt>
                                    <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                        {member?.national_id_last4 ? `••••${member.national_id_last4}` : "—"}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">Branch</dt>
                                    <dd className="font-semibold text-[#0F294A] dark:text-white">
                                        {member?.branch?.branch_name || "—"}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-[#475569] dark:text-[#95ACD4]">Occupation Type</dt>
                                    <dd className="font-semibold text-[#0F294A] dark:text-white">
                                        {humanize(member?.occupation_type)}
                                    </dd>
                                </div>
                            </dl>
                        </section>

                        {/* Linked Vehicle Fleet */}
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="mb-4 flex items-center gap-2">
                                <Bus className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Linked Vehicle Fleet ({vehicles.length})
                                </h3>
                            </div>

                            {vehicles.length === 0 ? (
                                <p className="rounded-lg bg-[#F8FAFC] p-4 text-xs text-[#475569] dark:bg-[#183152] dark:text-[#95ACD4]">
                                    No vehicles linked to your membership yet.
                                </p>
                            ) : (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    {vehicles.map((v) => (
                                        <div
                                            key={v.vehicle_id}
                                            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-white/10 dark:bg-[#183152]"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <p className="tabular-nums text-sm font-bold text-[#0F294A] dark:text-white">
                                                        {v.registration_number}
                                                        {v.is_primary ? " · Primary" : ""}
                                                    </p>
                                                    <p className="text-xs text-[#475569] dark:text-[#C8D6EE]">
                                                        {[v.make, v.model].filter(Boolean).join(" ") || "Matatu"} ({v.seating_capacity}-seater)
                                                    </p>
                                                    <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                        Role: {humanize(v.relationship_type)} · {v.route?.route_name || "No route assigned"}
                                                    </p>
                                                </div>
                                                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:bg-emerald-950/70 dark:text-emerald-300">
                                                    {humanize(v.status)}
                                                </span>
                                            </div>
                                            <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-2.5 text-[11px] dark:border-white/10">
                                                <div>
                                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Daily Rate</dt>
                                                    <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                                        {formatKES(v.daily_rate)}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Insurance Expiry</dt>
                                                    <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                                        {formatDate(v.insurance_expires_on)}
                                                    </dd>
                                                </div>
                                                <div className="col-span-2">
                                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Operating Permit Expiry</dt>
                                                    <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                                        {formatDate(v.operating_permit_expires_on)}
                                                    </dd>
                                                </div>
                                            </dl>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* Member Documents */}
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="mb-3 flex items-center gap-2">
                                <ShieldCheck className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Submitted Documents ({documents.length})
                                </h3>
                            </div>
                            {documents.length === 0 ? (
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    No member documents uploaded yet.
                                </p>
                            ) : (
                                <ul className="divide-y divide-[#E2E8F0] text-xs dark:divide-[#1E3A5F]">
                                    {documents.map((doc) => (
                                        <li
                                            key={doc.member_document_id}
                                            className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                                        >
                                            <div>
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {humanize(doc.document_type)} — {doc.original_filename}
                                                </p>
                                                <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                    Uploaded {formatDate(doc.uploaded_at)}
                                                    {doc.expires_on ? ` · Expires ${formatDate(doc.expires_on)}` : ""}
                                                </p>
                                            </div>
                                            <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#006399] dark:bg-sky-950/70 dark:text-sky-300">
                                                {humanize(doc.verification_status)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        {/* Editable Contact Fields */}
                        <form
                            onSubmit={handleSaveContact}
                            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                        >
                            <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Contact Details
                            </h3>
                            <p className="mb-4 text-xs text-[#475569] dark:text-[#95ACD4]">
                                You can update your phone number and email address directly. Changes to legal name, National ID, or vehicles require staff review.
                            </p>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <label className="block">
                                    <span className={labelClass}>Phone Number (E.164)</span>
                                    <input
                                        value={contact.phone_e164}
                                        onChange={(e) =>
                                            setContact((p) => ({ ...p, phone_e164: e.target.value }))
                                        }
                                        placeholder="+2547..."
                                        className={`${inputClass} tabular-nums`}
                                    />
                                </label>
                                <label className="block">
                                    <span className={labelClass}>Email Address</span>
                                    <input
                                        type="email"
                                        value={contact.email}
                                        onChange={(e) =>
                                            setContact((p) => ({ ...p, email: e.target.value }))
                                        }
                                        placeholder="you@example.com"
                                        className={inputClass}
                                    />
                                </label>
                            </div>
                            <div className="mt-5 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-medium text-white hover:bg-[#004395] disabled:opacity-50"
                                >
                                    {saving ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Save className="h-4 w-4" />
                                    )}
                                    {saving ? "Saving..." : "Save Contact Details"}
                                </button>
                            </div>
                        </form>
                    </>
                )}
            </div>

            {/* Request Protected Change Modal */}
            {requestOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleUpdateRequest}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Request a Protected Change
                            </h3>
                            <button
                                type="button"
                                onClick={() => setRequestOpen(false)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="space-y-3.5">
                            <label className="block">
                                <span className={labelClass}>Protected Field</span>
                                <select
                                    value={requestForm.field}
                                    onChange={(e) =>
                                        setRequestForm((p) => ({ ...p, field: e.target.value }))
                                    }
                                    className={inputClass}
                                >
                                    <option>Linked Vehicle Fleet</option>
                                    <option>Legal Name / National ID</option>
                                    <option>Branch Assignment</option>
                                    <option>Occupation Type</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className={labelClass}>Reason &amp; New Details *</span>
                                <textarea
                                    required
                                    rows={3}
                                    value={requestForm.reason}
                                    onChange={(e) =>
                                        setRequestForm((p) => ({ ...p, reason: e.target.value }))
                                    }
                                    placeholder="Describe the change you need..."
                                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRequestOpen(false)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                Submit Request
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </MemberLayout>
    );
}