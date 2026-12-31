import { useNavigate } from "react-router-dom";
import {
    Activity,
    BarChart3,
    BrainCircuit,
    Database,
    History,
    LayoutDashboard,
    LogOut,
    ShieldAlert,
    X,
} from "lucide-react";

const ML_NAV_SECTIONS = [
    {
        heading: "Monitoring",
        items: [
            { id: "overview", label: "Dashboard", icon: LayoutDashboard },
            { id: "comparison", label: "Model Comparison", icon: BarChart3 },
            { id: "runs", label: "Training Runs", icon: History },
        ],
    },
    {
        heading: "Data & Scoring",
        items: [
            { id: "dataset", label: "Dataset & Features", icon: Database },
            { id: "monitor", label: "Live Scoring Monitor", icon: Activity },
        ],
    },
    {
        heading: "Governance",
        items: [
            { id: "governance", label: "Governance & Alerts", icon: ShieldAlert },
        ],
    },
];

export default function MlSidebar({
    isOpen,
    onClose,
    activeTab,
    onSelectTab,
    serviceOnline = false,
    serviceLoading = false,
    serviceUrl = "http://127.0.0.1:8001",
    counts = {},
}) {
    const navigate = useNavigate();

    const handleSelect = (id) => {
        if (onSelectTab) onSelectTab(id);
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
            onClose();
        }
    };

    const handleExitToLogin = () => {
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
            onClose();
        }
        navigate("/staff-login");
    };

    return (
        <>
            {/* Mobile Backdrop (z-40) */}
            <div
                onClick={onClose}
                aria-hidden="true"
                className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] transition-opacity duration-200 lg:hidden ${isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
                    }`}
            />

            {/* Sidebar Drawer / Rail */}
            <aside
                className={`fixed top-0 left-0 z-50 flex h-screen flex-col bg-[#0F294A] text-[#EBF1FF] transition-all duration-300 ease-in-out lg:static lg:z-30 ${isOpen
                    ? "w-68 translate-x-0"
                    : "w-68 -translate-x-full lg:w-0 lg:translate-x-0 lg:overflow-hidden"
                    }`}
            >
                {/* SECTION 1: Brand Header */}
                <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
                    <button
                        type="button"
                        onClick={() => handleSelect("overview")}
                        className="flex items-center gap-3 text-left"
                    >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1D5BB8] text-white shadow-sm">
                            <BrainCircuit className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 leading-tight">
                            <p className="truncate text-sm font-semibold text-white">
                                Utimo SACCO
                            </p>
                            <p className="truncate text-[11px] font-medium text-[#95ACD4]">
                                ML Service Console
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close sidebar"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#95ACD4] transition-colors hover:bg-[#183152] hover:text-white lg:hidden"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* SECTION 2: Scrollable Navigation */}
                <nav className="sidebar-scroll flex-1 space-y-5 overflow-y-auto px-3 py-4">
                    {ML_NAV_SECTIONS.map((section) => (
                        <div key={section.heading} className="space-y-1">
                            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#95ACD4]/80">
                                {section.heading}
                            </p>
                            {section.items.map((item) => {
                                const Icon = item.icon;
                                const isActive = activeTab === item.id;
                                const badge =
                                    item.id === "runs"
                                        ? Number(counts.runs || 0)
                                        : item.id === "monitor"
                                            ? Number(counts.assessments || 0)
                                            : item.id === "comparison"
                                                ? Number(counts.models || 0)
                                                : 0;

                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleSelect(item.id)}
                                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive
                                            ? "bg-[#E6F0FA] text-[#002E6A] shadow-xs"
                                            : "text-[#EBF1FF] hover:bg-[#183152]"
                                            }`}
                                    >
                                        <span className="flex min-w-0 items-center gap-3">
                                            <Icon
                                                className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-[#1D5BB8]" : "text-[#95ACD4]"
                                                    }`}
                                            />
                                            <span className="truncate">{item.label}</span>
                                        </span>
                                        {badge > 0 && (
                                            <span
                                                className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${isActive
                                                    ? "bg-[#1D5BB8] text-white"
                                                    : "bg-[#1D5BB8]/25 text-[#EBF1FF]"
                                                    }`}
                                            >
                                                {badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {/* SECTION 3: Service Status + Exit to Login (No Profile Icon) */}
                <div className="shrink-0 space-y-2.5 border-t border-white/10 bg-[#0B203B] p-4">
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                            <span
                                className={`h-2 w-2 shrink-0 rounded-full ${serviceLoading
                                    ? "bg-amber-400 animate-pulse"
                                    : serviceOnline
                                        ? "bg-emerald-400"
                                        : "bg-rose-400"
                                    }`}
                            />
                            <span className="truncate text-xs font-medium text-white">
                                {serviceLoading
                                    ? "Checking service…"
                                    : serviceOnline
                                        ? "Service Online"
                                        : "Service Offline"}
                            </span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-[#95ACD4]">
                            :8001
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={handleExitToLogin}
                        title={serviceUrl}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-[#EBF1FF] transition-colors hover:bg-[#BF0715]/20 hover:border-[#BF0715]/40 hover:text-[#FEE2E2]"
                    >
                        <LogOut className="h-4 w-4" />
                        <span>Exit to Staff Login</span>
                    </button>
                </div>
            </aside>
        </>
    );
}
