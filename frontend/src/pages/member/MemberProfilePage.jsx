import { useState } from "react";
import { Bus, CheckCircle2, FileEdit, Save, User, X } from "lucide-react";
import MemberLayout from "../../components/MemberLayout";

const LINKED_VEHICLES = [
    { plate: "KDA 482B", model: "Toyota Hiace (14-Seater)", route: "Route 105", status: "Active" },
    { plate: "KDB 910F", model: "Isuzu NQR (33-Seater)", route: "Route 105", status: "Active" },
];

export default function MemberProfilePage() {
    const [contact, setContact] = useState({
        phone: "+254 712 348 910",
        email: "grace.mwangi@utimo.co.ke",
        address: "Kasarani, Nairobi County",
    });
    const [savedMsg, setSavedMsg] = useState("");
    const [requestOpen, setRequestOpen] = useState(false);
    const [requestForm, setRequestForm] = useState({
        field: "Linked Vehicle Details",
        reason: "",
        fileName: "",
    });

    const handleSaveContact = (e) => {
        e.preventDefault();
        setSavedMsg("Your contact details have been updated.");
    };

    const handleUpdateRequest = (e) => {
        e.preventDefault();
        setSavedMsg(
            `Update request for "${requestForm.field}" submitted for staff review.`
        );
        setRequestForm({ field: "Linked Vehicle Details", reason: "", fileName: "" });
        setRequestOpen(false);
    };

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
            subtitle="View your membership record, linked vehicles, and update your contact details"
            headerActions={
                <button
                    type="button"
                    onClick={() => setRequestOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <FileEdit className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    Request an Update
                </button>
            }
        >
            <div className="mx-auto max-w-4xl space-y-5">
                {savedMsg && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        {savedMsg}
                    </div>
                )}

                {/* Membership Summary (Read-Only) */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3A5F]">
                        <div className="flex items-center gap-3.5">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0F294A] text-base font-bold text-white dark:bg-[#1D5BB8]">
                                GW
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-[#0F294A] sm:text-lg dark:text-white">
                                    Grace Wanjiku Mwangi
                                </h2>
                                <p className="tabular-nums text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Member No: UTM-01042 &middot; Joined 14 Mar 2022
                                </p>
                            </div>
                        </div>
                        <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300">
                            Active Member
                        </span>
                    </div>

                    <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3 sm:text-sm">
                        <div>
                            <dt className="text-[#475569] dark:text-[#95ACD4]">National ID</dt>
                            <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                28419304
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[#475569] dark:text-[#95ACD4]">
                                Branch / Route Group
                            </dt>
                            <dd className="font-semibold text-[#0F294A] dark:text-white">
                                Route 105 (Nairobi)
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[#475569] dark:text-[#95ACD4]">Next of Kin</dt>
                            <dd className="font-semibold text-[#0F294A] dark:text-white">
                                Joseph Mwangi (Spouse)
                            </dd>
                        </div>
                    </dl>
                </section>

                {/* Linked Vehicles */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="mb-4 flex items-center gap-2">
                        <Bus className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                        <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                            Linked Vehicles ({LINKED_VEHICLES.length})
                        </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {LINKED_VEHICLES.map((v) => (
                            <div
                                key={v.plate}
                                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-white/10 dark:bg-[#183152]"
                            >
                                <div>
                                    <p className="tabular-nums text-sm font-bold text-[#0F294A] dark:text-white">
                                        {v.plate}
                                    </p>
                                    <p className="text-xs text-[#475569] dark:text-[#C8D6EE]">
                                        {v.model}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                        {v.route}
                                    </p>
                                </div>
                                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300">
                                    {v.status}
                                </span>
                            </div>
                        ))}
                    </div>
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
                        You can update your contact details directly. Changes to identity,
                        next of kin, or vehicles require staff review.
                    </p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <label className="block">
                            <span className={labelClass}>Phone Number</span>
                            <input
                                value={contact.phone}
                                onChange={(e) => {
                                    setSavedMsg("");
                                    setContact((p) => ({ ...p, phone: e.target.value }));
                                }}
                                className={`${inputClass} tabular-nums`}
                            />
                        </label>
                        <label className="block">
                            <span className={labelClass}>Email Address</span>
                            <input
                                type="email"
                                value={contact.email}
                                onChange={(e) => {
                                    setSavedMsg("");
                                    setContact((p) => ({ ...p, email: e.target.value }));
                                }}
                                className={inputClass}
                            />
                        </label>
                        <label className="block sm:col-span-2">
                            <span className={labelClass}>Physical Address</span>
                            <input
                                value={contact.address}
                                onChange={(e) => {
                                    setSavedMsg("");
                                    setContact((p) => ({ ...p, address: e.target.value }));
                                }}
                                className={inputClass}
                            />
                        </label>
                    </div>
                    <div className="mt-5 flex justify-end">
                        <button
                            type="submit"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-medium text-white hover:bg-[#004395]"
                        >
                            <Save className="h-4 w-4" />
                            Save Contact Details
                        </button>
                    </div>
                </form>
            </div>

            {/* Request an Update Modal */}
            {requestOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleUpdateRequest}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Request a Record Update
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
                                <span className={labelClass}>Field to Update</span>
                                <select
                                    value={requestForm.field}
                                    onChange={(e) =>
                                        setRequestForm((p) => ({ ...p, field: e.target.value }))
                                    }
                                    className={inputClass}
                                >
                                    <option>Linked Vehicle Details</option>
                                    <option>Next of Kin Details</option>
                                    <option>Legal Name / National ID</option>
                                    <option>Branch / Route Group</option>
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
                            <label className="block">
                                <span className={labelClass}>
                                    Supporting Document (Optional)
                                </span>
                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png"
                                    onChange={(e) =>
                                        setRequestForm((p) => ({
                                            ...p,
                                            fileName: e.target.files?.[0]?.name || "",
                                        }))
                                    }
                                    className="block w-full text-xs text-[#475569] file:mr-3 file:rounded-lg file:border-0 file:bg-[#E6F0FA] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#002E6A] hover:file:bg-[#dbeafe] dark:text-[#C8D6EE]"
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