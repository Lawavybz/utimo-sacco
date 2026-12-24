import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Landmark } from 'lucide-react'

export default function OtpVerifyPage() {
    const navigate = useNavigate()
    const { state } = useLocation()
    const maskedPhone = state?.maskedPhone || '+254••••••360'
    const [expectedOtp, setExpectedOtp] = useState(state?.demoOtp || '48291')

    const [otp, setOtp] = useState(['', '', '', '', ''])
    const [secondsLeft, setSecondsLeft] = useState(300)
    const [error, setError] = useState('')
    const inputRefs = useRef([])

    useEffect(() => {
        inputRefs.current[0]?.focus()
    }, [])

    useEffect(() => {
        if (secondsLeft <= 0) return
        const id = setInterval(() => setSecondsLeft((s) => s - 1), 1000)
        return () => clearInterval(id)
    }, [secondsLeft])

    const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
        secondsLeft % 60
    ).padStart(2, '0')}`

    const handleChange = (idx, value) => {
        const digit = value.replace(/\D/g, '').slice(0, 1)
        const next = [...otp]
        next[idx] = digit
        setOtp(next)
        setError('')
        if (digit && idx < 4) inputRefs.current[idx + 1]?.focus()
    }

    const handleKeyDown = (idx, e) => {
        if (e.key === 'Backspace' && !otp[idx] && idx > 0) {
            inputRefs.current[idx - 1]?.focus()
        }
    }

    const handlePaste = (e) => {
        e.preventDefault()
        const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 5)
        if (!digits) return
        const next = ['', '', '', '', '']
        digits.split('').forEach((d, i) => (next[i] = d))
        setOtp(next)
        inputRefs.current[Math.min(digits.length, 4)]?.focus()
    }

    const handleProceed = () => {
        const entered = otp.join('')
        if (secondsLeft <= 0) return setError('Code expired. Please resend a new OTP.')
        if (entered !== expectedOtp) return setError(`Incorrect OTP. Demo code: ${expectedOtp}`)

        navigate('/member')
    }

    const handleResend = () => {
        const newCode = String(Math.floor(10000 + Math.random() * 90000))
        setExpectedOtp(newCode)
        setOtp(['', '', '', '', ''])
        setSecondsLeft(300)
        setError('')
        inputRefs.current[0]?.focus()
    }

    const isComplete = otp.every((d) => d !== '')

    return (
        <div className="min-h-screen bg-white flex flex-col justify-between items-center px-6 py-10">
            <div />

            <div className="w-full max-w-md text-center">
                <div className="inline-flex items-center gap-2.5 mb-8">
                    <div className="w-10 h-10 rounded-xl bg-[#0F4C5C] flex items-center justify-center">
                        <Landmark className="w-5 h-5 text-white" />
                    </div>
                    <span className="text-xl font-bold text-[#0F4C5C] tracking-tight">Utimo Sacco</span>
                </div>

                <h1 className="text-3xl font-bold text-[#1E293B] tracking-tight">OTP Verification</h1>
                <p className="text-sm text-[#64748B] mt-2">
                    OTP sent successfully to <span className="font-semibold text-[#1E293B]">{maskedPhone}</span>
                </p>

                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EAF2F6] text-[#0F4C5C] text-xs font-medium">
                    <span>Demo SMS Code:</span>
                    <span className="font-bold tracking-widest">{expectedOtp}</span>
                </div>

                <div className="mt-8 text-left">
                    <label className="block text-sm font-medium text-[#1E293B] mb-2.5">Enter OTP</label>
                    <div className="grid grid-cols-5 gap-3" onPaste={handlePaste}>
                        {otp.map((digit, idx) => (
                            <input
                                key={idx}
                                ref={(el) => (inputRefs.current[idx] = el)}
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                value={digit}
                                onChange={(e) => handleChange(idx, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(idx, e)}
                                className="h-16 text-center text-2xl font-bold rounded-xl bg-[#EDF2F7] border border-[#CBD5E1] focus:outline-none focus:bg-white focus:border-[#0F4C5C] focus:ring-2 focus:ring-[#0F4C5C]/15 transition"
                            />
                        ))}
                    </div>
                </div>

                {error && <p className="mt-3 text-xs font-medium text-[#B91C1C]">{error}</p>}

                <p className="mt-6 text-sm text-[#64748B]">
                    Your code will expire in{' '}
                    <span
                        className={`font-bold tabular-nums ${secondsLeft <= 30 ? 'text-[#B91C1C]' : 'text-[#059669]'
                            }`}
                    >
                        {formattedTime}
                    </span>
                </p>

                <button
                    type="button"
                    disabled={secondsLeft > 0}
                    onClick={handleResend}
                    className={`mt-1 text-xs font-medium transition ${secondsLeft > 0
                            ? 'text-[#94A3B8] cursor-not-allowed'
                            : 'text-[#0F4C5C] hover:underline cursor-pointer'
                        }`}
                >
                    Resend code
                </button>

                <div className="mt-8 grid grid-cols-2 gap-4">
                    <button
                        type="button"
                        onClick={() => navigate('/login')}
                        className="py-3 rounded-lg border border-[#0F4C5C] bg-white text-[#0F4C5C] text-sm font-semibold hover:bg-[#EAF2F6] transition cursor-pointer"
                    >
                        Back
                    </button>
                    <button
                        type="button"
                        disabled={!isComplete}
                        onClick={handleProceed}
                        className={`py-3 rounded-lg text-white text-sm font-semibold transition ${isComplete
                                ? 'bg-[#0F4C5C] hover:bg-[#176B7D] cursor-pointer'
                                : 'bg-[#94A3B8] cursor-not-allowed'
                            }`}
                    >
                        Proceed
                    </button>
                </div>
            </div>

            <footer className="text-xs text-[#64748B] mt-10">
                Utimo Sacco Member Portal &bull; Version 1.0.0
            </footer>
        </div>
    )
}