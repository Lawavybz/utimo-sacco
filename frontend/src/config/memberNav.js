import {
    Bell,
    FileText,
    HelpCircle,
    Home,
    Landmark,
    PiggyBank,
    User,
} from "lucide-react";

export const MEMBER_NAV_GROUPS = [
    { id: "home", label: "Member Home", icon: Home, path: "/member" },
    { id: "profile", label: "My Profile", icon: User, path: "/member/profile" },
    {
        id: "savings",
        label: "My Savings & Shares",
        icon: PiggyBank,
        path: "/member/savings",
    },
    {
        id: "loans",
        label: "My Loans",
        icon: Landmark,
        items: [
            { label: "Apply for a Loan", path: "/member/loans/apply" },
            { label: "My Applications", path: "/member/loans/applications", badge: 1 },
            { label: "Active Loans", path: "/member/loans/active" },
            { label: "Requests", path: "/member/loans/requests" },
        ],
    },
    {
        id: "statements",
        label: "Statements",
        icon: FileText,
        path: "/member/statements",
    },
    {
        id: "notices",
        label: "Notices",
        icon: Bell,
        path: "/member/notices",
        badge: 2,
    },
    {
        id: "help",
        label: "Help & Support",
        icon: HelpCircle,
        path: "/member/help",
    },
];

export const MEMBER_BOTTOM_NAV = [
    { label: "Home", icon: Home, path: "/member" },
    { label: "Savings", icon: PiggyBank, path: "/member/savings" },
    { label: "Loans", icon: Landmark, path: "/member/loans/active" },
    { label: "Statements", icon: FileText, path: "/member/statements" },
    { label: "Notices", icon: Bell, path: "/member/notices" },
];