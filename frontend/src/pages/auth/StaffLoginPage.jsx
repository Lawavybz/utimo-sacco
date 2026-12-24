import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, ArrowRight, Info } from 'lucide-react'
import AuthBrandPanel from '../../components/AuthBrandPanel'

export default function StaffLoginPage() {
    const navigate = useNavigate()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPwd, setShowPwd] = useState(false)
    const [remember, setRemember] = useState(true)
    const [error, setError] = useState('')

    const handleSubmit = (e) => {
        e.preventDefault()
        if (!email.includes('@')) return setError('Enter a valid work email address.')
        if (password.length < 4) return setError('Please enter your password.')

        // Temporary demo redirect until FastAPI JWT auth is wired
        navigate('/admin')
    }

    return (
        <div className="min-h-screen flex flex-col lg:flex-row">
            <AuthBrandPanel />

            <main className="flex-1 bg-white flex items-center justify-center p-6 sm:p-10 lg:p-16">
                <div className="w-full max-w-md">
                    <h2 className="text-2xl font-bold text-[#1E293B] tracking-tight">Sign in to Utimo Sacco</h2>
                    <p className="text-sm text-[#64748B] mt-1">Choose your portal below to continue securely.</p>

                    <div className="mt-6 p-1 bg-[#F4F6F8] border border-[#E2E8F0] rounded-xl grid grid-cols-2 gap-1">
                        <button
                            type="button"
                            onClick={() => navigate('/login')}
                            className="py-2.5 text-sm font-semibold rounded-lg text-[#64748B] hover:text-[#1E293B] transition cursor-pointer"
                        >
                            Member Login
                        </button>
                        <button
                            type="button"
                            className="py-2.5 text-sm font-semibold rounded-lg bg-white text-[#0F4C5C] shadow-sm"
                        >
                            Staff Login
                        </button>
                    </div>

                    {error && (
                        <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-medium">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                        <div>
                            <label htmlFor="staffEmail" className="block text-sm font-medium text-[#1E293B] mb-1.5">
                                Work Email
                            </label>
                            <div className="relative">
                                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    id="staffEmail"
                                    type="email"
                                    value={email}
                                    onChange={(e) => { setEmail(e.target.value); setError('') }}
                                    placeholder="name@utimosacco.co.ke"
                                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0F4C5C] focus:ring-2 focus:ring-[#0F4C5C]/15"
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label htmlFor="staffPassword" className="block text-sm font-medium text-[#1E293B]">
                                    Password
                                </label>
                                <span className="text-xs font-medium text-[#0F4C5C]">Contact Admin to reset</span>
                            </div>
                            <div className="relative">
                                <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    id="staffPassword"
                                    type={showPwd ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => { setPassword(e.target.value); setError('') }}
                                    placeholder="Enter password"
                                    className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0F4C5C] focus:ring-2 focus:ring-[#0F4C5C]/15"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPwd((v) => !v)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                                    aria-label="Toggle password visibility"
                                >
                                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        <label className="flex items-center gap-2 text-sm text-[#475569] cursor-pointer">
                            <input
                                type="checkbox"
                                checked={remember}
                                onChange={(e) => setRemember(e.target.checked)}
                                className="w-4 h-4 accent-[#0F4C5C]"
                            />
                            Remember me on this device
                        </label>

                        <button
                            type="submit"
                            className="w-full py-3 rounded-lg bg-[#0F4C5C] hover:bg-[#176B7D] text-white text-sm font-semibold transition flex items-center justify-center gap-2 cursor-pointer"
                        >
                            Sign In to Workspace
                            <ArrowRight className="w-4 h-4" />
                        </button>

                        <div className="px-3.5 py-2.5 rounded-lg bg-[#EAF2F6] text-[#0F4C5C] text-xs flex items-start gap-2">
                            <Info className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>Authorized staff only: Admin, Credit Officer, Credit Committee, and Finance.</span>
                        </div>
                    </form>
                </div>
            </main>
        </div>
    )
}