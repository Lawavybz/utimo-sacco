const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

export const TOKEN_KEY = 'utimo_access_token'
export const USER_KEY = 'utimo_user'
export const LAST_PORTAL_KEY = 'utimo_last_portal'

let sessionExpiryDispatched = false

export function getToken() {
    return localStorage.getItem(TOKEN_KEY)
}

export function getLoginPathForUser(user) {
    if (user?.user_type === 'STAFF') return '/staff-login'
    if (user?.user_type === 'MEMBER') return '/login'
    const last = localStorage.getItem(LAST_PORTAL_KEY)
    return last === 'STAFF' ? '/staff-login' : '/login'
}

export function isTokenExpired(token, skewSeconds = 10) {
    if (!token || typeof token !== 'string') return true
    try {
        const parts = token.split('.')
        if (parts.length !== 3) return true
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
        const payload = JSON.parse(atob(padded))
        if (!payload?.exp) return false
        return Date.now() >= (payload.exp - skewSeconds) * 1000
    } catch {
        return true
    }
}

export function saveSession(token, user) {
    sessionExpiryDispatched = false
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    if (user?.user_type === 'STAFF' || user?.user_type === 'MEMBER') {
        localStorage.setItem(LAST_PORTAL_KEY, user.user_type)
    }
}

export function clearSession() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
}

export function getStoredUser() {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    try {
        return JSON.parse(raw)
    } catch {
        return null
    }
}

export function notifySessionExpired(message = 'Your session has expired. Please sign in again.') {
    const user = getStoredUser()
    const redirectTo = getLoginPathForUser(user)
    clearSession()
    if (sessionExpiryDispatched) return redirectTo
    sessionExpiryDispatched = true
    window.dispatchEvent(
        new CustomEvent('utimo:session-expired', {
            detail: { redirectTo, message },
        })
    )
    // Allow future expiry events after a fresh login cycle
    setTimeout(() => {
        sessionExpiryDispatched = false
    }, 3000)
    return redirectTo
}

export async function apiRequest(path, options = {}) {
    const token = getToken()
    const isAuthEndpoint =
        typeof path === 'string' &&
        (path.startsWith('/api/auth/staff/login') ||
            path.startsWith('/api/auth/staff/first-login-password') ||
            path.startsWith('/api/auth/member/login') ||
            path.startsWith('/api/auth/member/verify-otp') ||
            path.startsWith('/api/auth/member/resend-otp') ||
            path.startsWith('/api/auth/logout'))

    const isFormData = options.body instanceof FormData
    const headers = {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
    })

    const isJson = response.headers.get('content-type')?.includes('application/json')
    const data = isJson ? await response.json() : null

    if (!response.ok) {
        const message =
            (data && (data.detail || data.message)) ||
            `Request failed (${response.status})`

        if (response.status === 401 && token && !isAuthEndpoint) {
            notifySessionExpired(message)
        }

        const err = new Error(message)
        err.status = response.status
        err.data = data
        err.isAuthExpired = response.status === 401 && Boolean(token) && !isAuthEndpoint
        throw err
    }

    return data
}

export async function logoutSession() {
    const user = getStoredUser()
    const token = getToken()
    const redirectTo = getLoginPathForUser(user)

    if (token && !isTokenExpired(token, 0)) {
        try {
            await fetch(`${API_BASE_URL}/api/auth/logout`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
            })
        } catch {
            // Network error shouldn't trap the user in a signed-in UI
        }
    }

    clearSession()
    return redirectTo
}

const ROLE_LABELS = {
    ADMINISTRATOR: 'Administrator',
    CREDIT_OFFICER: 'Credit Officer',
    CREDIT_COMMITTEE: 'Credit Committee',
    ACCOUNTANT: 'Accountant',
    MEMBER: 'Member',
}

function getInitials(name) {
    if (!name || typeof name !== 'string') return 'UU'
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return 'UU'
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function getDisplayUser(fallback = { name: 'Utimo User', role: 'User', initials: 'UU' }) {
    const stored = getStoredUser()
    if (!stored) return fallback

    const name = stored.display_name || fallback.name
    const initials = getInitials(name)

    const isMember =
        stored.user_type === 'MEMBER' ||
        Boolean(stored.member_number) ||
        (Array.isArray(stored.roles) && stored.roles.includes('MEMBER'))

    let role = fallback.role
    if (isMember) {
        role = stored.member_number ? `Member · ${stored.member_number}` : 'Member'
    } else {
        const primaryRole =
            Array.isArray(stored.roles) && stored.roles[0]
                ? ROLE_LABELS[stored.roles[0]] || stored.roles[0].replace(/_/g, ' ')
                : ''
        const label = stored.staff_title || primaryRole || 'Staff'
        role = stored.staff_number ? `${label} · ${stored.staff_number}` : label
    }

    return { name, role, initials, raw: stored }
}
