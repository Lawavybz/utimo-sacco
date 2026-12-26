import {
    BarChart3,
    Bell,
    Gavel,
    History,
    LayoutGrid,
    UserCircle2,
} from "lucide-react";

export const COMMITTEE_NAV_GROUPS = [
    {
        id: "dashboard",
        label: "Committee Dashboard",
        path: "/committee",
        icon: LayoutGrid,
    },
    {
        id: "queue",
        label: "Decision Queue",
        icon: Gavel,
        items: [
            {
                label: "Awaiting Review",
                path: "/committee/queue",
                badge: 4,
            },
            {
                label: "Returned for Clarification",
                path: "/committee/queue/returned",
                badge: 1,
            },
        ],
    },
    {
        id: "history",
        label: "Decision History",
        path: "/committee/history",
        icon: History,
    },
    {
        id: "reports",
        label: "Reports",
        path: "/committee/reports",
        icon: BarChart3,
    },
    {
        id: "notifications",
        label: "Notifications",
        path: "/committee/notifications",
        badge: 3,
        icon: Bell,
    },
    {
        id: "profile",
        label: "Profile & Help",
        path: "/committee/profile",
        icon: UserCircle2,
    },
];

export const COMMITTEE_INFO = {
    name: "Margaret Muthoni",
    role: "Committee Member · CC-003",
    initials: "MM",
};