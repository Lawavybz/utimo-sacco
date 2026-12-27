import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getStoredUser, getToken } from "../api/client";
import { useToast } from "../context/ToastContext";

const ROLE_HOME_MAP = {
    ADMINISTRATOR: "/admin",
    CREDIT_OFFICER: "/officer",
    CREDIT_COMMITTEE: "/committee",
    ACCOUNTANT: "/finance",
    MEMBER: "/member",
};

function getHomePathForUser(user) {
    if (!user) return "/login";
    const roles = Array.isArray(user.roles) ? user.roles : [];
    const primaryRole = roles[0];
    if (primaryRole && ROLE_HOME_MAP[primaryRole]) {
        return ROLE_HOME_MAP[primaryRole];
    }
    return user.user_type === "STAFF" ? "/staff-login" : "/login";
}

function getDefaultLoginPath(pathname, allowedRoles) {
    const isStaffRoute =
        pathname.startsWith("/admin") ||
        pathname.startsWith("/officer") ||
        pathname.startsWith("/committee") ||
        pathname.startsWith("/finance") ||
        (Array.isArray(allowedRoles) &&
            allowedRoles.some((role) => role !== "MEMBER"));

    return isStaffRoute ? "/staff-login" : "/login";
}

export default function ProtectedRoute({
    allowedRoles = [],
    loginPath,
    children,
}) {
    const location = useLocation();
    const toast = useToast();

    const token = getToken();
    const user = getStoredUser();

    const isAuthenticated = Boolean(token && user);
    const userRoles = Array.isArray(user?.roles) ? user.roles : [];

    const hasRequiredRole =
        allowedRoles.length === 0 ||
        allowedRoles.some((role) => userRoles.includes(role));

    const targetLoginPath =
        loginPath || getDefaultLoginPath(location.pathname, allowedRoles);

    useEffect(() => {
        if (isAuthenticated && !hasRequiredRole) {
            toast.warning(
                "Access Restricted",
                "You do not have permission to open that workspace."
            );
        }
    }, [isAuthenticated, hasRequiredRole, toast]);

    // Not signed in → send to the right login page
    if (!isAuthenticated) {
        return (
            <Navigate
                to={targetLoginPath}
                state={{ from: location }}
                replace
            />
        );
    }

    // Signed in, but wrong role → send to their own portal home
    if (!hasRequiredRole) {
        return <Navigate to={getHomePathForUser(user)} replace />;
    }

    return children || <Outlet />;
}