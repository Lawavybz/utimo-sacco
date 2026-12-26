import { Mail, Phone, ShieldCheck, UserCircle2 } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

export default function OfficerProfilePage() {
    return (
        <OfficerLayout
            title="Profile & Help"
            icon={UserCircle2}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Profile & Help", path: "/officer/profile" },
            ]}
        >
            <div className="space-y-5 max-w-3xl">
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0F294A] dark:bg-[#1D5BB8] text-lg font-bold text-white">
                                DK
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-[#0F294A] dark:text-white">
                                    Daniel Kiprop
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                    Credit Officer · Staff ID: CR-014 · Route 105 & Kikuyu Branch
                                </p>
                            </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F0FA] dark:bg-blue-950/60 px-3 py-1 text-xs font-semibold text-[#002E6A] dark:text-blue-300">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            2FA Enabled
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                            <Mail className="h-4 w-4 text-[#1D5BB8]" />
                            <span>d.kiprop@utimosacco.co.ke</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                            <Phone className="h-4 w-4 text-[#1D5BB8]" />
                            <span className="tabular-nums">+254 712 880 340</span>
                        </div>
                    </div>
                </section>

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">Need Help?</h3>
                    <p>
                        For role access changes, policy rule questions, or ML service outages, contact
                        the SACCO System Administrator at{" "}
                        <strong className="text-[#0F294A] dark:text-white">it@utimosacco.co.ke</strong>.
                    </p>
                </section>
            </div>
        </OfficerLayout>
    );
}