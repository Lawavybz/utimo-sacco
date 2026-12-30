import {
    LayoutDashboard,
    PlusCircle,
    ArrowUpFromLine,
    CreditCard,
    Banknote,
    ListOrdered,
    RotateCcw,
    Landmark,
    BookOpen,
    Building2,
    CheckSquare,
    BarChart3,
    Bell,
    UserCircle,
    Percent,
    Car,
} from "lucide-react";

export const FINANCE_INFO = {
    name: "Mercy Akinyi",
    role: "SACCO Accountant · FIN-008",
    initials: "MA",
    email: "m.akinyi@utimosacco.co.ke",
    staffId: "FIN-008",
};

export const financeNavGroups = [
    {
        id: "main",
        label: null,
        items: [
            {
                label: "Finance Dashboard",
                path: "/finance",
                icon: LayoutDashboard,
                end: true,
            },
        ],
    },
    {
        id: "transactions",
        label: "Transactions",
        items: [
            {
                label: "Record Contribution",
                path: "/finance/transactions/contribution",
                icon: PlusCircle,
            },
            {
                label: "Vehicle Contribution",
                path: "/finance/transactions/vehicle-contribution",
                icon: Car,
            },
            {
                label: "Record Withdrawal",
                path: "/finance/transactions/withdrawal",
                icon: ArrowUpFromLine,
            },
            {
                label: "Record Loan Repayment",
                path: "/finance/transactions/repayment",
                icon: CreditCard,
            },
            {
                label: "Loan Disbursements",
                path: "/finance/disbursements",
                icon: Banknote,
            },
            {
                label: "Transaction History",
                path: "/finance/transactions/history",
                icon: ListOrdered,
                badge: 4,
                badgeTone: "amber",
            },
            {
                label: "Reversals & Adjustments",
                path: "/finance/transactions/reversals",
                icon: RotateCcw,
            },
        ],
    },
    {
        id: "cash-bank",
        label: "Cash & Bank",
        items: [
            {
                label: "Accounts & Balances",
                path: "/finance/cash-bank",
                icon: Landmark,
                end: true,
            },
            {
                label: "Cash Book",
                path: "/finance/cash-bank/cash-book",
                icon: BookOpen,
            },
            {
                label: "Bank Activity",
                path: "/finance/cash-bank/bank-activity",
                icon: Building2,
            },
            {
                label: "Reconciliation",
                path: "/finance/reconciliation",
                icon: CheckSquare,
                badge: 2,
                badgeTone: "red",
            },
            {
                label: "Dividends",
                path: "/finance/dividends",
                icon: Percent,
            },
        ],
    },
    {
        id: "other",
        label: null,
        items: [
            {
                label: "Reports",
                path: "/finance/reports",
                icon: BarChart3,
            },
            {
                label: "Notifications",
                path: "/finance/notifications",
                icon: Bell,
                badge: 3,
                badgeTone: "blue",
            },
            {
                label: "Profile & Help",
                path: "/finance/profile",
                icon: UserCircle,
            },
        ],
    },
];