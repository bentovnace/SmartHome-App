from __future__ import annotations

import asyncio
import os
import smtplib
from email.message import EmailMessage
from typing import Any

import httpx

from .store import now_iso


def build_fire_message(payload: dict[str, Any]) -> tuple[str, str]:
    status = payload.get('status', 'ALERT')
    if status == 'SAFE':
        subject = '[AN TOÀN] Hệ thống đã trở về trạng thái bình thường'
        body = '\n'.join([
            'THÔNG BÁO AN TOÀN:',
            f"Nội dung: {payload['reason']}",
            (
                f"Nhiệt độ: {payload['temperature']:.1f}°C | "
                f"Độ ẩm: {payload['humidity']:.1f}% | "
                f"Gas: {payload.get('gasLevel', 0)} ppm | "
                f"Khói: {payload['smokeLevel']} ppm"
            ),
            f"Thời gian: {payload['triggeredAt']}",
        ])
        return subject, body

    subject = f"[KHẨN CẤP] {payload['reason']}"
    body = '\n'.join([
        'CẢNH BÁO AN TOÀN NHÀ THÔNG MINH!',
        f"Sự kiện: {payload['reason']}",
        (
            f"Nhiệt độ: {payload['temperature']:.1f}°C | "
            f"Độ ẩm: {payload['humidity']:.1f}% | "
            f"Gas: {payload.get('gasLevel', 0)} ppm | "
            f"Khói: {payload['smokeLevel']} ppm"
        ),
        f"Thời gian: {payload['triggeredAt']}",
        'Vui lòng kiểm tra ngôi nhà ngay lập tức.',
    ])
    return subject, body


def _send_smtp_sync(host: str, port: int, user: str, password: str, sender: str, recipient: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = sender
    msg['To'] = recipient
    msg.set_content(body)

    with smtplib.SMTP(host, port, timeout=10) as smtp:
        smtp.ehlo()
        if port == 587:
            smtp.starttls()
            smtp.ehlo()
        smtp.login(user, password)
        smtp.send_message(msg)


async def send_fire_email(recipient: str, payload: dict[str, Any]) -> dict[str, Any]:
    sent_at = now_iso()
    subject, body = build_fire_message(payload)

    host = os.getenv('SMTP_HOST', '').strip()
    port = int(os.getenv('SMTP_PORT', '587') or '587')
    user = os.getenv('SMTP_USER', '').strip()
    password = os.getenv('SMTP_PASS', '').strip()
    sender = os.getenv('SMTP_FROM', '').strip() or user or 'alerts@smarthome.local'

    if not host or not user or not password:
        print(f'[Email Mock] To: {recipient} | Subject: {subject}')
        return {
            'channel': 'email',
            'recipient': recipient,
            'mode': 'mock',
            'status': 'sent',
            'detail': f'Chế độ giả lập (chưa cấu hình SMTP_USER/SMTP_PASS): Đã ghi nhận email tới {recipient}',
            'sentAt': sent_at,
        }

    try:
        await asyncio.to_thread(_send_smtp_sync, host, port, user, password, sender, recipient, subject, body)
        return {
            'channel': 'email',
            'recipient': recipient,
            'mode': 'live',
            'status': 'sent',
            'detail': f'Đã gửi email SMTP thành công tới {recipient}',
            'sentAt': sent_at,
        }
    except Exception as exc:
        return {
            'channel': 'email',
            'recipient': recipient,
            'mode': 'live',
            'status': 'failed',
            'detail': f'Lỗi gửi email: {exc}',
            'sentAt': sent_at,
        }


async def send_fire_sms(phone_number: str, payload: dict[str, Any]) -> dict[str, Any]:
    sent_at = now_iso()
    _, body = build_fire_message(payload)

    sid = os.getenv('TWILIO_ACCOUNT_SID', '').strip()
    token = os.getenv('TWILIO_AUTH_TOKEN', '').strip()
    from_number = os.getenv('TWILIO_FROM_NUMBER', '').strip()

    if not sid or not token or not from_number:
        print(f'[SMS Mock] To: {phone_number}')
        return {
            'channel': 'sms',
            'recipient': phone_number,
            'mode': 'mock',
            'status': 'sent',
            'detail': f'Chế độ giả lập (chưa cấu hình Twilio): Đã ghi nhận SMS tới {phone_number}',
            'sentAt': sent_at,
        }

    endpoint = f'https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json'
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                endpoint,
                auth=(sid, token),
                data={'To': phone_number, 'From': from_number, 'Body': body},
            )
            if resp.status_code >= 400:
                return {
                    'channel': 'sms',
                    'recipient': phone_number,
                    'mode': 'live',
                    'status': 'failed',
                    'detail': f'Twilio HTTP {resp.status_code}: {resp.text[:180]}',
                    'sentAt': sent_at,
                }
            data = resp.json()
            return {
                'channel': 'sms',
                'recipient': phone_number,
                'mode': 'live',
                'status': 'sent',
                'detail': f"Đã gửi SMS Twilio thành công (SID: {data.get('sid', 'ok')})",
                'sentAt': sent_at,
            }
    except Exception as exc:
        return {
            'channel': 'sms',
            'recipient': phone_number,
            'mode': 'live',
            'status': 'failed',
            'detail': f'Lỗi gửi SMS: {exc}',
            'sentAt': sent_at,
        }


async def dispatch_fire_notifications(users: list[dict[str, Any]], payload: dict[str, Any]) -> list[dict[str, Any]]:
    email_targets: set[str] = set()
    phone_targets: set[str] = set()

    for user in users:
        email = (user.get('alertEmail') or user.get('email') or '').strip()
        if user.get('emailEnabled') and email:
            email_targets.add(email)
        phone = (user.get('phone') or '').strip()
        if user.get('smsEnabled') and phone:
            phone_targets.add(phone)

    tasks = [send_fire_email(email, payload) for email in sorted(email_targets)]
    tasks.extend(send_fire_sms(phone, payload) for phone in sorted(phone_targets))
    if not tasks:
        return []
    return list(await asyncio.gather(*tasks))
