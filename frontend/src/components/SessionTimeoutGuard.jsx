import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
    getLoginPathForUser,
    getStoredUser,
    getToken,
    isTokenExpired,
    logoutSession,
} from "../api/client";
import { useToast } from "../context/ToastContext";

const IDLE_WARNING_MS = 13 * 60 * 1000; // 13 minutes
const IDLE_LOGOUT_MS = 15 * 60 * 1000;  // 15 minutes
const EXPIRY_CHECK_MS = 30 * 1000;      // Check JWT expiry every 30s (handles sleeping tabs)
const PUBLIC_PATHS = ["/login", "/staff-login", "/verify-otp"];

export default function SessionTimeoutGuard() {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const toast = useToast();

    const warningTimerRef = useRef(null);
    const logoutTimerRef = useRef(null);
    const checkIntervalRef = useRef(null);
    const warningToastIdRef = useRef(null);
    const handlingLogoutRef = useRef(false);

    useEffect(() => {
        const clearTimers = () => {
            if (warningTimerRef.current) {
                clearTimeout(warningTimerRef.current);
                warningTimerRef.current = null;
            }
            if (logoutTimerRef.current) {
                clearTimeout(logoutTimerRef.current);
                logoutTimerRef.current = null;
            }
            if (checkIntervalRef.current) {
                clearInterval(checkIntervalRef.current);
                checkIntervalRef.current = null;
            }
            if (warningToastIdRef.current) {
                toast.dismiss(warningToastIdRef.current);
                warningToastIdRef.current = null;
            }
        };

        const performSafeLogout = async (message, forcedRedirect = null) => {
            if (handlingLogoutRef.current) return;
            handlingLogoutRef.current = true;
            clearTimers();

            const storedUser = getStoredUser();
            const target = forcedRedirect || getLoginPathForUser(storedUser);
            const redirectTo = await logoutSession();

            toast.warning(
                "Session Expired",
                message || "You were signed out automatically due to inactivity."
            );

            navigate(target || redirectTo, { replace: true });
            setTimeout(() => {
                handlingLogoutRef.current = false;
            }, 1500);
        };

        // Handle 401 session-expired events dispatched by apiRequest()
        const handleSessionExpired = (e) => {
            const detail = e?.detail || {};
            if (PUBLIC_PATHS.includes(pathname)) return;
            performSafeLogout(
                detail.message || "Your session expired. Please sign in again.",
                detail.redirectTo || null
            );
        };

        window.addEventListener("utimo:session-expired", handleSessionExpired);

        const token = getToken();
        if (PUBLIC_PATHS.includes(pathname) || !token) {
            clearTimers();
            return () => {
                window.removeEventListener("utimo:session-expired", handleSessionExpired);
            };
        }

        // Immediately catch an already-expired token on route mount / tab wake
        if (isTokenExpired(token)) {
            performSafeLogout("Your session expired. Please sign in again.");
            return () => {
                window.removeEventListener("utimo:session-expired", handleSessionExpired);
            };
        }

        const resetTimers = () => {
            if (handlingLogoutRef.current) return;
            const currentToken = getToken();
            if (!currentToken || isTokenExpired(currentToken)) {
                performSafeLogout("Your session expired. Please sign in again.");
                return;
            }

            if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
            if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
            if (warningToastIdRef.current) {
                toast.dismiss(warningToastIdRef.current);
                warningToastIdRef.current = null;
            }

            warningTimerRef.current = setTimeout(() => {
                warningToastIdRef.current = toast.warning(
                    "Inactivity Warning",
                    "You will be signed out in 2 minutes if there is no activity."
                );
            }, IDLE_WARNING_MS);

            logoutTimerRef.current = setTimeout(() => {
                performSafeLogout("You were signed out automatically due to inactivity.");
            }, IDLE_LOGOUT_MS);
        };

        // Periodic + tab-wake JWT expiry check (prevents stale screens after laptop sleep)
        const checkExpiry = () => {
            const currentToken = getToken();
            if (!currentToken || isTokenExpired(currentToken)) {
                performSafeLogout("Your session expired. Please sign in again.");
            }
        };

        const handleVisibility = () => {
            if (document.visibilityState === "visible") {
                checkExpiry();
            }
        };

        // Cross-tab logout sync (redirect to the right portal!)
        const handleStorage = (e) => {
            if (e.key === "utimo_access_token" && !e.newValue) {
                clearTimers();
                const redirectTo = getLoginPathForUser(getStoredUser());
                navigate(redirectTo, { replace: true });
            }
        };

        const events = ["mousedown", "keydown", "scroll", "touchstart", "click"];
        events.forEach((evt) =>
            window.addEventListener(evt, resetTimers, { passive: true })
        );
        window.addEventListener("storage", handleStorage);
        document.addEventListener("visibilitychange", handleVisibility);
        checkIntervalRef.current = setInterval(checkExpiry, EXPIRY_CHECK_MS);

        resetTimers();

        return () => {
            clearTimers();
            events.forEach((evt) => window.removeEventListener(evt, resetTimers));
            window.removeEventListener("storage", handleStorage);
            document.removeEventListener("visibilitychange", handleVisibility);
            window.removeEventListener("utimo:session-expired", handleSessionExpired);
        };
    }, [pathname, navigate, toast]);

    return null;
}
