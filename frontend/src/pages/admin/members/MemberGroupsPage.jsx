import { useState } from "react";
import { Building2, Plus, Search, Users, X } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const INITIAL_GROUPS = [
    {
        id: "GRP-01",
        name: "Nairobi Teachers",
        region: "Nairobi County",
        members: 312,
        savings: 42600000,
        officer: "Samuel Kiprop",
    },
    {
        id: "GRP-02",
        name: "Kisumu Traders",
        region: "Kisumu County",
        members: 245,
        savings: 28450000,
        officer: "Mercy Akinyi",
    },
    {
        id: "GRP-03",
        name: "Mombasa Coastal",
        region: "Mombasa County",
        members: 218,
        savings: 24900000,
        officer: "Beatrice Njeri",
    },
    {
        id: "GRP-04",
        name: "Kiambu Agribusiness",
        region: "Kiambu County",
        members: 194,
        savings: 19800000,
        officer: "Samuel Kiprop",
    },
    {
        id: "GRP-05",
        name: "Eldoret Dairy",
        region: "Uasin Gishu County",
        members: 165,
        savings: 15200000,
        officer: "Mercy Akinyi",
    },
    {
        id: "GRP-06",
        name: "Machakos Civil",
        region: "Machakos County",
        members: 150,
        savings: 11900000,
        officer: "Beatrice Njeri",
    },
];

export default function MemberGroupsPage() {
    const [groups, setGroups] = useState(INITIAL_GROUPS);
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    const [newGroup, setNewGroup] = useState({ name: "", region: "", officer: "" });

    const filtered = groups.filter(
        (g) =>
            g.name.toLowerCase().includes(search.trim().toLowerCase()) ||
            g.region.toLowerCase().includes(search.trim().toLowerCase())
    );

    const handleCreate = (e) => {
        e.preventDefault();
        const created = {
            id: `GRP-0${groups.length + 1}`,
            name: newGroup.name,
            region: newGroup.region,
            officer: newGroup.officer || "Beatrice Njeri",
            members: 0,
            savings: 0,
        };
        setGroups((prev) => [created, ...prev]);
        setNewGroup({ name: "", region: "", officer: "" });
        setModalOpen(false);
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
                    onClick={() => setModalOpen(true)}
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

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((group) => (
                        <div
                            key={group.id}
                            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-shadow hover:shadow-sm dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <span className="tabular-nums text-[11px] font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                        {group.id}
                                    </span>
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        {group.name}
                                    </h3>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        {group.region}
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
                                        {group.members}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                        Total Savings
                                    </p>
                                    <p className="tabular-nums text-lg font-bold text-[#0F294A] dark:text-white">
                                        KSh {(group.savings / 1_000_000).toFixed(1)}M
                                    </p>
                                </div>
                            </div>

                            <p className="mt-3 text-xs text-[#475569] dark:text-[#95ACD4]">
                                Assigned Officer:{" "}
                                <span className="font-medium text-[#0F294A] dark:text-white">
                                    {group.officer}
                                </span>
                            </p>
                        </div>
                    ))}
                </section>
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

                        <div className="space-y-3.5">
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Group Name *
                                </span>
                                <input
                                    required
                                    value={newGroup.name}
                                    onChange={(e) =>
                                        setNewGroup((prev) => ({ ...prev, name: e.target.value }))
                                    }
                                    placeholder="e.g., Nakuru Health Workers"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    County / Branch *
                                </span>
                                <input
                                    required
                                    value={newGroup.region}
                                    onChange={(e) =>
                                        setNewGroup((prev) => ({ ...prev, region: e.target.value }))
                                    }
                                    placeholder="e.g., Nakuru County"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                    Assigned Officer
                                </span>
                                <input
                                    value={newGroup.officer}
                                    onChange={(e) =>
                                        setNewGroup((prev) => ({ ...prev, officer: e.target.value }))
                                    }
                                    placeholder="e.g., Samuel Kiprop"
                                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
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
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                Create Group
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </StaffLayout>
    );
}