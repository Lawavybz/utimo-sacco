import { useCallback, useEffect, useState } from "react";
import { Building2, Loader2, Plus, Search, Users, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

function formatSavings(amount) {
    const value = Number(amount || 0);
    if (Math.abs(value) >= 1_000_000) {
        return `KSh ${(value / 1_000_000).toFixed(1)}M`;
    }
    return `KSh ${value.toLocaleString("en-KE", {
        minimumFractionDigits: value % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    })}`;
}

function getErrorMessage(err, fallback = "Something went wrong.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (typeof err.detail === "string") return err.detail;
    if (typeof err.message === "string") return err.message;
    return fallback;
}

export default function MemberGroupsPage() {
    const [groups, setGroups] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [modalOpen, setModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");
    const [newGroup, setNewGroup] = useState({
        branch_code: "",
        branch_name: "",
        address: "",
        phone: "",
    });

    const loadGroups = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/admin/branches");
            setGroups(data.items || []);
        } catch (err) {
            setError(getErrorMessage(err, "Failed to load member groups."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadGroups();
    }, [loadGroups]);

    const filtered = groups.filter((g) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            g.branch_name.toLowerCase().includes(q) ||
            g.branch_code.toLowerCase().includes(q) ||
            (g.address || "").toLowerCase().includes(q) ||
            (g.assigned_officer || "").toLowerCase().includes(q)
        );
    });

    const handleCreate = async (e) => {
        e.preventDefault();
        setSaving(true);
        setFormError("");
        try {
            await apiRequest("/api/admin/branches", {
                method: "POST",
                body: JSON.stringify({
                    branch_name: newGroup.branch_name.trim(),
                    branch_code: newGroup.branch_code.trim() || null,
                    address: newGroup.address.trim() || null,
                    phone: newGroup.phone.trim() || null,
                }),
            });
            setNewGroup({
                branch_code: "",
                branch_name: "",
                address: "",
                phone: "",
            });
            setModalOpen(false);
            await loadGroups();
        } catch (err) {
            setFormError(getErrorMessage(err, "Failed to create member group."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <StaffLayout
            title="Member Groups"
            icon={Building2}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Members", path: "/admin/members" },
                { label: "Member Groups" },
            ]}
            subtitle="Organize SACCO members by employer, branch, or cooperative chapter"
            headerActions={
                <button
                    type="button"
                    onClick={() => {
                        setFormError("");
                        setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#004395] sm:text-sm"
                >
                    <Plus className="h-4 w-4" />
                    New Group
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search groups or county..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                    />
                </div>

                {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-5 py-14 text-sm text-[#475569] shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#1D5BB8]" />
                        Loading member groups...
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-14 text-center text-sm text-[#475569] shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A] dark:text-[#95ACD4]">
                        No member groups match your search.
                    </div>
                ) : (
                    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {filtered.map((group) => (
                            <div
                                key={group.branch_id}
                                className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-shadow hover:shadow-sm dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <span className="tabular-nums text-[11px] font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {group.branch_code}
                                        </span>
                                        <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                            {group.branch_name}
                                        </h3>
                                        <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                            {group.address || "—"}
                                        </p>
                                    </div>
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]">
                                        <Users className="h-[18px] w-[18px]" />
                                    </div>
                                </div>

                                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E3A5F]">
                                    <div>
                                        <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                            Members
                                        </p>
                                        <p className="tabular-nums text-lg font-bold text-[#0F294A] dark:text-white">
                                            {group.member_count.toLocaleString("en-KE")}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                            Total Savings
                                        </p>
                                        <p className="tabular-nums text-lg font-bold text-[#0F294A] dark:text-white">
                                            {formatSavings(group.total_savings)}
                                        </p>
                                    </div>
                                </div>

                                <p className="mt-3 text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Assigned Officer:{" "}
                                    <span className="font-medium text-[#0F294A] dark:text-white">
                                        {group.assigned_officer}
                                    </span>
                                </p>
                            </div>
                        ))}
                    </section>
                )}
            </div>

            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <form
                        onSubmit={handleCreate}
                        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Create Member Group
                            </h3>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {formError && (
                            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                                {formError}
                            </div>
                        )}

                        <div className="space-y-3.5">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Group Name *
                                </span>
                                <input
                                    required
                                    value={newGroup.branch_name}
                                    onChange={(e) =>
                                        setNewGroup((prev) => ({
                                            ...prev,
                                            branch_name: e.target.value,
                                        }))
                                    }
                                    placeholder="e.g., Mombasa Coastal Branch"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Group Code
                                </span>
                                <input
                                    value={newGroup.branch_code}
                                    onChange={(e) =>
                                        setNewGroup((prev) => ({
                                            ...prev,
                                            branch_code: e.target.value,
                                        }))
                                    }
                                    placeholder="Auto-generated if left blank (e.g., GRP-02)"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm uppercase text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    County / Address *
                                </span>
                                <input
                                    required
                                    value={newGroup.address}
                                    onChange={(e) =>
                                        setNewGroup((prev) => ({
                                            ...prev,
                                            address: e.target.value,
                                        }))
                                    }
                                    placeholder="e.g., Mombasa County"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Phone
                                </span>
                                <input
                                    value={newGroup.phone}
                                    onChange={(e) =>
                                        setNewGroup((prev) => ({
                                            ...prev,
                                            phone: e.target.value,
                                        }))
                                    }
                                    placeholder="e.g., +254 712 345 678"
                                    className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#0F294A] dark:border-white/15 dark:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {saving ? "Creating..." : "Create Group"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}