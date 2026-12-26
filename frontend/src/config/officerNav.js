import {
    BarChart3,
    Bell,
    Briefcase,
    ClipboardList,
    Inbox,
    LayoutGrid,
    ShieldAlert,
    UserCircle2,
    Users,
    Wallet,
} from "lucide-react";

export const OFFICER_NAV_GROUPS = [
    {
        id: "dashboard",
        label: "Credit Dashboard",
        path: "/officer",
        icon: LayoutGrid,
    },
    {
        id: "queue",
        label: "Appraisal Queue",
        icon: ClipboardList,
        items: [
            {
                label: "Assigned to Me",
                path: "/officer/queue",
                badge: 7,
            },
            {
                label: "Unassigned",
                path: "/officer/queue/unassigned",
                badge: 3,
            },
        ],
    },
    {
        id: "members",
        label: "Member Search",
        path: "/officer/members",
        icon: Users,
    },
    {
        id: "active-loans",
        label: "Active Loans",
        path: "/officer/active-loans",
        icon: Wallet,
    },
    {
        id: "risk-assessments",
        label: "Risk Assessments",
        path: "/officer/risk-assessments",
        icon: ShieldAlert,
        badge: 2,
    },
    {
        id: "reports",
        label: "Reports",
        path: "/officer/reports",
        icon: BarChart3,
    },
    {
        id: "notifications",
        label: "Notifications",
        path: "/officer/notifications",
        icon: Bell,
        badge: 4,
    },
    {
        id: "profile",
        label: "Profile & Help",
        path: "/officer/profile",
        icon: UserCircle2,
    },
];

export const OFFICER_INFO = {
    name: "Daniel Kiprop",
    role: "Credit Officer · CR-014",
    initials: "DK",
    desk: "Route 105 & Kikuyu Branch",
};