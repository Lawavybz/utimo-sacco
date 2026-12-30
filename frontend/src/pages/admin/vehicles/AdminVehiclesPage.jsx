import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Bus,
    Plus,
    RefreshCw,
    Search,
    Users,
    Route,
    Coins,
    CalendarCheck2,
    Wrench,
    Unlink,
    UserPlus,
    CheckCircle2,
    AlertTriangle,
    X,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const TABS = [
    { id: "vehicles", label: "Vehicles & Owners", icon: Bus },
    { id: "rates", label: "Contribution Rates", icon: Coins },
    { id: "routes", label: "Routes", icon: Route },
    { id: "dues", label: "Daily Dues & Waivers", icon: CalendarCheck2 },
];

const VEHICLE_STATUSES = [
    "ACTIVE",
    "UNDER_REPAIR",
    "OFF_ROAD",
    "SUSPENDED",
    "SOLD",
    "INACTIVE",
];

const STATUS_BADGE = {
    ACTIVE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    UNDER_REPAIR: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    OFF_ROAD: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    SUSPENDED: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
    SOLD: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    INACTIVE: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    PAID: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    PARTIALLY_PAID: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    DUE: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    WAIVED: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
    EXEMPT: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
};

const WAIVER_REASONS = [
    { value: "GARAGE_REPAIR", label: "Garage / Mechanical Repair" },
    { value: "ACCIDENT", label: "Accident / Insurance Claim" },
    { value: "INSPECTION", label: "NTSA / Official Inspection" },
    { value: "OTHER", label: "Other Approved Reason" },
];

const RELATIONSHIP_TYPES = ["OWNER", "DRIVER", "CONDUCTOR", "OTHER"];

function fmtKES(v) {
    const n = Number(v || 0);
    return `KSh ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function todayISO() {
    return new Date().toISOString().slice(0, 10);
}

export default function AdminVehiclesPage() {
    const toast = useToast();
    const [activeTab, setActiveTab] = useState("vehicles");
    const [loading, setLoading] = useState(false);

    const [vehicles, setVehicles] = useState([]);
    const [routes, setRoutes] = useState([]);
    const [rates, setRates] = useState([]);
    const [dues, setDues] = useState([]);

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [dueDate, setDueDate] = useState(todayISO());

    // Modals / forms
    const [showAddVehicle, setShowAddVehicle] = useState(false);
    const [vehForm, setVehForm] = useState({
        registration_number: "",
        make: "Toyota",
        model: "Hiace",
        seating_capacity: 14,
        route_id: "",
        insurance_expires_on: "",
        operating_permit_expires_on: "",
        status: "ACTIVE",
    });

    const [linkTarget, setLinkTarget] = useState(null);
    const [linkForm, setLinkForm] = useState({
        member_number: "",
        relationship_type: "OWNER",
        is_primary: true,
        valid_from: todayISO(),
        notes: "",
    });

    const [showAddRoute, setShowAddRoute] = useState(false);
    const [routeForm, setRouteForm] = useState({
        route_code: "",
        route_name: "",
        start_point: "",
        end_point: "",
    });

    const [showAddRate, setShowAddRate] = useState(false);
    const [rateForm, setRateForm] = useState({
        route_id: "",
        seating_capacity: 14,
        amount_per_day: "",
        valid_from: todayISO(),
        valid_to: "",
    });

    const [waiveTarget, setWaiveTarget] = useState(null);
    const [waiveForm, setWaiveForm] = useState({
        due_date: todayISO(),
        status: "WAIVED",
        waiver_reason: "GARAGE_REPAIR",
        waiver_note: "",
    });

    const [submitting, setSubmitting] = useState(false);

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const [rRes, rtRes, vRes, dRes] = await Promise.all([
                apiRequest("/api/admin/routes"),
                apiRequest("/api/admin/vehicles/rates"),
                apiRequest(
                    `/api/admin/vehicles${
                        statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ""
                    }`
                ),
                apiRequest(`/api/admin/vehicles/dues?due_date=${encodeURIComponent(dueDate)}`),
            ]);
            setRoutes(rRes?.items || []);
            setRates(rtRes?.items || []);
            setVehicles(vRes?.items || []);
            setDues(dRes?.items || []);
        } catch (err) {
            toast.error("Failed to load fleet data", err.message || "Please try again.");
        } finally {
            setLoading(false);
        }
    }, [statusFilter, dueDate, toast]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const filteredVehicles = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return vehicles;
        return vehicles.filter((v) => {
            const ownerText = (v.linked_members || [])
                .map((m) => `${m.member_number} ${m.full_name} ${m.relationship_type}`)
                .join(" ")
                .toLowerCase();
            return (
                (v.registration_number || "").toLowerCase().includes(q) ||
                (v.make || "").toLowerCase().includes(q) ||
                (v.model || "").toLowerCase().includes(q) ||
                (v.route_name || "").toLowerCase().includes(q) ||
                ownerText.includes(q)
            );
        });
    }, [vehicles, search]);

    const handleCreateVehicle = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            await apiRequest("/api/admin/vehicles", {
                method: "POST",
                body: JSON.stringify({
                    ...vehForm,
                    seating_capacity: Number(vehForm.seating_capacity),
                    route_id: vehForm.route_id ? Number(vehForm.route_id) : null,
                    insurance_expires_on: vehForm.insurance_expires_on || null,
                    operating_permit_expires_on: vehForm.operating_permit_expires_on || null,
                }),
            });
            toast.success("Vehicle registered", `${vehForm.registration_number.toUpperCase()} added to fleet.`);
            setShowAddVehicle(false);
            setVehForm({
                registration_number: "",
                make: "Toyota",
                model: "Hiace",
                seating_capacity: 14,
                route_id: "",
                insurance_expires_on: "",
                operating_permit_expires_on: "",
                status: "ACTIVE",
            });
            loadAll();
        } catch (err) {
            toast.error("Could not register vehicle", err.message || "Check the fields and try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleUpdateStatus = async (vehicleId, newStatus) => {
        try {
            await apiRequest(`/api/admin/vehicles/${vehicleId}`, {
                method: "PATCH",
                body: JSON.stringify({ status: newStatus }),
            });
            toast.success("Status updated", `Vehicle marked as ${newStatus.replace("_", " ")}.`);
            loadAll();
        } catch (err) {
            toast.error("Status update failed", err.message || "Please try again.");
        }
    };

    const handleLinkMember = async (e) => {
        e.preventDefault();
        if (!linkTarget) return;
        setSubmitting(true);
        try {
            await apiRequest(`/api/admin/vehicles/${linkTarget.vehicle_id}/members`, {
                method: "POST",
                body: JSON.stringify({
                    member_number: linkForm.member_number.trim().toUpperCase(),
                    relationship_type: linkForm.relationship_type,
                    is_primary: Boolean(linkForm.is_primary),
                    valid_from: linkForm.valid_from || todayISO(),
                    notes: linkForm.notes || null,
                }),
            });
            toast.success(
                "Member linked",
                `${linkForm.member_number.toUpperCase()} linked as ${linkForm.relationship_type} on ${linkTarget.registration_number}.`
            );
            setLinkTarget(null);
            setLinkForm({
                member_number: "",
                relationship_type: "OWNER",
                is_primary: true,
                valid_from: todayISO(),
                notes: "",
            });
            loadAll();
        } catch (err) {
            toast.error("Link failed", err.message || "Verify the member number and try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleUnlinkMember = async (vehicleId, roleId, label) => {
        try {
            await apiRequest(`/api/admin/vehicles/${vehicleId}/members/${roleId}`, {
                method: "DELETE",
            });
            toast.success("Member unlinked", `Ended link for ${label}.`);
            loadAll();
        } catch (err) {
            toast.error("Unlink failed", err.message || "Please try again.");
        }
    };

    const handleCreateRoute = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            await apiRequest("/api/admin/routes", {
                method: "POST",
                body: JSON.stringify({
                    route_code: routeForm.route_code.trim().toUpperCase(),
                    route_name: routeForm.route_name.trim(),
                    start_point: routeForm.start_point.trim() || null,
                    end_point: routeForm.end_point.trim() || null,
                }),
            });
            toast.success("Route created", `${routeForm.route_code.toUpperCase()} added.`);
            setShowAddRoute(false);
            setRouteForm({ route_code: "", route_name: "", start_point: "", end_point: "" });
            loadAll();
        } catch (err) {
            toast.error("Route creation failed", err.message || "Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateRate = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            await apiRequest("/api/admin/vehicles/rates", {
                method: "POST",
                body: JSON.stringify({
                    route_id: rateForm.route_id ? Number(rateForm.route_id) : null,
                    seating_capacity: Number(rateForm.seating_capacity),
                    amount_per_day: Number(rateForm.amount_per_day),
                    valid_from: rateForm.valid_from || todayISO(),
                    valid_to: rateForm.valid_to || null,
                }),
            });
            toast.success("Rate saved", `Daily rate of ${fmtKES(rateForm.amount_per_day)} activated.`);
            setShowAddRate(false);
            setRateForm({
                route_id: "",
                seating_capacity: 14,
                amount_per_day: "",
                valid_from: todayISO(),
                valid_to: "",
            });
            loadAll();
        } catch (err) {
            toast.error("Rate save failed", err.message || "Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleWaiveDue = async (e) => {
        e.preventDefault();
        if (!waiveTarget) return;
        setSubmitting(true);
        try {
            await apiRequest("/api/admin/vehicles/dues/waive", {
                method: "POST",
                body: JSON.stringify({
                    vehicle_id: waiveTarget.vehicle_id,
                    due_date: waiveForm.due_date || dueDate,
                    status: waiveForm.status,
                    waiver_reason: waiveForm.waiver_reason,
                    waiver_note: waiveForm.waiver_note || null,
                }),
            });
            toast.success(
                "Daily due waived",
                `${waiveTarget.registration_number} marked ${waiveForm.status} for ${waiveForm.due_date}.`
            );
            setWaiveTarget(null);
            setWaiveForm({
                due_date: dueDate,
                status: "WAIVED",
                waiver_reason: "GARAGE_REPAIR",
                waiver_note: "",
            });
            loadAll();
        } catch (err) {
            toast.error("Waiver failed", err.message || "Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const activeVehiclesCount = vehicles.filter((v) => v.status === "ACTIVE").length;
    const unlinkedCount = vehicles.filter(
        (v) => !(v.linked_members || []).some((m) => m.relationship_type === "OWNER")
    ).length;

    return (
        <StaffLayout title="Fleet & Vehicles">
            <div className="space-y-5">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Dashboard &rsaquo; Fleet &amp; Vehicles
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                            Register matatus, link owners/crew, configure daily rates &amp; routes, and waive garage days. Daily contributions are posted by Finance using plate number only.
                        </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            onClick={loadAll}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                        {activeTab === "vehicles" && (
                            <button
                                onClick={() => setShowAddVehicle(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1D5BB8] text-white hover:bg-[#164A96]"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Register Vehicle
                            </button>
                        )}
                        {activeTab === "rates" && (
                            <button
                                onClick={() => setShowAddRate(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1D5BB8] text-white hover:bg-[#164A96]"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Set Daily Rate
                            </button>
                        )}
                        {activeTab === "routes" && (
                            <button
                                onClick={() => setShowAddRoute(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1D5BB8] text-white hover:bg-[#164A96]"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Add Route
                            </button>
                        )}
                    </div>
                </div>

                {/* KPI strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
                        <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                            Registered Vehicles
                        </p>
                        <p className="text-2xl font-bold text-[#0F294A] dark:text-white tabular-nums mt-1">
                            {vehicles.length}
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
                        <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                            Active on Road
                        </p>
                        <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                            {activeVehiclesCount}
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
                        <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                            Missing Owner Link
                        </p>
                        <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                            {unlinkedCount}
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
                        <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                            Active Routes / Rates
                        </p>
                        <p className="text-2xl font-bold text-[#1D5BB8] dark:text-blue-400 tabular-nums mt-1">
                            {routes.length} / {rates.length}
                        </p>
                    </div>
                </div>

                {/* Role separation notice */}
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-[#E6F0FA] dark:bg-blue-950/30 px-4 py-2.5 flex items-center gap-2.5 text-xs text-[#0F294A] dark:text-blue-200">
                    <CheckCircle2 className="w-4 h-4 text-[#1D5BB8] shrink-0" />
                    <span>
                        <strong>Separation of duties:</strong> Admin manages vehicles, owners, routes, rates, and garage waivers here. To protect member privacy, daily vehicle contributions are recorded exclusively by <strong>Finance</strong> using the plate number only.
                    </span>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
                    {TABS.map((t) => {
                        const Icon = t.icon;
                        const active = activeTab === t.id;
                        return (
                            <button
                                key={t.id}
                                onClick={() => setActiveTab(t.id)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                                    active
                                        ? "bg-[#0F294A] text-white"
                                        : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {/* TAB 1: Vehicles & Owners */}
                {activeTab === "vehicles" && (
                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row gap-3">
                            <div className="relative flex-1">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search plate number, make, route, or owner..."
                                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/30"
                                />
                            </div>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                            >
                                <option value="">All Statuses</option>
                                {VEHICLE_STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                        {s.replace("_", " ")}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 uppercase text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                                        <tr>
                                            <th className="px-4 py-3">Plate &amp; Vehicle</th>
                                            <th className="px-4 py-3">Route &amp; Rate</th>
                                            <th className="px-4 py-3">Linked Owners / Crew</th>
                                            <th className="px-4 py-3">Status</th>
                                            <th className="px-4 py-3 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                                        {filteredVehicles.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                                                    No vehicles found. Click &ldquo;Register Vehicle&rdquo; to add one.
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredVehicles.map((v) => (
                                                <tr key={v.vehicle_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/30">
                                                    <td className="px-4 py-3 align-top">
                                                        <div className="font-bold text-[#0F294A] dark:text-white">
                                                            {v.registration_number}
                                                        </div>
                                                        <div className="text-slate-500 dark:text-slate-400">
                                                            {[v.make, v.model].filter(Boolean).join(" ") || "Matatu"} &middot;{" "}
                                                            {v.seating_capacity}-seater
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <div className="font-medium text-slate-700 dark:text-slate-200">
                                                            {v.route_code ? `${v.route_code} — ${v.route_name}` : "Unassigned"}
                                                        </div>
                                                        <div className="text-slate-500 tabular-nums">
                                                            Daily rate:{" "}
                                                            {v.daily_rate > 0 ? (
                                                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                                                    {fmtKES(v.daily_rate)}
                                                                </span>
                                                            ) : (
                                                                <span className="text-amber-600 inline-flex items-center gap-1">
                                                                    <AlertTriangle className="w-3 h-3" /> Not set (KSh 0)
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        {(v.linked_members || []).length === 0 ? (
                                                            <span className="text-amber-600 text-[11px] font-medium">
                                                                No owner linked
                                                            </span>
                                                        ) : (
                                                            <div className="space-y-1">
                                                                {v.linked_members.map((m) => (
                                                                    <div
                                                                        key={m.member_vehicle_role_id}
                                                                        className="inline-flex items-center gap-1.5 mr-2 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[11px]"
                                                                    >
                                                                        <Users className="w-3 h-3 text-[#1D5BB8]" />
                                                                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                                                                            {m.full_name}
                                                                        </span>
                                                                        <span className="text-slate-500">
                                                                            ({m.member_number} &middot; {m.relationship_type})
                                                                        </span>
                                                                        <button
                                                                            title="Unlink member"
                                                                            onClick={() =>
                                                                                handleUnlinkMember(
                                                                                    v.vehicle_id,
                                                                                    m.member_vehicle_role_id,
                                                                                    m.full_name
                                                                                )
                                                                            }
                                                                            className="text-rose-500 hover:text-rose-700 ml-0.5"
                                                                        >
                                                                            <Unlink className="w-3 h-3" />
                                                                        </button>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <select
                                                            value={v.status}
                                                            onChange={(e) => handleUpdateStatus(v.vehicle_id, e.target.value)}
                                                            className={`text-[11px] font-semibold px-2 py-1 rounded-md border-0 cursor-pointer ${
                                                                STATUS_BADGE[v.status] || "bg-slate-100 text-slate-700"
                                                            }`}
                                                        >
                                                            {VEHICLE_STATUSES.map((s) => (
                                                                <option key={s} value={s}>
                                                                    {s.replace("_", " ")}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                    <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                onClick={() => {
                                                                    setLinkTarget(v);
                                                                    setLinkForm({
                                                                        member_number: "",
                                                                        relationship_type: "OWNER",
                                                                        is_primary: true,
                                                                        valid_from: todayISO(),
                                                                        notes: "",
                                                                    });
                                                                }}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E6F0FA] text-[#1D5BB8] hover:bg-blue-100 font-semibold text-[11px]"
                                                            >
                                                                <UserPlus className="w-3 h-3" />
                                                                Link Member
                                                            </button>
                                                            <button
                                                                onClick={() => {
                                                                    setWaiveTarget(v);
                                                                    setWaiveForm({
                                                                        due_date: dueDate,
                                                                        status: "WAIVED",
                                                                        waiver_reason: "GARAGE_REPAIR",
                                                                        waiver_note: "",
                                                                    });
                                                                }}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 font-semibold text-[11px]"
                                                            >
                                                                <Wrench className="w-3 h-3" />
                                                                Waive Day
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 2: Contribution Rates */}
                {activeTab === "rates" && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 uppercase text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                                    <tr>
                                        <th className="px-4 py-3">Route</th>
                                        <th className="px-4 py-3">Seating Capacity</th>
                                        <th className="px-4 py-3">Daily Amount</th>
                                        <th className="px-4 py-3">Valid From</th>
                                        <th className="px-4 py-3">Valid To</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                                    {rates.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                                                No daily contribution rates configured yet. Click &ldquo;Set Daily Rate&rdquo; so vehicles stop showing KSh 0.
                                            </td>
                                        </tr>
                                    ) : (
                                        rates.map((r) => (
                                            <tr key={r.contribution_rate_id}>
                                                <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                                                    {r.route_code ? `${r.route_code} — ${r.route_name}` : "All Routes (Default)"}
                                                </td>
                                                <td className="px-4 py-3 tabular-nums">{r.seating_capacity}-seater</td>
                                                <td className="px-4 py-3 font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                                    {fmtKES(r.amount_per_day)}
                                                </td>
                                                <td className="px-4 py-3 tabular-nums">{r.valid_from}</td>
                                                <td className="px-4 py-3 tabular-nums">{r.valid_to || "Active (Open)"}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 3: Routes */}
                {activeTab === "routes" && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 uppercase text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                                    <tr>
                                        <th className="px-4 py-3">Code</th>
                                        <th className="px-4 py-3">Route Name</th>
                                        <th className="px-4 py-3">Corridor</th>
                                        <th className="px-4 py-3">Vehicles</th>
                                        <th className="px-4 py-3">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                                    {routes.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                                                No routes found. Click &ldquo;Add Route&rdquo; to create one.
                                            </td>
                                        </tr>
                                    ) : (
                                        routes.map((rt) => (
                                            <tr key={rt.route_id}>
                                                <td className="px-4 py-3 font-bold text-[#0F294A] dark:text-white">
                                                    {rt.route_code}
                                                </td>
                                                <td className="px-4 py-3 text-slate-800 dark:text-slate-100">
                                                    {rt.route_name}
                                                </td>
                                                <td className="px-4 py-3 text-slate-500">
                                                    {[rt.start_point, rt.end_point].filter(Boolean).join(" → ") || "—"}
                                                </td>
                                                <td className="px-4 py-3 tabular-nums">{rt.vehicle_count ?? 0}</td>
                                                <td className="px-4 py-3">
                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                                                        {rt.is_active ? "Active" : "Inactive"}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 4: Daily Dues & Waivers */}
                {activeTab === "dues" && (
                    <div className="space-y-3">
                        <div className="flex items-center gap-3">
                            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                Viewing date:
                            </label>
                            <input
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 uppercase text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                                        <tr>
                                            <th className="px-4 py-3">Vehicle</th>
                                            <th className="px-4 py-3">Owner</th>
                                            <th className="px-4 py-3">Expected</th>
                                            <th className="px-4 py-3">Paid</th>
                                            <th className="px-4 py-3">Status</th>
                                            <th className="px-4 py-3">Waiver Reason</th>
                                            <th className="px-4 py-3 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                                        {dues.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                                                    No daily due records logged for {dueDate} yet. Waive a garage day from the Vehicles tab or wait for Finance to post contributions.
                                                </td>
                                            </tr>
                                        ) : (
                                            dues.map((d) => (
                                                <tr key={d.vehicle_daily_due_id}>
                                                    <td className="px-4 py-3 font-bold text-[#0F294A] dark:text-white">
                                                        {d.registration_number}
                                                    </td>
                                                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                                        {d.owner_name || "—"}
                                                    </td>
                                                    <td className="px-4 py-3 tabular-nums">{fmtKES(d.amount_due)}</td>
                                                    <td className="px-4 py-3 tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                                                        {fmtKES(d.amount_paid)}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span
                                                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                                STATUS_BADGE[d.status] || "bg-slate-100 text-slate-700"
                                                            }`}
                                                        >
                                                            {d.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-slate-500">
                                                        {d.waiver_reason
                                                            ? `${d.waiver_reason.replace("_", " ")}${d.waiver_note ? ` — ${d.waiver_note}` : ""}`
                                                            : "—"}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <button
                                                            onClick={() => {
                                                                setWaiveTarget({
                                                                    vehicle_id: d.vehicle_id,
                                                                    registration_number: d.registration_number,
                                                                });
                                                                setWaiveForm({
                                                                    due_date: d.due_date || dueDate,
                                                                    status: "WAIVED",
                                                                    waiver_reason: "GARAGE_REPAIR",
                                                                    waiver_note: "",
                                                                });
                                                            }}
                                                            className="text-[11px] font-semibold text-amber-700 hover:underline"
                                                        >
                                                            Waive / Update
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal: Register Vehicle */}
            {showAddVehicle && (
                <Modal title="Register New Vehicle" onClose={() => setShowAddVehicle(false)}>
                    <form onSubmit={handleCreateVehicle} className="space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Plate Number *">
                                <input
                                    required
                                    value={vehForm.registration_number}
                                    onChange={(e) => setVehForm({ ...vehForm, registration_number: e.target.value })}
                                    placeholder="e.g. KDC 214M"
                                    className="input-cls uppercase"
                                />
                            </Field>
                            <Field label="Seating Capacity *">
                                <input
                                    type="number"
                                    min={1}
                                    max={100}
                                    required
                                    value={vehForm.seating_capacity}
                                    onChange={(e) => setVehForm({ ...vehForm, seating_capacity: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Make">
                                <input
                                    value={vehForm.make}
                                    onChange={(e) => setVehForm({ ...vehForm, make: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                            <Field label="Model">
                                <input
                                    value={vehForm.model}
                                    onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Route">
                                <select
                                    value={vehForm.route_id}
                                    onChange={(e) => setVehForm({ ...vehForm, route_id: e.target.value })}
                                    className="input-cls"
                                >
                                    <option value="">Select route...</option>
                                    {routes.map((r) => (
                                        <option key={r.route_id} value={r.route_id}>
                                            {r.route_code} — {r.route_name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Status">
                                <select
                                    value={vehForm.status}
                                    onChange={(e) => setVehForm({ ...vehForm, status: e.target.value })}
                                    className="input-cls"
                                >
                                    {VEHICLE_STATUSES.map((s) => (
                                        <option key={s} value={s}>
                                            {s.replace("_", " ")}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Insurance Expiry">
                                <input
                                    type="date"
                                    value={vehForm.insurance_expires_on}
                                    onChange={(e) => setVehForm({ ...vehForm, insurance_expires_on: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                            <Field label="Permit Expiry">
                                <input
                                    type="date"
                                    value={vehForm.operating_permit_expires_on}
                                    onChange={(e) => setVehForm({ ...vehForm, operating_permit_expires_on: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setShowAddVehicle(false)} className="btn-secondary">
                                Cancel
                            </button>
                            <button type="submit" disabled={submitting} className="btn-primary">
                                {submitting ? "Saving..." : "Register Vehicle"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Modal: Link Member */}
            {linkTarget && (
                <Modal
                    title={`Link Member to ${linkTarget.registration_number}`}
                    onClose={() => setLinkTarget(null)}
                >
                    <form onSubmit={handleLinkMember} className="space-y-3 text-xs">
                        <Field label="Member Number *">
                            <input
                                required
                                value={linkForm.member_number}
                                onChange={(e) => setLinkForm({ ...linkForm, member_number: e.target.value })}
                                placeholder="e.g. UTM-01042"
                                className="input-cls uppercase"
                            />
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Role / Relationship *">
                                <select
                                    value={linkForm.relationship_type}
                                    onChange={(e) => setLinkForm({ ...linkForm, relationship_type: e.target.value })}
                                    className="input-cls"
                                >
                                    {RELATIONSHIP_TYPES.map((t) => (
                                        <option key={t} value={t}>
                                            {t}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Effective From">
                                <input
                                    type="date"
                                    value={linkForm.valid_from}
                                    onChange={(e) => setLinkForm({ ...linkForm, valid_from: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
                            <input
                                type="checkbox"
                                checked={linkForm.is_primary}
                                onChange={(e) => setLinkForm({ ...linkForm, is_primary: e.target.checked })}
                            />
                            Primary link for this vehicle
                        </label>
                        <Field label="Notes">
                            <textarea
                                rows={2}
                                value={linkForm.notes}
                                onChange={(e) => setLinkForm({ ...linkForm, notes: e.target.value })}
                                placeholder="Optional ownership / assignment note"
                                className="input-cls"
                            />
                        </Field>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setLinkTarget(null)} className="btn-secondary">
                                Cancel
                            </button>
                            <button type="submit" disabled={submitting} className="btn-primary">
                                {submitting ? "Linking..." : "Link Member"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Modal: Add Route */}
            {showAddRoute && (
                <Modal title="Add Matatu Route" onClose={() => setShowAddRoute(false)}>
                    <form onSubmit={handleCreateRoute} className="space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Route Code *">
                                <input
                                    required
                                    value={routeForm.route_code}
                                    onChange={(e) => setRouteForm({ ...routeForm, route_code: e.target.value })}
                                    placeholder="e.g. RT-105"
                                    className="input-cls uppercase"
                                />
                            </Field>
                            <Field label="Route Name *">
                                <input
                                    required
                                    value={routeForm.route_name}
                                    onChange={(e) => setRouteForm({ ...routeForm, route_name: e.target.value })}
                                    placeholder="e.g. Route 105 (CBD - Bamburi)"
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Start Point">
                                <input
                                    value={routeForm.start_point}
                                    onChange={(e) => setRouteForm({ ...routeForm, start_point: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                            <Field label="End Point">
                                <input
                                    value={routeForm.end_point}
                                    onChange={(e) => setRouteForm({ ...routeForm, end_point: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setShowAddRoute(false)} className="btn-secondary">
                                Cancel
                            </button>
                            <button type="submit" disabled={submitting} className="btn-primary">
                                {submitting ? "Saving..." : "Save Route"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Modal: Set Daily Rate */}
            {showAddRate && (
                <Modal title="Set Daily Contribution Rate" onClose={() => setShowAddRate(false)}>
                    <form onSubmit={handleCreateRate} className="space-y-3 text-xs">
                        <Field label="Route (leave blank for all-route default)">
                            <select
                                value={rateForm.route_id}
                                onChange={(e) => setRateForm({ ...rateForm, route_id: e.target.value })}
                                className="input-cls"
                            >
                                <option value="">All Routes (Default)</option>
                                {routes.map((r) => (
                                    <option key={r.route_id} value={r.route_id}>
                                        {r.route_code} — {r.route_name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Seating Capacity *">
                                <input
                                    type="number"
                                    min={1}
                                    required
                                    value={rateForm.seating_capacity}
                                    onChange={(e) => setRateForm({ ...rateForm, seating_capacity: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                            <Field label="Daily Amount (KSh) *">
                                <input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    required
                                    value={rateForm.amount_per_day}
                                    onChange={(e) => setRateForm({ ...rateForm, amount_per_day: e.target.value })}
                                    placeholder="e.g. 500"
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Valid From *">
                                <input
                                    type="date"
                                    required
                                    value={rateForm.valid_from}
                                    onChange={(e) => setRateForm({ ...rateForm, valid_from: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                            <Field label="Valid To (optional)">
                                <input
                                    type="date"
                                    value={rateForm.valid_to}
                                    onChange={(e) => setRateForm({ ...rateForm, valid_to: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setShowAddRate(false)} className="btn-secondary">
                                Cancel
                            </button>
                            <button type="submit" disabled={submitting} className="btn-primary">
                                {submitting ? "Saving..." : "Save Rate"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Modal: Waive Garage Day */}
            {waiveTarget && (
                <Modal
                    title={`Waive Daily Due — ${waiveTarget.registration_number}`}
                    onClose={() => setWaiveTarget(null)}
                >
                    <form onSubmit={handleWaiveDue} className="space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Date *">
                                <input
                                    type="date"
                                    required
                                    value={waiveForm.due_date}
                                    onChange={(e) => setWaiveForm({ ...waiveForm, due_date: e.target.value })}
                                    className="input-cls"
                                />
                            </Field>
                            <Field label="Decision *">
                                <select
                                    value={waiveForm.status}
                                    onChange={(e) => setWaiveForm({ ...waiveForm, status: e.target.value })}
                                    className="input-cls"
                                >
                                    <option value="WAIVED">WAIVED</option>
                                    <option value="EXEMPT">EXEMPT</option>
                                </select>
                            </Field>
                        </div>
                        <Field label="Reason *">
                            <select
                                value={waiveForm.waiver_reason}
                                onChange={(e) => setWaiveForm({ ...waiveForm, waiver_reason: e.target.value })}
                                className="input-cls"
                            >
                                {WAIVER_REASONS.map((w) => (
                                    <option key={w.value} value={w.value}>
                                        {w.label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Notes (optional)">
                            <textarea
                                rows={2}
                                value={waiveForm.waiver_note}
                                onChange={(e) => setWaiveForm({ ...waiveForm, waiver_note: e.target.value })}
                                placeholder="e.g. Gearbox repair at Kongowea garage"
                                className="input-cls"
                            />
                        </Field>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setWaiveTarget(null)} className="btn-secondary">
                                Cancel
                            </button>
                            <button type="submit" disabled={submitting} className="btn-primary">
                                {submitting ? "Saving..." : "Apply Waiver"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            <style>{`
                .input-cls { width: 100%; padding: 0.5rem 0.65rem; border-radius: 0.5rem; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; font-size: 0.75rem; }
                .dark .input-cls { border-color: #334155; background: #0f172a; color: #f1f5f9; }
                .btn-primary { padding: 0.5rem 0.9rem; border-radius: 0.5rem; background: #1D5BB8; color: #fff; font-weight: 600; font-size: 0.75rem; }
                .btn-primary:hover { background: #164A96; }
                .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
                .btn-secondary { padding: 0.5rem 0.9rem; border-radius: 0.5rem; border: 1px solid #cbd5e1; background: #fff; color: #334155; font-weight: 500; font-size: 0.75rem; }
                .dark .btn-secondary { border-color: #334155; background: #1e293b; color: #e2e8f0; }
            `}</style>
        </StaffLayout>
    );
}

function Modal({ title, onClose, children }) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
                    <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">{title}</h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="p-5">{children}</div>
            </div>
        </div>
    );
}

function Field({ label, children }) {
    return (
        <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {label}
            </label>
            {children}
        </div>
    );
}
