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


def send_member_welcome_email(
    to_email: str, full_name: str, member_number: str, temp_pin: str
) -> None:
    """Send a newly approved member their Member Number and temporary 4-digit PIN."""
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        raise RuntimeError(
            "SMTP credentials missing. Check SMTP_USER and SMTP_PASSWORD in .env."
        )

    msg = EmailMessage()
    msg["Subject"] = "Welcome to Utimo SACCO — Your Member Login Details"
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_USER}>"
    msg["To"] = to_email

    msg.set_content(
        f"Hello {full_name},\n\n"
        "Your Utimo SACCO membership application has been approved.\n\n"
        f"Member Number: {member_number}\n"
        f"Temporary PIN: {temp_pin}\n\n"
        "Sign in to the Member Portal using your Member Number and Temporary PIN.\n"
        "For your security, do not share your PIN with anyone."
    )

    msg.add_alternative(
        f"""
        <div style="font-family:Poppins,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0F294A;margin:0 0 8px;">Welcome to Utimo SACCO</h2>
          <p style="color:#475569;font-size:14px;margin:0 0 18px;">
            Hello <strong>{full_name}</strong>, your membership application has been approved. Use the details below to sign in to the Member Portal:
          </p>
          <div style="background:#EFF4FF;border-radius:10px;padding:16px;margin-bottom:18px;">
            <p style="margin:0 0 8px;font-size:13px;color:#475569;">
              Member Number:<br/>
              <strong style="font-size:20px;color:#0F294A;letter-spacing:1px;">{member_number}</strong>
            </p>
            <p style="margin:0;font-size:13px;color:#475569;">
              Temporary 4-Digit PIN:<br/>
              <strong style="font-size:24px;color:#1D5BB8;letter-spacing:6px;">{temp_pin}</strong>
            </p>
          </div>
          <p style="color:#64748b;font-size:12px;margin:0;">
            Keep these credentials private and never share your PIN with anyone.
          </p>
        </div>
        """,
        subtype="html",
    )

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)


def send_staff_welcome_email(
    to_email: str,
    full_name: str,
    staff_number: str,
    role_name: str,
    temp_password: str,
) -> None:
    """Send a newly created staff member their login email and one-time temporary password."""
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        raise RuntimeError(
            "SMTP credentials missing. Check SMTP_USER and SMTP_PASSWORD in .env."
        )

    msg = EmailMessage()
    msg["Subject"] = "Welcome to Utimo SACCO — Your Staff Account Credentials"
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_USER}>"
    msg["To"] = to_email

    msg.set_content(
        f"Hello {full_name},\n\n"
        f"A staff account has been created for you at Utimo SACCO ({role_name}).\n\n"
        f"Staff Number: {staff_number}\n"
        f"Login Email: {to_email}\n"
        f"Temporary Password: {temp_password}\n\n"
        "Please sign in and change your temporary password immediately on first login.\n"
        "Never share these credentials with anyone."
    )

    msg.add_alternative(
        f"""
        <div style="font-family:Poppins,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0F294A;margin:0 0 8px;">Welcome to Utimo SACCO</h2>
          <p style="color:#475569;font-size:14px;margin:0 0 18px;">
            Hello <strong>{full_name}</strong>, your staff account (<strong>{role_name}</strong>) is ready. Use the credentials below for your first sign-in:
          </p>
          <div style="background:#EFF4FF;border-radius:10px;padding:16px;margin-bottom:18px;">
            <p style="margin:0 0 8px;font-size:13px;color:#475569;">
              Staff Number:<br/>
              <strong style="font-size:18px;color:#0F294A;">{staff_number}</strong>
            </p>
            <p style="margin:0 0 8px;font-size:13px;color:#475569;">
              Login Email:<br/>
              <strong style="font-size:15px;color:#0F294A;">{to_email}</strong>
            </p>
            <p style="margin:0;font-size:13px;color:#475569;">
              Temporary Password:<br/>
              <strong style="font-size:20px;color:#1D5BB8;letter-spacing:1px;">{temp_password}</strong>
            </p>
          </div>
          <p style="color:#64748b;font-size:12px;margin:0;">
            You will be asked to set a new password after your first login. Keep these details private.
          </p>
        </div>
        """,
        subtype="html",
    )

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)
