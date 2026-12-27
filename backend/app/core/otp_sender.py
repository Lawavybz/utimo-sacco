import smtplib
from email.message import EmailMessage
from app.core.config import settings


def mask_email(email: str) -> str:
    if not email or "@" not in email:
        return "your registered email"
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked = local[0] + "•"
    else:
        masked = local[:2] + "•" * min(len(local) - 2, 5)
    return f"{masked}@{domain}"


def send_otp_email(to_email: str, otp_code: str) -> None:
    """Send a 5-digit login OTP via SMTP (Gmail)."""
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        raise RuntimeError(
            "SMTP credentials missing. Check SMTP_USER and SMTP_PASSWORD in .env."
        )

    msg = EmailMessage()
    msg["Subject"] = f"{otp_code} is your Utimo SACCO verification code"
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_USER}>"
    msg["To"] = to_email

    msg.set_content(
        f"Your Utimo SACCO login verification code is: {otp_code}\n\n"
        "This code expires in 5 minutes.\n"
        "If you did not try to sign in, you can safely ignore this email."
    )

    msg.add_alternative(
        f"""
        <div style="font-family:Poppins,Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0F294A;margin:0 0 8px;">Utimo SACCO</h2>
          <p style="color:#475569;font-size:14px;margin:0 0 20px;">
            Use the verification code below to finish signing in to your Member Portal:
          </p>
          <div style="background:#E6F0FA;border-radius:10px;padding:16px;text-align:center;margin-bottom:20px;">
            <span style="font-size:28px;font-weight:700;letter-spacing:8px;color:#1D5BB8;">{otp_code}</span>
          </div>
          <p style="color:#64748b;font-size:12px;margin:0;">
            This code expires in <strong>5 minutes</strong>. Do not share it with anyone.
          </p>
        </div>
        """,
        subtype="html",
    )

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)
