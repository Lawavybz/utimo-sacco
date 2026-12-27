import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getToken, logoutSession } from "../api/client";
import { useToast } from "../context/ToastContext";

const IDLE_WARNING_MS = 13 * 60 * 1000; // 13 minutes
const IDLE_LOGOUT_MS = 15 * 60 * 1000;  // 15 minutes
const PUBLIC_PATHS = ["/login", "/staff-login", "/verify-otp"];

export default function SessionTimeoutGuard() {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const toast = useToast();

    const warningTimerRef = useRef(null);
    const logoutTimerRef = useRef(null);
    const warningToastIdRef = useRef(null);

    const clearTimers = () => {
        if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
        if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
        if (warningToastIdRef.current) {
            toast.dismiss(warningToastIdRef.current);
            warningToastIdRef.current = null;
        }
    };

    useEffect(() => {
        if (PUBLIC_PATHS.includes(pathname) || !getToken()) {
            clearTimers();
            return;
        }

        const handleIdleLogout = async () => {
            clearTimers();
            const redirectTo = await logoutSession();
            toast.warning(
                "Session Expired",
                "You were signed out automatically due to inactivity."
            );
            navigate(redirectTo, { replace: true });
        };

        const resetTimers = () => {
            clearTimers();

            warningTimerRef.current = setTimeout(() => {
                warningToastIdRef.current = toast.warning(
                    "Inactivity Warning",
                    "You will be signed out in 2 minutes if there is no activity."
                );
            }, IDLE_WARNING_MS);

            logoutTimerRef.current = setTimeout(handleIdleLogout, IDLE_LOGOUT_MS);
        };

        // Cross-tab logout sync
        const handleStorage = (e) => {
            if (e.key === "utimo_access_token" && !e.newValue) {
                clearTimers();
                navigate("/login", { replace: true });
            }
        };

        const events = ["mousedown", "keydown", "scroll", "touchstart", "click"];
        events.forEach((evt) =>
            window.addEventListener(evt, resetTimers, { passive: true })
        );
        window.addEventListener("storage", handleStorage);

        resetTimers();

        return () => {
            clearTimers();
            events.forEach((evt) => window.removeEventListener(evt, resetTimers));
            window.removeEventListener("storage", handleStorage);
        };
    }, [pathname, navigate, toast]);

    return null;
}