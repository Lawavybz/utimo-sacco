import { Landmark, ShieldCheck, Lock } from 'lucide-react'

export default function AuthBrandPanel() {
    return (
        <aside className="geo-pattern lg:w-[48%] text-white p-8 lg:p-14 flex flex-col justify-between">
            <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-white flex items-center justify-center shadow-sm">
                    <Landmark className="w-6 h-6 text-[#0F4C5C]" />
                </div>
                <div>
                    <div className="text-lg font-bold tracking-tight leading-none">Utimo Sacco</div>
                    <div className="text-xs text-white/75 mt-1">Member-Owned Cooperative Society</div>
                </div>
            </div>

            <div className="my-12 lg:my-0 max-w-md">
                <h1 className="text-3xl lg:text-4xl font-bold leading-tight tracking-tight">
                    Trusted savings and responsible credit for every member.
                </h1>
                <p className="text-sm lg:text-base text-white/80 mt-4 leading-relaxed">
                    Manage your monthly deposits, track loan applications, and access transparent cooperative financial services—all in one secure portal.
                </p>
            </div>

            <div className="pt-6 border-t border-white/15 flex flex-wrap gap-6 text-xs text-white/85">
                <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" />
                    SASRA Aligned Governance
                </div>
                <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4" />
                    Role-Based Access Control
                </div>
            </div>
        </aside>
    )
}