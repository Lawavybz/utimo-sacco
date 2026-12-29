import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, FileUp, Loader2, UserPlus, Users } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const INITIAL_FORM = {
    first_name: "",
    middle_name: "",
    last_name: "",
    national_id: "",
    phone_e164: "",
    email: "",
    branch_id: "",
};

function getErrorMessage(err, fallback = "Failed to submit membership application.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (typeof err.detail === "string") return err.detail;
    if (typeof err.message === "string") return err.message;
    return fallback;
}

export default function RegisterMemberPage() {
    const [form, setForm] = useState(INITIAL_FORM);
    const [branches, setBranches] = useState([]);
    const [nationalIdFile, setNationalIdFile] = useState(null);
    const [passportPhotoFile, setPassportPhotoFile] = useState(null);
    const [kraPinFile, setKraPinFile] = useState(null);

    const [loadingBranches, setLoadingBranches] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [submittedRef, setSubmittedRef] = useState(null);

    useEffect(() => {
        let active = true;
        apiRequest("/api/admin/branches")
            .then((data) => {
                if (!active) return;
                const list = data.items || [];
                setBranches(list);
                if (list.length > 0) {
                    setForm((prev) => ({
                        ...prev,
                        branch_id: prev.branch_id || String(list[0].branch_id),
                    }));
                }
            })
            .catch((err) => {
                if (active) setError(getErrorMessage(err, "Failed to load branches."));
            })
            .finally(() => {
                if (active) setLoadingBranches(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleReset = () => {
        setForm({
            ...INITIAL_FORM,
            branch_id: branches.length > 0 ? String(branches[0].branch_id) : "",
        });
        setNationalIdFile(null);
        setPassportPhotoFile(null);
        setKraPinFile(null);
        setError("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setSubmittedRef(null);

        if (!nationalIdFile) {
            setError("Please upload the applicant's scanned National ID.");
            return;
        }

        setSubmitting(true);
        try {
            const payload = new FormData();
            payload.append("first_name", form.first_name.trim());
            payload.append("middle_name", form.middle_name.trim());
            payload.append("last_name", form.last_name.trim());
            payload.append("national_id", form.national_id.trim());
            payload.append("phone_e164", form.phone_e164.trim());
            payload.append("email", form.email.trim());
            payload.append("branch_id", form.branch_id);
            payload.append("national_id_file", nationalIdFile);
            if (passportPhotoFile) {
                payload.append("passport_photo_file", passportPhotoFile);
            }
            if (kraPinFile) {
                payload.append("kra_pin_file", kraPinFile);
            }

            const result = await apiRequest("/api/admin/membership-applications", {
                method: "POST",
                body: payload,
            });

            const fullName = [form.first_name, form.middle_name, form.last_name]
                .filter(Boolean)
                .join(" ");
            setSubmittedRef({
                applicationNumber: result.application_number,
                name: fullName,
                email: result.email,
                docs: result.documents_uploaded,
            });
            handleReset();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSubmitting(false);
        }
    };

    const inputClass =
        "h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none transition-colors focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]";
    const fileInputClass =
        "block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F294A] file:mr-3 file:rounded-md file:border-0 file:bg-[#E6F0FA] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#002E6A] hover:file:bg-[#DCE9F9] dark:border-white/15 dark:bg-[#183152] dark:text-[#C8D6EE] dark:file:bg-[#1D5BB8] dark:file:text-white";
    const labelClass =
        "mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]";

    return (
        <StaffLayout
            title="Register Member"
            icon={UserPlus}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Members", path: "/admin/members" },
                { label: "Register Member" },
            ]}
            subtitle="Submit a new membership application with scanned KYC documents for verification"
            headerActions={
                <Link
                    to="/admin/members/applications"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white dark:hover:bg-[#1E3A5F]"
                >
                    <Users className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Applications Queue
                </Link>
            }
        >
            <div className="mx-auto max-w-4xl space-y-5">
                {submittedRef && (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-[#DCFCE7] p-4 text-sm text-[#00210A] sm:flex-row sm:items-center dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <div className="flex items-start gap-3">
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30] dark:text-emerald-400" />
                            <div>
                                <p className="font-semibold">
                                    Application submitted ({submittedRef.applicationNumber})
                                </p>
                                <p className="text-xs opacity-90">
                                    {submittedRef.name} ({submittedRef.docs} KYC doc
                                    {submittedRef.docs === 1 ? "" : "s"}) is now waiting for
                                    verification. Once approved, their Member Number and temporary
                                    PIN will be emailed to {submittedRef.email}.
                                </p>
                            </div>
                        </div>
                        <Link
                            to="/admin/members/applications"
                            className="shrink-0 rounded-lg bg-[#006D30] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
                        >
                            Review KYC
                        </Link>
                    </div>
                )}

                {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Section 1: Personal & Contact */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            1. Personal &amp; Contact Information
                        </h2>
                        <p className="mb-4 text-xs text-[#475569] dark:text-[#95ACD4]">
                            Matches the applicant&apos;s National ID. Login credentials will be
                            emailed automatically once KYC is approved.
                        </p>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <label className="block">
                                <span className={labelClass}>First Name *</span>
                                <input
                                    required
                                    name="first_name"
                                    value={form.first_name}
                                    onChange={handleChange}
                                    placeholder="e.g., Grace"
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Middle Name</span>
                                <input
                                    name="middle_name"
                                    value={form.middle_name}
                                    onChange={handleChange}
                                    placeholder="e.g., Wanjiku"
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Last Name *</span>
                                <input
                                    required
                                    name="last_name"
                                    value={form.last_name}
                                    onChange={handleChange}
                                    placeholder="e.g., Mwangi"
                                    className={inputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>National ID Number *</span>
                                <input
                                    required
                                    name="national_id"
                                    value={form.national_id}
                                    onChange={handleChange}
                                    placeholder="e.g., 28419304"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Phone Number *</span>
                                <input
                                    required
                                    name="phone_e164"
                                    value={form.phone_e164}
                                    onChange={handleChange}
                                    placeholder="+2547XXXXXXXX"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Email Address (for Login Details) *</span>
                                <input
                                    required
                                    type="email"
                                    name="email"
                                    value={form.email}
                                    onChange={handleChange}
                                    placeholder="member@example.com"
                                    className={inputClass}
                                />
                            </label>
                            <label className="block sm:col-span-3">
                                <span className={labelClass}>Member Group / Branch *</span>
                                <select
                                    required
                                    name="branch_id"
                                    value={form.branch_id}
                                    onChange={handleChange}
                                    disabled={loadingBranches}
                                    className={inputClass}
                                >
                                    {loadingBranches ? (
                                        <option value="">Loading groups...</option>
                                    ) : (
                                        branches.map((b) => (
                                            <option key={b.branch_id} value={String(b.branch_id)}>
                                                {b.branch_name} ({b.branch_code})
                                            </option>
                                        ))
                                    )}
                                </select>
                            </label>
                        </div>
                    </section>

                    {/* Section 2: Scanned KYC Documents */}
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="mb-4 flex items-center gap-2">
                            <FileUp className="h-5 w-5 text-[#1D5BB8] dark:text-[#60A5FA]" />
                            <div>
                                <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    2. Scanned KYC Documents
                                </h2>
                                <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Upload scanned copies provided by the applicant (PDF, JPG, PNG,
                                    or WebP &mdash; max 5 MB each).
                                </p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <label className="block">
                                <span className={labelClass}>National ID (Front/Back) *</span>
                                <input
                                    required
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                                    onChange={(e) => setNationalIdFile(e.target.files?.[0] || null)}
                                    className={fileInputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>Passport Photo</span>
                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                                    onChange={(e) =>
                                        setPassportPhotoFile(e.target.files?.[0] || null)
                                    }
                                    className={fileInputClass}
                                />
                            </label>
                            <label className="block">
                                <span className={labelClass}>KRA PIN / PSV Badge</span>
                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                                    onChange={(e) => setKraPinFile(e.target.files?.[0] || null)}
                                    className={fileInputClass}
                                />
                            </label>
                        </div>
                    </section>

                    <div className="flex items-center justify-end gap-3">
                        <button
                            type="button"
                            onClick={handleReset}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                        >
                            Reset Form
                        </button>
                        <button
                            type="submit"
                            disabled={submitting || loadingBranches}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {submitting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <UserPlus className="h-4 w-4" />
                            )}
                            {submitting ? "Submitting..." : "Submit Application"}
                        </button>
                    </div>
                </form>
            </div>
        </StaffLayout>
    );
}