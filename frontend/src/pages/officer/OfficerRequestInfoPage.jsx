import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Eye, Mail, Send } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const MISSING_ITEMS = [
    {
        id: "mpesa-statement",
        label: "6-Month Bank & M-Pesa Statement",
        sub: "Recent contribution & cashflow history",
    },
    {
        id: "g2-consent",
        label: "Guarantor Signed Consent Form",
        sub: "Required guarantor approval",
    },
    {
        id: "psv-insurance",
        label: "Renewed PSV Insurance Certificate",
        sub: "Valid matatu insurance cover",
    },
    {
        id: "income-verification",
        label: "Income Verification",
        sub: "Latest 3-Month Statement",
    },
];

export default function OfficerRequestInfoPage() {
    const { id = "" } = useParams();
    const navigate = useNavigate();
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [recipientName, setRecipientName] = useState("Member");
    const [recipientNo, setRecipientNo] = useState("");
    const [appRef, setAppRef] = useState(id);

    const [selected, setSelected] = useState(["g2-consent"]);
    const [message, setMessage] = useState("");
    const [sent, setSent] = useState(false);

    const fetchContext = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest(`/api/officer/applications/${encodeURIComponent(id)}`);
            const app = data?.application || {};
            const member = data?.member || {};
            const name =
                member.full_name ||
                [member.first_name, member.last_name].filter(Boolean).join(" ") ||
                app.member_name ||
                "Member";
            const number = member.member_number || app.member_number || "";
            const ref = app.application_number || id;
            const product = app.product_name || "loan";
            const firstName = name.split(" ")[0] || "Member";

            setRecipientName(name);
            setRecipientNo(number);
            setAppRef(ref);
            setMessage(
                `Dear ${firstName}, thank you for your ${product} application (${ref}). To complete our review, please upload the requested supporting documents via your Member Portal. Thank you.`
            );
        } catch (err) {
            const msg = err?.message || "Failed to load application details.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [id, toast]);

    useEffect(() => {
        fetchContext();
    }, [fetchContext]);

    const toggleItem = (itemId) => {
        setSelected((prev) =>
            prev.includes(itemId) ? prev.filter((x) => x !== itemId) : [...prev, itemId]
        );
    };

    const handleSend = async (e) => {
        e.preventDefault();
        if (!message.trim() || selected.length === 0) return;

        const chosenLabels = MISSING_ITEMS.filter((i) => selected.includes(i.id)).map(
            (i) => i.label
        );
        const fullMessage = `${message.trim()}\n\nRequested items:\n- ${chosenLabels.join(
            "\n- "
        )}`;

        setSending(true);
        setError("");
        try {
            await apiRequest(
                `/api/officer/applications/${encodeURIComponent(id)}/info-requests`,
                {
                    method: "POST",
                    body: JSON.stringify({ request_message: fullMessage }),
                }
            );
            window.dispatchEvent(new Event("utimo:officer-counts-updated"));
            toast.success("Request sent", `${recipientName} has been notified.`);
            setSent(true);
        } catch (err) {
            const msg = err?.message || "Could not send information request.";
            setError(msg);
            toast.error("Send failed", msg);
        } finally {
            setSending(false);
        }
    };

    return (
        <OfficerLayout
            title="Request More Information"
            icon={Mail}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: appRef, path: `/officer/applications/${appRef}` },
                { label: "Request Info", path: `/officer/applications/${appRef}/request-info` },
            ]}
        >
            <div className="space-y-5 max-w-4xl">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Action failed"
                        message={error}
                        onRetry={sent ? undefined : fetchContext}
                    />
                )}

                <OfficerAppTabs appId={appRef} />

                {/* Member-Facing Warning */}
                <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 dark:border-sky-900/50 bg-[#E0F2FE] dark:bg-sky-950/30 px-4 py-3 text-xs text-[#001D32] dark:text-sky-200">
                    <Eye className="h-4 w-4 shrink-0 mt-0.5 text-[#006399] dark:text-sky-400" />
                    <div>
                        <p className="font-bold">Member-Facing Communication</p>
                        <p className="mt-0.5 leading-relaxed">
                            This message is visible in the Member Portal. Do not include internal staff
                            notes, ML default scores, risk tiers, or internal risk factors.
                        </p>
                    </div>
                </div>

                {sent ? (
                    <section className="rounded-xl border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-950/30 p-6 space-y-3">
                        <div className="flex items-center gap-2 text-[#006D30] dark:text-green-400">
                            <CheckCircle2 className="h-5 w-5" />
                            <h2 className="text-sm font-bold">Request Sent to Member</h2>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                            {recipientName}
                            {recipientNo ? ` (${recipientNo})` : ""} has been notified to upload{" "}
                            <strong>{selected.length}</strong> requested item(s) for{" "}
                            <strong className="tabular-nums">{appRef}</strong>. Status updated to{" "}
                            <strong>More Info Needed</strong>.
                        </p>
                        <button
                            type="button"
                            onClick={() => navigate(`/officer/applications/${appRef}`)}
                            className="rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2 text-xs font-semibold text-white transition-colors"
                        >
                            Return to Application
                        </button>
                    </section>
                ) : (
                    <form
                        onSubmit={handleSend}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5"
                    >
                        <div>
                            <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Select Missing Fields or Documents
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {loading
                                    ? "Loading recipient..."
                                    : `Recipient: ${recipientName}${recipientNo ? ` (${recipientNo})` : ""
                                    } · Application ${appRef}`}
                            </p>
                        </div>

                        <div className="space-y-2.5">
                            {MISSING_ITEMS.map((item) => {
                                const checked = selected.includes(item.id);
                                return (
                                    <label
                                        key={item.id}
                                        className={`flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${checked
                                                ? "border-[#1D5BB8] bg-[#E6F0FA]/40 dark:bg-blue-950/25"
                                                : "border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40"
                                            }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleItem(item.id)}
                                            className="h-4 w-4 accent-[#1D5BB8]"
                                        />
                                        <span className="text-xs">
                                            <strong className="text-[#0F294A] dark:text-white">
                                                {item.label}
                                            </strong>{" "}
                                            <span className="text-slate-500 dark:text-slate-400">
                                                ({item.sub})
                                            </span>
                                        </span>
                                    </label>
                                );
                            })}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                Member-Facing Message
                            </label>
                            <textarea
                                rows={4}
                                required
                                value={message}
                                disabled={loading || sending}
                                onChange={(e) => setMessage(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                            />
                        </div>

                        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => navigate(`/officer/applications/${appRef}`)}
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={loading || sending || selected.length === 0}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] disabled:bg-slate-300 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white transition-colors"
                            >
                                <Send className="h-3.5 w-3.5" />
                                {sending ? "Sending..." : "Send Request to Member"}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </OfficerLayout>
    );
}