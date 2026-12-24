import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import AuthBrandPanel from '../../components/AuthBrandPanel'

export default function MemberLoginPage() {
    const navigate = useNavigate()
    const [memberId, setMemberId] = useState('')
    const [pin, setPin] = useState(['', '', '', ''])
    const [error, setError] = useState('')
    const inputRefs = useRef([])

    const handlePinChange = (idx, value) => {
        const digit = value.replace(/\D/g, '').slice(0, 1)
        const next = [...pin]
        next[idx] = digit
        setPin(next)
        setError('')
        if (digit && idx < 3) inputRefs.current[idx + 1]?.focus()
    }

    const handlePinKeyDown = (idx, e) => {
        if (e.key === 'Backspace' && !pin[idx] && idx > 0) {
            inputRefs.current[idx - 1]?.focus()
        }
    }

    const handleSubmit = (e) => {
        e.preventDefault()
        const cleanId = memberId.trim().toUpperCase()
        const pinStr = pin.join('')
        if (!cleanId) return setError('Please enter your Member ID (e.g., M-001).')
        if (pinStr.length !== 4) return setError('Please enter your full 4-digit PIN.')

        // Temporary demo handoff until FastAPI /auth/member/login is wired
        navigate('/verify-otp', {
            state: { memberId: cleanId, maskedPhone: '+254••••••360', demoOtp: '48291' },
        })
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
                            className="py-2.5 text-sm font-semibold rounded-lg bg-white text-[#0F4C5C] shadow-sm"
                        >
                            Member Login
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/staff-login')}
                            className="py-2.5 text-sm font-semibold rounded-lg text-[#64748B] hover:text-[#1E293B] transition cursor-pointer"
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
                            <label htmlFor="memberId" className="block text-sm font-medium text-[#1E293B] mb-1.5">
                                Member ID
                            </label>
                            <input
                                id="memberId"
                                type="text"
                                value={memberId}
                                onChange={(e) => { setMemberId(e.target.value); setError('') }}
                                placeholder="e.g., M-001"
                                className="w-full px-4 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-sm uppercase focus:outline-none focus:bg-white focus:border-[#0F4C5C] focus:ring-2 focus:ring-[#0F4C5C]/15"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-[#1E293B] mb-1.5">4-Digit PIN</label>
                            <div className="grid grid-cols-4 gap-3">
                                {pin.map((digit, idx) => (
                                    <input
                                        key={idx}
                                        ref={(el) => (inputRefs.current[idx] = el)}
                                        type="password"
                                        inputMode="numeric"
                                        maxLength={1}
                                        value={digit}
                                        onChange={(e) => handlePinChange(idx, e.target.value)}
                                        onKeyDown={(e) => handlePinKeyDown(idx, e)}
                                        className="h-14 text-center text-2xl font-bold rounded-xl bg-[#EDF2F7] border border-[#CBD5E1] focus:outline-none focus:bg-white focus:border-[#0F4C5C] focus:ring-2 focus:ring-[#0F4C5C]/15 transition"
                                    />
                                ))}
                            </div>
                            <p className="text-xs text-[#64748B] mt-2">
                                An SMS verification code will be sent to your registered phone number.
                            </p>
                        </div>

                        <button
                            type="submit"
                            className="w-full py-3 rounded-lg bg-[#0F4C5C] hover:bg-[#176B7D] text-white text-sm font-semibold transition flex items-center justify-center gap-2 cursor-pointer"
                        >
                            Continue to OTP
                            <ArrowRight className="w-4 h-4" />
                        </button>

                        <p className="text-center text-xs text-[#64748B] pt-3 border-t border-[#E2E8F0]">
                            Forgot PIN? Visit or call Utimo Sacco office.
                        </p>
                    </form>
                </div>
            </main>
        </div>
    )
}