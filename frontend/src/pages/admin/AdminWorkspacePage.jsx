import { useMemo, useState } from 'react'
import { UserPlus, X, Pencil, Check, Shield } from 'lucide-react'
import StaffLayout from '../../components/StaffLayout'

const INITIAL_USERS = [
    {
        user_id: 1,
        full_name: 'David Kipchoge',
        email: 'david.kipchoge@utimosacco.co.ke',
        role: 'Admin',
        is_active: true,
    },
    {
        user_id: 2,
        full_name: 'Grace Muthoni',
        email: 'grace.muthoni@utimosacco.co.ke',
        role: 'Credit_Officer',
        is_active: true,
    },
    {
        user_id: 3,
        full_name: 'Dr. Esther Nyambura',
        email: 'esther.nyambura@utimosacco.co.ke',
        role: 'Committee',
        is_active: true,
    },
    {
        user_id: 4,
        full_name: 'Samuel Kariuki',
        email: 'samuel.kariuki@utimosacco.co.ke',
        role: 'Accountant',
        is_active: true,
    },
]

const INITIAL_PRODUCTS = [
    {
        product_id: 1,
        product_name: 'Development Loan',
        interest_rate: 12.0,
        max_savings_multiplier: 3.0,
        max_tenor_months: 36,
    },
    {
        product_id: 2,
        product_name: 'Emergency Loan',
        interest_rate: 14.0,
        max_savings_multiplier: 2.0,
        max_tenor_months: 12,
    },
    {
        product_id: 3,
        product_name: 'Education Loan',
        interest_rate: 10.5,
        max_savings_multiplier: 2.5,
        max_tenor_months: 24,
    },
]

const INITIAL_LOGS = [
    {
        log_id: 101,
        timestamp: '2026-12-23 09:15',
        actor: 'David Kipchoge',
        role: 'Admin',
        action: 'Updated max_savings_multiplier to 3.0x',
        entity_name: 'loan_products',
        entity_id: 1,
    },
    {
        log_id: 102,
        timestamp: '2026-12-23 08:42',
        actor: 'David Kipchoge',
        role: 'Admin',
        action: 'Created staff account (Credit_Officer)',
        entity_name: 'staff_users',
        entity_id: 2,
    },
    {
        log_id: 103,
        timestamp: '2026-12-22 16:10',
        actor: 'Grace Muthoni',
        role: 'Credit_Officer',
        action: 'Ran ML risk appraisal (P=0.642, High)',
        entity_name: 'risk_assessments',
        entity_id: 418,
    },
]

const ROLE_STYLES = {
    Admin: 'bg-[#F1F5F9] text-[#1E293B]',
    Credit_Officer: 'bg-[#EAF2F6] text-[#0F4C5C]',
    Committee: 'bg-[#EFF6FF] text-[#1D4ED8]',
    Accountant: 'bg-[#F0FDF4] text-[#047857]',
}

const ROLE_LABELS = {
    Admin: 'Administrator',
    Credit_Officer: 'Credit / Loans Officer',
    Committee: 'Credit Committee',
    Accountant: 'Accountant / Finance',
}

function nowStamp() {
    const d = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function AdminWorkspacePage() {
    const [activeTab, setActiveTab] = useState('users')
    const [search, setSearch] = useState('')

    const [users, setUsers] = useState(INITIAL_USERS)
    const [products, setProducts] = useState(INITIAL_PRODUCTS)
    const [logs, setLogs] = useState(INITIAL_LOGS)

    // Add Staff Modal state
    const [showAddModal, setShowAddModal] = useState(false)
    const [newUser, setNewUser] = useState({ full_name: '', email: '', role: 'Credit_Officer' })
    const [formError, setFormError] = useState('')

    // Inline Edit Loan Product state
    const [editingId, setEditingId] = useState(null)
    const [editDraft, setEditDraft] = useState({})

    const addLog = (action, entity_name, entity_id) => {
        setLogs((prev) => [
            {
                log_id: Date.now(),
                timestamp: nowStamp(),
                actor: 'David Kipchoge',
                role: 'Admin',
                action,
                entity_name,
                entity_id,
            },
            ...prev,
        ])
    }

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return users
        return users.filter(
            (u) =>
                u.full_name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                ROLE_LABELS[u.role].toLowerCase().includes(q)
        )
    }, [users, search])

    const filteredLogs = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return logs
        return logs.filter(
            (l) =>
                l.actor.toLowerCase().includes(q) ||
                l.action.toLowerCase().includes(q) ||
                l.entity_name.toLowerCase().includes(q)
        )
    }, [logs, search])

    const handleAddUser = (e) => {
        e.preventDefault()
        if (!newUser.full_name.trim() || !newUser.email.includes('@')) {
            setFormError('Enter a valid full name and work email.')
            return
        }
        const nextId = Math.max(...users.map((u) => u.user_id), 0) + 1
        setUsers((prev) => [
            ...prev,
            {
                user_id: nextId,
                full_name: newUser.full_name.trim(),
                email: newUser.email.trim().toLowerCase(),
                role: newUser.role,
                is_active: true,
            },
        ])
        addLog(`Created staff account (${newUser.role})`, 'staff_users', nextId)
        setNewUser({ full_name: '', email: '', role: 'Credit_Officer' })
        setFormError('')
        setShowAddModal(false)
    }

    const toggleUserStatus = (user) => {
        const nextActive = !user.is_active
        setUsers((prev) =>
            prev.map((u) => (u.user_id === user.user_id ? { ...u, is_active: nextActive } : u))
        )
        addLog(
            `${nextActive ? 'Activated' : 'Deactivated'} ${user.full_name}`,
            'staff_users',
            user.user_id
        )
    }

    const startEditProduct = (p) => {
        setEditingId(p.product_id)
        setEditDraft({
            interest_rate: p.interest_rate,
            max_savings_multiplier: p.max_savings_multiplier,
            max_tenor_months: p.max_tenor_months,
        })
    }

    const saveProduct = (p) => {
        const updated = {
            ...p,
            interest_rate: Number(editDraft.interest_rate),
            max_savings_multiplier: Number(editDraft.max_savings_multiplier),
            max_tenor_months: Number(editDraft.max_tenor_months),
        }
        setProducts((prev) => prev.map((item) => (item.product_id === p.product_id ? updated : item)))
        addLog(
            `Updated ${p.product_name} policy (${updated.interest_rate}%, ${updated.max_savings_multiplier}x, ${updated.max_tenor_months}m)`,
            'loan_products',
            p.product_id
        )
        setEditingId(null)
    }

    const tabs = [
        { id: 'users', label: 'Staff Users & Roles' },
        { id: 'products', label: 'Loan Products Policy' },
        { id: 'logs', label: 'System Audit Logs' },
    ]

    return (
        <StaffLayout
            title="Admin Settings & Loan Products"
            breadcrumbs={[
                { label: 'Dashboard', to: '/admin/dashboard' },
                { label: 'Admin Settings & Loan Products' },
            ]}
            searchValue={search}
            onSearchChange={setSearch}
        >
            {/* Tab Bar */}
            <div className="border-b border-[#E2E8F0] flex gap-6 mb-6">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`pb-3 text-sm font-semibold border-b-2 transition cursor-pointer ${activeTab === tab.id
                            ? 'border-[#0F4C5C] text-[#0F4C5C]'
                            : 'border-transparent text-[#64748B] hover:text-[#1E293B]'
                            }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* TAB 1: STAFF USERS & RBAC */}
            {activeTab === 'users' && (
                <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
                    <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0]">
                        <div>
                            <h2 className="text-base font-semibold text-[#1E293B]">
                                Staff Users & Role-Based Access Control
                            </h2>
                            <p className="text-xs text-[#64748B] mt-0.5">
                                Manage staff permissions across Credit, Committee, Finance, and Admin roles.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowAddModal(true)}
                            className="px-4 py-2 rounded-lg bg-[#0F4C5C] hover:bg-[#176B7D] text-white text-sm font-semibold flex items-center gap-2 transition cursor-pointer"
                        >
                            <UserPlus className="w-4 h-4" />
                            Add Staff User
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-[#F8FAFC] text-[#64748B] text-xs uppercase tracking-wider">
                                <tr>
                                    <th className="text-left px-6 py-3 font-semibold">Staff Name</th>
                                    <th className="text-left px-6 py-3 font-semibold">Email</th>
                                    <th className="text-left px-6 py-3 font-semibold">Assigned Role</th>
                                    <th className="text-left px-6 py-3 font-semibold">Status</th>
                                    <th className="text-right px-6 py-3 font-semibold">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0]">
                                {filteredUsers.map((u) => (
                                    <tr key={u.user_id} className="hover:bg-[#F8FAFC] transition">
                                        <td className="px-6 py-4 font-semibold text-[#1E293B]">{u.full_name}</td>
                                        <td className="px-6 py-4 text-[#64748B]">{u.email}</td>
                                        <td className="px-6 py-4">
                                            <span
                                                className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${ROLE_STYLES[u.role]}`}
                                            >
                                                {ROLE_LABELS[u.role]}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span
                                                className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${u.is_active
                                                    ? 'bg-[#ECFDF5] text-[#047857]'
                                                    : 'bg-[#FEF2F2] text-[#B91C1C]'
                                                    }`}
                                            >
                                                {u.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <button
                                                type="button"
                                                onClick={() => toggleUserStatus(u)}
                                                className="text-xs font-semibold text-[#0F4C5C] hover:underline cursor-pointer"
                                            >
                                                {u.is_active ? 'Deactivate' : 'Activate'}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* TAB 2: LOAN PRODUCTS POLICY */}
            {activeTab === 'products' && (
                <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {products.map((p) => {
                        const isEditing = editingId === p.product_id
                        return (
                            <div
                                key={p.product_id}
                                className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2 mb-4">
                                        <div>
                                            <h3 className="text-base font-semibold text-[#1E293B]">{p.product_name}</h3>
                                            <p className="text-xs text-[#64748B]">Policy ID: LP-0{p.product_id}</p>
                                        </div>
                                        {isEditing ? (
                                            <button
                                                type="button"
                                                onClick={() => saveProduct(p)}
                                                className="p-1.5 rounded-lg bg-[#0F4C5C] text-white hover:bg-[#176B7D] cursor-pointer"
                                                title="Save policy"
                                            >
                                                <Check className="w-4 h-4" />
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => startEditProduct(p)}
                                                className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                                                title="Edit policy"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="space-y-3 text-sm">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[#64748B]">Interest Rate (p.a.)</span>
                                            {isEditing ? (
                                                <input
                                                    type="number"
                                                    step="0.5"
                                                    value={editDraft.interest_rate}
                                                    onChange={(e) =>
                                                        setEditDraft((d) => ({ ...d, interest_rate: e.target.value }))
                                                    }
                                                    className="w-20 px-2 py-1 text-right rounded border border-[#0F4C5C] text-sm tabular-nums"
                                                />
                                            ) : (
                                                <span className="font-semibold tabular-nums">{p.interest_rate}%</span>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <span className="text-[#64748B]">Max Savings Cap</span>
                                            {isEditing ? (
                                                <input
                                                    type="number"
                                                    step="0.5"
                                                    value={editDraft.max_savings_multiplier}
                                                    onChange={(e) =>
                                                        setEditDraft((d) => ({ ...d, max_savings_multiplier: e.target.value }))
                                                    }
                                                    className="w-20 px-2 py-1 text-right rounded border border-[#0F4C5C] text-sm tabular-nums"
                                                />
                                            ) : (
                                                <span className="font-semibold tabular-nums">
                                                    {p.max_savings_multiplier}× savings
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <span className="text-[#64748B]">Max Tenor</span>
                                            {isEditing ? (
                                                <input
                                                    type="number"
                                                    value={editDraft.max_tenor_months}
                                                    onChange={(e) =>
                                                        setEditDraft((d) => ({ ...d, max_tenor_months: e.target.value }))
                                                    }
                                                    className="w-20 px-2 py-1 text-right rounded border border-[#0F4C5C] text-sm tabular-nums"
                                                />
                                            ) : (
                                                <span className="font-semibold tabular-nums">{p.max_tenor_months} months</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center gap-1.5 text-[11px] text-[#64748B]">
                                    <Shield className="w-3.5 h-3.5 text-[#0F4C5C]" />
                                    Used automatically by the ML Hybrid Policy Layer
                                </div>
                            </div>
                        )
                    })}
                </section>
            )}

            {/* TAB 3: SYSTEM AUDIT LOGS */}
            {activeTab === 'logs' && (
                <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
                    <div className="px-6 py-5 border-b border-[#E2E8F0]">
                        <h2 className="text-base font-semibold text-[#1E293B]">System Audit Logs</h2>
                        <p className="text-xs text-[#64748B] mt-0.5">
                            Immutable trail of staff management, policy updates, and ML risk assessments.
                        </p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-[#F8FAFC] text-[#64748B] text-xs uppercase tracking-wider">
                                <tr>
                                    <th className="text-left px-6 py-3 font-semibold">Timestamp</th>
                                    <th className="text-left px-6 py-3 font-semibold">Actor</th>
                                    <th className="text-left px-6 py-3 font-semibold">Action</th>
                                    <th className="text-left px-6 py-3 font-semibold">Entity</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0]">
                                {filteredLogs.map((log) => (
                                    <tr key={log.log_id} className="hover:bg-[#F8FAFC] transition">
                                        <td className="px-6 py-3.5 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                                            {log.timestamp}
                                        </td>
                                        <td className="px-6 py-3.5">
                                            <span className="font-semibold text-[#1E293B]">{log.actor}</span>
                                            <span className="block text-xs text-[#64748B]">{log.role}</span>
                                        </td>
                                        <td className="px-6 py-3.5 text-[#1E293B]">{log.action}</td>
                                        <td className="px-6 py-3.5 font-mono text-xs text-[#0F4C5C]">
                                            {log.entity_name} #{log.entity_id}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* ADD STAFF USER MODAL */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xl w-full max-w-md p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-base font-bold text-[#1E293B]">Add New Staff User</h3>
                            <button
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                className="text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {formError && (
                            <div className="mb-3 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs">
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleAddUser} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-[#1E293B] mb-1">Full Name</label>
                                <input
                                    type="text"
                                    value={newUser.full_name}
                                    onChange={(e) => setNewUser((d) => ({ ...d, full_name: e.target.value }))}
                                    placeholder="e.g., James Ochieng"
                                    className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0F4C5C]"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-[#1E293B] mb-1">Work Email</label>
                                <input
                                    type="email"
                                    value={newUser.email}
                                    onChange={(e) => setNewUser((d) => ({ ...d, email: e.target.value }))}
                                    placeholder="name@utimosacco.co.ke"
                                    className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0F4C5C]"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-[#1E293B] mb-1">Assigned Role</label>
                                <select
                                    value={newUser.role}
                                    onChange={(e) => setNewUser((d) => ({ ...d, role: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0F4C5C]"
                                >
                                    <option value="Credit_Officer">Credit / Loans Officer</option>
                                    <option value="Committee">Credit Committee</option>
                                    <option value="Accountant">Accountant / Finance</option>
                                    <option value="Admin">Administrator</option>
                                </select>
                            </div>

                            <div className="pt-2 flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowAddModal(false)}
                                    className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-sm font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 rounded-lg bg-[#0F4C5C] hover:bg-[#176B7D] text-white text-sm font-semibold cursor-pointer"
                                >
                                    Create Account
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </StaffLayout>
    )
}