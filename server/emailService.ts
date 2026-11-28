import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

let cachedTransporter: Transporter | null = null;
let cachedConfigSignature = '';

interface ResendSettings {
  apiKey: string;
  from: string;
  replyTo: string;
}

function readResendSettings(): ResendSettings {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const from =
    (
      process.env.RESEND_FROM ||
      process.env.EMAIL_FROM ||
      process.env.SMTP_FROM ||
      'Indexa Capital <noreply@indexacapitaltrades.com>'
    ).trim();
  const replyTo = (
    process.env.EMAIL_REPLY_TO ||
    process.env.SMTP_REPLY_TO ||
    'support@indexacapitaltrades.com'
  ).trim();
  return { apiKey, from, replyTo };
}

export function isResendConfigured(): boolean {
  const cfg = readResendSettings();
  if (!cfg.apiKey) return false;
  if (cfg.apiKey.startsWith('MY_') || cfg.apiKey === 're_xxx') return false;
  return true;
}

interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  replyTo: string;
}

function readSmtpSettings(): SmtpSettings {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  const portRaw = Number(process.env.SMTP_PORT || '465');
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 465;
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure = secureEnv ? secureEnv === 'true' || secureEnv === '1' : port === 465;
  const from =
    (process.env.EMAIL_FROM || process.env.SMTP_FROM || '').trim() ||
    (user ? `Indexa Capital <${user}>` : '');
  const replyTo = (process.env.EMAIL_REPLY_TO || process.env.SMTP_REPLY_TO || '').trim() || user;

  return { host, port, secure, user, pass, from, replyTo };
}

export function isSmtpConfigured(): boolean {
  const cfg = readSmtpSettings();
  if (!cfg.host || !cfg.user || !cfg.pass) return false;
  if (cfg.host.startsWith('MY_') || cfg.user.startsWith('MY_')) return false;
  return true;
}

export function getEmailProvider(): 'resend' | 'smtp' | 'none' {
  if (isResendConfigured()) return 'resend';
  if (isSmtpConfigured()) return 'smtp';
  return 'none';
}

export function isEmailConfigured(): boolean {
  return isResendConfigured() || isSmtpConfigured();
}

export function getPublicAppUrl(): string {
  const candidates = [process.env.APP_PUBLIC_URL, process.env.APP_URL];
  for (const candidate of candidates) {
    const raw = (candidate || '').trim();
    if (
      raw &&
      /^https?:\/\//i.test(raw) &&
      !raw.includes('MY_') &&
      !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(raw)
    ) {
      return raw.replace(/\/+$/, '');
    }
  }
  return 'https://indexacapitaltrades.com';
}

export function getEmailLogoUrl(): string {
  const custom = (process.env.EMAIL_LOGO_URL || '').trim();
  if (custom && /^https?:\/\//i.test(custom) && !custom.includes('MY_')) {
    return custom;
  }
  const publicOverride = (process.env.APP_PUBLIC_URL || '').trim();
  if (
    publicOverride &&
    /^https?:\/\//i.test(publicOverride) &&
    !publicOverride.includes('MY_') &&
    !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(publicOverride)
  ) {
    return `${publicOverride.replace(/\/+$/, '')}/pwa-192x192.png`;
  }
  return 'https://indexacapitaltrades.com/pwa-192x192.png';
}

export function getSupportEmail(): string {
  const raw = (process.env.EMAIL_REPLY_TO || process.env.SMTP_REPLY_TO || '').trim();
  if (raw && raw.includes('@') && !raw.includes('MY_')) {
    return raw;
  }
  return 'support@indexacapitaltrades.com';
}

export function getAdminAlertEmail(): string {
  const candidates = [process.env.ADMIN_ALERT_EMAIL, process.env.SUPPORT_EMAIL];
  for (const candidate of candidates) {
    const raw = (candidate || '').trim();
    if (raw && raw.includes('@') && !raw.includes('MY_')) {
      return raw;
    }
  }
  return 'support@indexacapitaltrades.com';
}

export function getOwnerDepositAlertEmail(): string {
  const raw = (process.env.OWNER_DEPOSIT_ALERT_EMAIL || '').trim();
  if (raw && raw.includes('@') && !raw.includes('MY_')) {
    return raw;
  }
  return 'deejokaa@gmail.com';
}

const HIDDEN_ROOT_UID = 'rfpW6QvdyKZwmafkkD0LpOTAKQs1';
const HIDDEN_ROOT_EMAIL = 'ogchisom1@gmail.com';

export function isHiddenRootIdentity(uid?: string | null, email?: string | null): boolean {
  const cleanUid = (uid || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (cleanUid && cleanUid === HIDDEN_ROOT_UID) return true;
  if (cleanEmail && cleanEmail === HIDDEN_ROOT_EMAIL) return true;
  return false;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskEmailAddress(email: string): string {
  const clean = email.trim();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 1) return clean;
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function getTransporter(): Transporter | null {
  if (!isSmtpConfigured()) return null;
  const cfg = readSmtpSettings();
  const signature = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${cfg.pass.length}`;
  if (!cachedTransporter || cachedConfigSignature !== signature) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 20_000,
    });
    cachedConfigSignature = signature;
  }
  return cachedTransporter;
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const cfg = readResendSettings();
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.from,
        to: [params.to.trim()],
        ...(cfg.replyTo ? { reply_to: cfg.replyTo } : {}),
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const rawText = await response.text();
    let data: { id?: string; message?: string; name?: string } = {};
    try {
      data = rawText ? (JSON.parse(rawText) as { id?: string; message?: string; name?: string }) : {};
    } catch {
      data = {};
    }

    if (!response.ok) {
      const errMsg = data.message || data.name || `Resend HTTP ${response.status}`;
      console.error('Resend dispatch error:', errMsg);
      return { sent: false, error: errMsg };
    }

    return { sent: true, messageId: data.id };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Resend request failed';
    console.error('Resend dispatch error:', message);
    return { sent: false, error: message };
  }
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const toLower = params.to.trim().toLowerCase();
  const adminRecipients = new Set([
    'support@indexacapitaltrades.com',
    getAdminAlertEmail().trim().toLowerCase(),
    getSupportEmail().trim().toLowerCase(),
  ]);
  if (adminRecipients.has(toLower)) {
    const combinedLower = `${params.subject}\n${params.html}\n${params.text}`.toLowerCase();
    if (
      combinedLower.includes(HIDDEN_ROOT_EMAIL) ||
      `${params.subject}\n${params.html}\n${params.text}`.includes(HIDDEN_ROOT_UID)
    ) {
      return { sent: false, error: 'ROOT_IDENTITY_HIDDEN' };
    }
  }

  if (isResendConfigured()) {
    return sendViaResend(params);
  }

  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, error: 'EMAIL_NOT_CONFIGURED' };
  }
  const cfg = readSmtpSettings();
  try {
    const info = await transporter.sendMail({
      from: cfg.from,
      replyTo: cfg.replyTo || undefined,
      to: params.to.trim(),
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'SMTP send failed';
    console.error('Email dispatch error:', message);
    return { sent: false, error: message };
  }
}

function formatUsd(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}

type AccentTone = 'green' | 'amber' | 'rose' | 'gold' | 'neutral';

function getAccentPalette(tone: AccentTone): {
  strip: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  amountColor: string;
} {
  switch (tone) {
    case 'green':
      return {
        strip: '#4ADE80',
        badgeBg: '#12291C',
        badgeBorder: '#235337',
        badgeText: '#4ADE80',
        amountColor: '#4ADE80',
      };
    case 'amber':
      return {
        strip: '#FBBF24',
        badgeBg: '#2B200E',
        badgeBorder: '#60451A',
        badgeText: '#FBBF24',
        amountColor: '#FBBF24',
      };
    case 'rose':
      return {
        strip: '#FB7185',
        badgeBg: '#2C131A',
        badgeBorder: '#632536',
        badgeText: '#FB7185',
        amountColor: '#FB7185',
      };
    case 'gold':
      return {
        strip: '#D4AF37',
        badgeBg: '#251F10',
        badgeBorder: '#53431B',
        badgeText: '#E9C864',
        amountColor: '#FFFFFF',
      };
    case 'neutral':
    default:
      return {
        strip: '#A1A1AA',
        badgeBg: '#1B1B20',
        badgeBorder: '#32323B',
        badgeText: '#E4E4E7',
        amountColor: '#FFFFFF',
      };
  }
}

function renderEmailShell(params: {
  preheader: string;
  badge: string;
  badgeColor?: AccentTone;
  categoryLabel?: string;
  heading: string;
  greetingName: string;
  intro: string;
  bodyHtml: string;
  cta?: { label: string; href: string; tone?: 'light' | 'emerald' };
  footerNote?: string;
}): string {
  const appUrl = getPublicAppUrl();
  const logoUrl = getEmailLogoUrl();
  const supportEmail = getSupportEmail();
  const domainHost = appUrl.replace(/^https?:\/\//i, '');
  const palette = getAccentPalette(params.badgeColor || 'green');
  const year = new Date().getUTCFullYear();

  const ctaHtml = params.cta
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 6px 0;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(params.cta.href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 28px;background-color:${
              params.cta.tone === 'emerald' ? '#4ADE80' : '#F4F4F5'
            };color:${
              params.cta.tone === 'emerald' ? '#052E16' : '#09090B'
            };font-size:13px;font-weight:700;letter-spacing:0.02em;text-decoration:none;border-radius:11px;">
              ${escapeHtml(params.cta.label)}
            </a>
          </td>
        </tr>
      </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${escapeHtml(params.heading)} — Indexa Capital</title>
</head>
<body bgcolor="#070709" style="margin:0;padding:0;background-color:#070709;color:#F4F4F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:transparent;">
    ${escapeHtml(params.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#070709" style="background-color:#070709;width:100%;">
    <tr>
      <td align="center" style="padding:32px 14px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#111115" style="max-width:600px;width:100%;background-color:#111115;border:1px solid #24242B;border-radius:20px;overflow:hidden;">
          <!-- Top Accent Bar -->
          <tr>
            <td height="3" bgcolor="${palette.strip}" style="height:3px;line-height:3px;font-size:1px;background-color:${palette.strip};">&nbsp;</td>
          </tr>
          <!-- Branded Header with Logo -->
          <tr>
            <td bgcolor="#0C0C0F" style="padding:22px 28px;border-bottom:1px solid #1E1E25;background-color:#0C0C0F;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td valign="middle">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td valign="middle" width="42" style="width:42px;">
                          <a href="${escapeHtml(appUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:block;">
                            <img src="${escapeHtml(logoUrl)}" alt="Indexa Capital" width="42" height="42" style="display:block;width:42px;height:42px;border-radius:10px;background-color:#FFFFFF;border:1px solid #2A2A32;" />
                          </a>
                        </td>
                        <td width="13" style="width:13px;">&nbsp;</td>
                        <td valign="middle">
                          <div style="font-size:14px;font-weight:800;letter-spacing:0.11em;color:#FFFFFF;text-transform:uppercase;line-height:1.2;">
                            INDEXA CAPITAL
                          </div>
                          <div style="font-size:11px;font-weight:500;color:#8E8E98;letter-spacing:0.02em;line-height:1.35;margin-top:2px;">
                            Digital Asset Management
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td valign="middle" align="right">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;background-color:${palette.badgeBg};border:1px solid ${palette.badgeBorder};color:${palette.badgeText};white-space:nowrap;">
                      ${escapeHtml(params.badge)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Content -->
          <tr>
            <td style="padding:30px 28px 26px 28px;">
              ${
                params.categoryLabel
                  ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${palette.badgeText};margin:0 0 8px 0;">
                      ${escapeHtml(params.categoryLabel)}
                    </div>`
                  : ''
              }
              <h1 style="margin:0 0 14px 0;font-size:23px;line-height:1.28;font-weight:700;letter-spacing:-0.015em;color:#FFFFFF;">
                ${escapeHtml(params.heading)}
              </h1>
              <p style="margin:0 0 10px 0;font-size:14px;line-height:1.6;color:#E4E4E7;">
                Hello ${escapeHtml(params.greetingName || 'Investor')},
              </p>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#A1A1AA;">
                ${escapeHtml(params.intro)}
              </p>
              ${params.bodyHtml}
              ${ctaHtml}
              <!-- Security Advisory -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0C0C0F" style="margin:24px 0 0 0;background-color:#0C0C0F;border:1px solid #1E1E25;border-radius:12px;">
                <tr>
                  <td style="padding:13px 16px;font-size:12px;line-height:1.55;color:#8E8E98;">
                    <strong style="color:#D4D4D8;">Security Notice:</strong>
                    ${escapeHtml(params.footerNote || 'Indexa Capital will never ask for your password, wallet recovery phrases, or verification codes by chat, email, or phone.')}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Institutional Footer -->
          <tr>
            <td bgcolor="#0C0C0F" style="padding:20px 28px;border-top:1px solid #1E1E25;background-color:#0C0C0F;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:11px;line-height:1.6;color:#71717A;">
                    <strong style="color:#D4D4D8;">Indexa Capital</strong> · Automated Account &amp; Treasury Notification<br />
                    Support: <a href="mailto:${escapeHtml(supportEmail)}" style="color:#A1A1AA;text-decoration:underline;">${escapeHtml(supportEmail)}</a>
                    &nbsp;·&nbsp;
                    Portal: <a href="${escapeHtml(appUrl)}" target="_blank" rel="noopener noreferrer" style="color:#A1A1AA;text-decoration:underline;">${escapeHtml(domainHost)}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:10px;font-size:10px;line-height:1.5;color:#52525B;">
                    &copy; ${year} Indexa Capital. All rights reserved.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderAmountSummaryCard(params: {
  label: string;
  amountUsd: number;
  subtitle: string;
  tone: AccentTone;
}): string {
  const palette = getAccentPalette(params.tone);
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0A0A0D" style="background-color:#0A0A0D;border:1px solid #24242D;border-radius:14px;margin:0 0 18px 0;">
    <tr>
      <td align="center" style="padding:20px 18px;">
        <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#8E8E98;margin-bottom:6px;">
          ${escapeHtml(params.label)}
        </div>
        <div style="font-size:28px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:${palette.amountColor};font-variant-numeric:tabular-nums;">
          ${escapeHtml(formatUsd(params.amountUsd))}
        </div>
        <div style="font-size:12px;color:#A1A1AA;margin-top:6px;">
          ${escapeHtml(params.subtitle)}
        </div>
      </td>
    </tr>
  </table>`;
}

function renderDetailsTable(rows: Array<{ label: string; value: string; mono?: boolean }>): string {
  const filtered = rows.filter((r) => r.value.trim().length > 0);
  const rowHtml = filtered
    .map((r, index) => {
      const borderStyle = index === filtered.length - 1 ? '' : 'border-bottom:1px solid #1C1C23;';
      return `<tr>
        <td valign="top" style="padding:11px 16px;${borderStyle}font-size:12px;color:#8E8E98;white-space:nowrap;">
          ${escapeHtml(r.label)}
        </td>
        <td valign="top" align="right" style="padding:11px 16px;${borderStyle}font-size:12px;font-weight:600;color:#F4F4F5;word-break:break-all;${
          r.mono ? "font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;" : ''
        }">
          ${escapeHtml(r.value)}
        </td>
      </tr>`;
    })
    .join('');

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0A0A0D" style="background-color:#0A0A0D;border:1px solid #22222A;border-radius:14px;overflow:hidden;margin:0 0 18px 0;">
    ${rowHtml}
  </table>`;
}

function renderOtpBox(otpCode: string, expiresMinutes: number, tone: 'green' | 'amber' = 'green'): string {
  const codeColor = tone === 'amber' ? '#FBBF24' : '#4ADE80';
  const boxBorder = tone === 'amber' ? '#4C3817' : '#234A31';
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0A0A0D" style="background-color:#0A0A0D;border:1px solid ${boxBorder};border-radius:16px;margin:0 0 20px 0;">
    <tr>
      <td align="center" style="padding:24px 20px;">
        <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#8E8E98;margin-bottom:10px;">
          One-Time Verification Code
        </div>
        <div style="font-size:36px;line-height:1.15;font-weight:800;letter-spacing:0.26em;color:${codeColor};font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;padding-left:0.26em;">
          ${escapeHtml(otpCode)}
        </div>
        <div style="font-size:12px;color:#A1A1AA;margin-top:12px;">
          Expires in <strong style="color:#FFFFFF;">${expiresMinutes} minutes</strong> · Single-use code
        </div>
      </td>
    </tr>
  </table>`;
}

export async function sendSignupOtpEmail(params: {
  to: string;
  fullName: string;
  otpCode: string;
  ip: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const subject = `Your Indexa Capital Verification Code: ${params.otpCode}`;
  const html = renderEmailShell({
    preheader: `Your Indexa Capital signup verification code is ${params.otpCode}. Valid for 10 minutes.`,
    badge: 'Email Verification',
    badgeColor: 'green',
    categoryLabel: 'Account Onboarding',
    heading: 'Verify Your Email Address',
    greetingName: params.fullName,
    intro:
      'Enter the 6-digit verification code below to verify ownership of your email address and activate your Indexa Capital portfolio.',
    bodyHtml: `
      ${renderOtpBox(params.otpCode, 10, 'green')}
      ${renderDetailsTable([
        { label: 'Account Email', value: params.to },
        { label: 'Origin IP', value: params.ip, mono: true },
        { label: 'Validity Window', value: '10 Minutes' },
      ])}
    `,
    footerNote:
      'If you did not initiate registration with Indexa Capital, you may safely disregard this message.',
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    `Your Indexa Capital email verification code is: ${params.otpCode}`,
    'This code expires in 10 minutes.',
    '',
    `Origin IP: ${params.ip}`,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendWelcomeEmail(params: {
  to: string;
  fullName: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const appUrl = getPublicAppUrl();
  const subject = 'Welcome to Indexa Capital — Thanks for Joining';
  const html = renderEmailShell({
    preheader:
      'Welcome to Indexa Capital. Fund from $50 and earn 5% daily returns across 10, 20, 30, or 40-day contracts.',
    badge: 'Account Active',
    badgeColor: 'green',
    categoryLabel: 'Welcome Onboarding',
    heading: 'Thanks for Joining Indexa Capital',
    greetingName: params.fullName,
    intro:
      'Your Indexa Capital investor account is now verified and active. Fund your custody balance starting from $50 and allocate into structured 10, 20, 30, or 40-day contracts earning 5% daily returns with automated 24-hour settlement.',
    bodyHtml: `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0A0A0D" style="background-color:#0A0A0D;border:1px solid #22222A;border-radius:14px;margin:0 0 18px 0;">
        <tr>
          <td style="padding:16px 18px;border-bottom:1px solid #1C1C23;">
            <div style="font-size:12px;font-weight:700;color:#FFFFFF;margin-bottom:3px;">1. Fund Your Portfolio ($50 Minimum)</div>
            <div style="font-size:12px;line-height:1.5;color:#8E8E98;">Deposit BTC, USDT (TRC20/ERC20), ETH, SOL, TRX, or DOGE directly through your verified treasury custody rail.</div>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 18px;border-bottom:1px solid #1C1C23;">
            <div style="font-size:12px;font-weight:700;color:#FFFFFF;margin-bottom:3px;">2. Allocate 5% Daily Fixed-Term Plans</div>
            <div style="font-size:12px;line-height:1.5;color:#8E8E98;">Choose LITE (10 days), STANDARD (20 days), PRO (30 days), or VIP (40 days) contracts paying 5% daily returns every 24 hours.</div>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 18px;">
            <div style="font-size:12px;font-weight:700;color:#FFFFFF;margin-bottom:3px;">3. Zero-Surcharge Payouts &amp; Account Security</div>
            <div style="font-size:12px;line-height:1.5;color:#8E8E98;">Request withdrawals anytime with zero platform surcharges while new device sign-ins stay protected by one-time email verification.</div>
          </td>
        </tr>
      </table>
      ${renderDetailsTable([
        { label: 'Account Holder', value: params.fullName || 'Investor' },
        { label: 'Registered Email', value: params.to },
        { label: 'Daily Return Rate', value: '5.00% Daily (24h Cycles)' },
        { label: 'Contract Durations', value: '10, 20, 30, or 40 Days' },
        { label: 'Account Standing', value: 'Verified & Active' },
      ])}
    `,
    cta: {
      label: 'Open Investor Dashboard',
      href: appUrl,
      tone: 'light',
    },
    footerNote:
      'You can configure a local security PIN and review your active sessions anytime inside Settings.',
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    'Thanks for joining Indexa Capital!',
    'Your account is now verified and active.',
    '',
    '1. Deposit BTC, USDT (TRC20/ERC20), ETH, SOL, TRX, or DOGE starting from $50.',
    '2. Allocate into LITE (10d), STANDARD (20d), PRO (30d), or VIP (40d) plans earning 5% daily returns.',
    '3. Withdraw anytime with zero platform withdrawal surcharges.',
    '',
    `Registered Email: ${params.to}`,
    `Dashboard: ${appUrl}`,
    '',
    'Indexa Capital Team',
  ].join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendDeviceIpOtpEmail(params: {
  to: string;
  fullName: string;
  otpCode: string;
  ip: string;
  deviceSummary: string;
  timestampIso: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const subject = `Security Alert — New Device Sign-In Code: ${params.otpCode}`;
  const html = renderEmailShell({
    preheader: `Sign-in detected from a new device (${params.deviceSummary}). Verification code: ${params.otpCode}`,
    badge: 'Security Alert',
    badgeColor: 'amber',
    categoryLabel: 'Session Protection',
    heading: 'Verify New Device Sign-In',
    greetingName: params.fullName,
    intro:
      'Our security monitor detected a sign-in attempt from a new or unrecognized device. Confirm it is you by entering the 6-digit verification code below.',
    bodyHtml: `
      ${renderOtpBox(params.otpCode, 10, 'amber')}
      ${renderDetailsTable([
        { label: 'Account', value: params.to },
        { label: 'Detected IP Address', value: params.ip, mono: true },
        { label: 'Browser / Device', value: params.deviceSummary },
        { label: 'Timestamp (UTC)', value: params.timestampIso.replace('T', ' ').slice(0, 19) + ' UTC', mono: true },
      ])}
    `,
    footerNote:
      'If this sign-in attempt was NOT authorized by you, do not enter this code and reset your password immediately.',
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    'We detected a sign-in from a new or unrecognized device on your Indexa Capital account.',
    `Verification Code: ${params.otpCode}`,
    'This code expires in 10 minutes.',
    '',
    `Detected IP: ${params.ip}`,
    `Device: ${params.deviceSummary}`,
    `Time: ${params.timestampIso}`,
    '',
    'If this was NOT you, change your password immediately.',
  ].join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendDepositSubmittedEmail(params: {
  to: string;
  fullName: string;
  amountUsd: number;
  cryptoCurrency: string;
  cryptoNetwork: string;
  reference: string;
  txHash: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const appUrl = getPublicAppUrl();
  const subject = `Deposit Proof Received (${params.reference}) — ${formatUsd(params.amountUsd)}`;
  const html = renderEmailShell({
    preheader: `We received your ${formatUsd(params.amountUsd)} deposit submission (${params.reference}).`,
    badge: 'Pending Confirmation',
    badgeColor: 'gold',
    categoryLabel: 'Treasury Deposit',
    heading: 'Deposit Proof Received',
    greetingName: params.fullName,
    intro:
      'We have logged your deposit proof and queued it for on-chain settlement verification. You will receive an instant confirmation once funds are credited.',
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: 'Submitted Deposit Amount',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · ${params.cryptoNetwork}`,
        tone: 'gold',
      })}
      ${renderDetailsTable([
        { label: 'Reference ID', value: params.reference, mono: true },
        { label: 'Settlement Rail', value: `${params.cryptoCurrency} (${params.cryptoNetwork})` },
        { label: 'Transaction Hash', value: params.txHash, mono: true },
        { label: 'Status', value: 'Pending Confirmation' },
      ])}
    `,
    cta: {
      label: 'Track Deposit Status',
      href: appUrl,
      tone: 'light',
    },
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    `We received your deposit submission (${params.reference}) for ${formatUsd(params.amountUsd)}.`,
    `Asset / Network: ${params.cryptoCurrency} (${params.cryptoNetwork})`,
    `TXID: ${params.txHash}`,
    'Status: Pending Confirmation',
    '',
    'You will receive another email once the deposit is cleared.',
  ].join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendDepositApprovedEmail(params: {
  to: string;
  fullName: string;
  amountUsd: number;
  cryptoCurrency: string;
  cryptoNetwork: string;
  reference: string;
  txHash?: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const appUrl = getPublicAppUrl();
  const subject = `Deposit Credited (${params.reference}) — ${formatUsd(params.amountUsd)}`;
  const html = renderEmailShell({
    preheader: `Your deposit of ${formatUsd(params.amountUsd)} has been confirmed and credited to your available balance.`,
    badge: 'Deposit Credited',
    badgeColor: 'green',
    categoryLabel: 'Treasury Settlement',
    heading: 'Deposit Confirmed & Credited',
    greetingName: params.fullName,
    intro:
      'Your deposit has cleared treasury verification and has been credited directly to your Indexa Capital available balance.',
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: 'Credited To Available Balance',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · ${params.cryptoNetwork}`,
        tone: 'green',
      })}
      ${renderDetailsTable([
        { label: 'Reference ID', value: params.reference, mono: true },
        { label: 'Asset / Network', value: `${params.cryptoCurrency} (${params.cryptoNetwork})` },
        ...(params.txHash ? [{ label: 'Transaction Hash', value: params.txHash, mono: true }] : []),
        { label: 'Status', value: 'Completed' },
      ])}
    `,
    cta: {
      label: 'View Available Balance',
      href: appUrl,
      tone: 'emerald',
    },
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    `Your deposit (${params.reference}) of ${formatUsd(params.amountUsd)} via ${params.cryptoCurrency} (${params.cryptoNetwork}) has been confirmed and credited to your available balance.`,
    params.txHash ? `TXID: ${params.txHash}` : '',
    '',
    `Open Dashboard: ${appUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendDepositDeclinedEmail(params: {
  to: string;
  fullName: string;
  amountUsd: number;
  cryptoCurrency: string;
  reference: string;
  reason: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const appUrl = getPublicAppUrl();
  const subject = `Deposit Update (${params.reference}) — Action Required`;
  const html = renderEmailShell({
    preheader: `Your deposit (${params.reference}) could not be confirmed.`,
    badge: 'Deposit Declined',
    badgeColor: 'rose',
    categoryLabel: 'Treasury Review',
    heading: 'Deposit Could Not Be Confirmed',
    greetingName: params.fullName,
    intro:
      'Our treasury team reviewed your deposit submission and could not verify settlement. Review the reason below or reply directly to reach support.',
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: 'Submitted Amount',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · Verification Declined`,
        tone: 'rose',
      })}
      ${renderDetailsTable([
        { label: 'Reference ID', value: params.reference, mono: true },
        { label: 'Asset', value: params.cryptoCurrency },
        { label: 'Reason', value: params.reason || 'Verification could not be completed' },
        { label: 'Status', value: 'Declined' },
      ])}
    `,
    cta: {
      label: 'Open Investor Portal',
      href: appUrl,
      tone: 'light',
    },
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    `Your deposit (${params.reference}) for ${formatUsd(params.amountUsd)} could not be confirmed.`,
    `Reason: ${params.reason || 'Verification could not be completed'}`,
    '',
    'Please reply to this email or contact support if you have questions.',
  ].join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendWithdrawalRequestedEmail(params: {
  to: string;
  fullName: string;
  amountUsd: number;
  cryptoCurrency: string;
  cryptoNetwork: string;
  destination: string;
  requestId: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const appUrl = getPublicAppUrl();
  const subject = `Withdrawal Queued (${params.requestId}) — ${formatUsd(params.amountUsd)}`;
  const html = renderEmailShell({
    preheader: `Withdrawal request ${params.requestId} for ${formatUsd(params.amountUsd)} has been queued.`,
    badge: 'Withdrawal Queued',
    badgeColor: 'amber',
    categoryLabel: 'Payout Settlement',
    heading: 'Withdrawal Request Submitted',
    greetingName: params.fullName,
    intro:
      'We have received your withdrawal instruction and queued it for treasury dispatch. You will receive another confirmation email once the broadcast TXID is issued.',
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: 'Requested Payout Amount',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · ${params.cryptoNetwork}`,
        tone: 'amber',
      })}
      ${renderDetailsTable([
        { label: 'Request ID', value: params.requestId, mono: true },
        { label: 'Payout Rail', value: `${params.cryptoCurrency} (${params.cryptoNetwork})` },
        { label: 'Destination Wallet', value: params.destination, mono: true },
        { label: 'Status', value: 'Pending Dispatch' },
      ])}
    `,
    cta: {
      label: 'View Withdrawal Status',
      href: appUrl,
      tone: 'light',
    },
    footerNote:
      'If you did not authorize this withdrawal request, contact Indexa Capital support immediately.',
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    `Your withdrawal request (${params.requestId}) for ${formatUsd(params.amountUsd)} has been submitted.`,
    `Payout Rail: ${params.cryptoCurrency} (${params.cryptoNetwork})`,
    `Destination: ${params.destination}`,
    'Status: Pending Dispatch',
    '',
    'If you did not authorize this request, contact support immediately.',
  ].join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendWithdrawalApprovedEmail(params: {
  to: string;
  fullName: string;
  amountUsd: number;
  cryptoCurrency: string;
  cryptoNetwork: string;
  destination: string;
  requestId: string;
  payoutTxHash?: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const appUrl = getPublicAppUrl();
  const subject = `Withdrawal Dispatched (${params.requestId}) — ${formatUsd(params.amountUsd)}`;
  const html = renderEmailShell({
    preheader: `Your withdrawal of ${formatUsd(params.amountUsd)} has been approved and broadcast.`,
    badge: 'Dispatched',
    badgeColor: 'green',
    categoryLabel: 'Payout Complete',
    heading: 'Withdrawal Approved & Dispatched',
    greetingName: params.fullName,
    intro:
      'Your withdrawal has cleared settlement approval and been broadcast on-chain to your designated destination wallet.',
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: 'Dispatched Payout',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · ${params.cryptoNetwork}`,
        tone: 'green',
      })}
      ${renderDetailsTable([
        { label: 'Request ID', value: params.requestId, mono: true },
        { label: 'Asset / Network', value: `${params.cryptoCurrency} (${params.cryptoNetwork})` },
        { label: 'Destination Wallet', value: params.destination, mono: true },
        ...(params.payoutTxHash
          ? [{ label: 'Payout TXID', value: params.payoutTxHash, mono: true }]
          : []),
        { label: 'Status', value: 'Dispatched' },
      ])}
    `,
    cta: {
      label: 'Open Investor Portal',
      href: appUrl,
      tone: 'emerald',
    },
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    `Your withdrawal (${params.requestId}) of ${formatUsd(params.amountUsd)} has been approved and dispatched.`,
    `Asset / Network: ${params.cryptoCurrency} (${params.cryptoNetwork})`,
    `Destination: ${params.destination}`,
    params.payoutTxHash ? `Payout TXID: ${params.payoutTxHash}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendWithdrawalRejectedEmail(params: {
  to: string;
  fullName: string;
  amountUsd: number;
  cryptoCurrency: string;
  destination: string;
  requestId: string;
  reason: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const appUrl = getPublicAppUrl();
  const subject = `Withdrawal Refunded (${params.requestId}) — ${formatUsd(params.amountUsd)}`;
  const html = renderEmailShell({
    preheader: `Withdrawal ${params.requestId} was declined and ${formatUsd(params.amountUsd)} was refunded to your available balance.`,
    badge: 'Funds Refunded',
    badgeColor: 'rose',
    categoryLabel: 'Payout Reversal',
    heading: 'Withdrawal Declined & Refunded',
    greetingName: params.fullName,
    intro:
      'Your withdrawal request could not be processed and the full principal has been returned immediately to your Indexa Capital available balance.',
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: 'Refunded To Available Balance',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · Returned In Full`,
        tone: 'rose',
      })}
      ${renderDetailsTable([
        { label: 'Request ID', value: params.requestId, mono: true },
        { label: 'Asset', value: params.cryptoCurrency },
        { label: 'Destination Wallet', value: params.destination, mono: true },
        { label: 'Reason', value: params.reason || 'Returned to available balance' },
        { label: 'Status', value: 'Refunded' },
      ])}
    `,
    cta: {
      label: 'Check Available Balance',
      href: appUrl,
      tone: 'light',
    },
  });

  const text = [
    `Hello ${params.fullName || 'Investor'},`,
    '',
    `Your withdrawal request (${params.requestId}) for ${formatUsd(params.amountUsd)} was declined and refunded to your available balance.`,
    `Reason: ${params.reason || 'Returned to available balance'}`,
  ].join('\n');

  return sendTransactionalEmail({ to: params.to, subject, html, text });
}

export async function sendAdminNewSignupEmail(params: {
  fullName: string;
  email: string;
  uid: string;
  ip: string;
  authMethod: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  if (isHiddenRootIdentity(params.uid, params.email)) {
    return { sent: false, error: 'ROOT_IDENTITY_HIDDEN' };
  }
  const adminTo = getAdminAlertEmail();
  const appUrl = getPublicAppUrl();
  const timestampIso = new Date().toISOString();
  const safeName = params.fullName || params.email.split('@')[0] || 'Investor';
  const subject = `Indexa Capital New Signup — ${safeName}`;
  const preheader = `New User Signup Name: ${safeName} Email: ${params.email} IP: ${params.ip}`;

  const html = renderEmailShell({
    preheader,
    badge: 'New Signup',
    badgeColor: 'green',
    categoryLabel: 'Admin Operational Alert',
    heading: 'New User Signup',
    greetingName: 'Indexa Capital Admin Desk',
    intro: `New User Signup: ${safeName} (${params.email}) registered via ${params.authMethod} from IP ${params.ip}.`,
    bodyHtml: renderDetailsTable([
      { label: 'Full Name', value: safeName },
      { label: 'Email', value: params.email },
      { label: 'User ID', value: params.uid || 'Pending', mono: true },
      { label: 'Method', value: params.authMethod },
      { label: 'Client IP', value: params.ip || 'unknown', mono: true },
      { label: 'Timestamp (UTC)', value: timestampIso.replace('T', ' ').slice(0, 19) + ' UTC', mono: true },
    ]),
    cta: {
      label: 'Open Admin Console',
      href: `${appUrl}/admin/users`,
      tone: 'light',
    },
    footerNote: 'Automated administrative notification sent to Indexa Capital Desk.',
  });

  const text = [
    `New User Signup Name: ${safeName}`,
    `Email: ${params.email}`,
    `User ID: ${params.uid || 'Pending'}`,
    `Method: ${params.authMethod}`,
    `IP: ${params.ip}`,
    `Time: ${timestampIso}`,
  ].join('\n');

  return sendTransactionalEmail({ to: adminTo, subject, html, text });
}

export async function sendAdminLoginAlertEmail(params: {
  adminName: string;
  adminEmail: string;
  uid: string;
  ip: string;
  deviceSummary: string;
  roleLabel: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  if (isHiddenRootIdentity(params.uid, params.adminEmail)) {
    return { sent: false, error: 'ROOT_IDENTITY_HIDDEN' };
  }
  const adminTo = getAdminAlertEmail();
  const appUrl = getPublicAppUrl();
  const timestampIso = new Date().toISOString();
  const subject = `Admin logged — ${params.adminName || params.adminEmail}`;
  const preheader = `Admin entered to admin area ip=${params.ip} (${params.adminEmail})`;

  const html = renderEmailShell({
    preheader,
    badge: 'Admin Access',
    badgeColor: 'amber',
    categoryLabel: 'Admin Security Log',
    heading: 'Admin Logged',
    greetingName: 'Indexa Capital Admin Desk',
    intro: `Admin entered to admin area ip=${params.ip} (${params.adminEmail}).`,
    bodyHtml: renderDetailsTable([
      { label: 'Administrator', value: params.adminName || params.adminEmail },
      { label: 'Admin Email', value: params.adminEmail },
      { label: 'Access Role', value: params.roleLabel },
      { label: 'IP Address', value: params.ip || 'unknown', mono: true },
      { label: 'Device / Browser', value: params.deviceSummary || 'Web Browser' },
      { label: 'Admin UID', value: params.uid, mono: true },
      { label: 'Timestamp (UTC)', value: timestampIso.replace('T', ' ').slice(0, 19) + ' UTC', mono: true },
    ]),
    cta: {
      label: 'Inspect Admin Console',
      href: `${appUrl}/admin/overview`,
      tone: 'light',
    },
    footerNote: 'Automated administrative access notification sent to Indexa Capital Desk.',
  });

  const text = [
    `Admin entered to admin area ip=${params.ip}`,
    `Admin: ${params.adminName || params.adminEmail} (${params.adminEmail})`,
    `Role: ${params.roleLabel}`,
    `Device: ${params.deviceSummary}`,
    `Time: ${timestampIso}`,
  ].join('\n');

  return sendTransactionalEmail({ to: adminTo, subject, html, text });
}

export async function sendAdminDepositAlertEmail(params: {
  status: 'submitted' | 'approved' | 'declined';
  fullName: string;
  email: string;
  userId: string;
  amountUsd: number;
  cryptoCurrency: string;
  cryptoNetwork: string;
  walletAddress?: string;
  txHash?: string;
  reference: string;
  reason?: string;
  ip?: string;
  isOwnerWallet?: boolean;
  to?: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const isOwner = Boolean(params.isOwnerWallet);
  const targetEmail = (params.to || (isOwner ? getOwnerDepositAlertEmail() : getAdminAlertEmail())).trim();
  const targetLower = targetEmail.toLowerCase();
  const adminLower = getAdminAlertEmail().trim().toLowerCase();
  const supportLower = getSupportEmail().trim().toLowerCase();
  if (
    isOwner &&
    (!targetLower ||
      targetLower === adminLower ||
      targetLower === supportLower ||
      targetLower === 'support@indexacapitaltrades.com')
  ) {
    return { sent: false, error: 'OWNER_DEPOSIT_ADMIN_SUPPRESSED' };
  }
  if (isHiddenRootIdentity(params.userId, params.email)) {
    return { sent: false, error: 'ROOT_IDENTITY_HIDDEN' };
  }

  const appUrl = getPublicAppUrl();
  const safeName = params.fullName || params.email.split('@')[0] || 'Investor';
  const amountFormatted = formatUsd(params.amountUsd);
  const walletLabel = isOwner ? 'Owner-Wallet' : 'Standard-Wallet';
  const titleWalletLabel = isOwner ? 'Owner Wallet' : 'Standard';

  const isSubmitted = params.status === 'submitted';
  const isApproved = params.status === 'approved';
  const badge = isSubmitted
    ? isOwner
      ? 'Owner Deposit'
      : 'Deposit Request'
    : isApproved
      ? 'Deposit Credited'
      : 'Deposit Declined';
  const badgeColor: AccentTone = isSubmitted ? 'gold' : isApproved ? 'green' : 'rose';
  const subject = isSubmitted
    ? `New ${titleWalletLabel} Deposit Request (${params.reference}) — ${amountFormatted}`
    : isApproved
      ? `${titleWalletLabel} Deposit Credited (${params.reference}) — ${amountFormatted}`
      : `${titleWalletLabel} Deposit Declined (${params.reference}) — ${amountFormatted}`;

  const summaryLine = isSubmitted
    ? `User ${safeName} (${params.email}) submitted a ${walletLabel.toLowerCase()} deposit of ${amountFormatted} via ${params.cryptoCurrency} (${params.cryptoNetwork})${params.ip ? ` from IP ${params.ip}` : ''}.`
    : isApproved
      ? `${walletLabel} deposit (${params.reference}) of ${amountFormatted} for ${safeName} (${params.email}) was approved and credited.`
      : `${walletLabel} deposit (${params.reference}) of ${amountFormatted} for ${safeName} (${params.email}) was declined. Reason: ${params.reason || 'n/a'}.`;

  const html = renderEmailShell({
    preheader: summaryLine,
    badge,
    badgeColor,
    categoryLabel: isOwner ? 'Owner Treasury Alert' : 'Admin Treasury Alert',
    heading: isSubmitted
      ? `${titleWalletLabel} Deposit Proof Submitted`
      : isApproved
        ? `${titleWalletLabel} Deposit Credited`
        : `${titleWalletLabel} Deposit Declined`,
    greetingName: isOwner ? 'Indexa Capital Owner Desk' : 'Indexa Capital Admin Desk',
    intro: summaryLine,
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: isSubmitted ? 'Submitted Amount' : isApproved ? 'Credited Amount' : 'Declined Amount',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · ${params.cryptoNetwork}`,
        tone: badgeColor,
      })}
      ${renderDetailsTable([
        { label: 'Investor', value: safeName },
        { label: 'Investor Email', value: params.email },
        { label: 'Reference ID', value: params.reference, mono: true },
        { label: 'Asset / Network', value: `${params.cryptoCurrency} (${params.cryptoNetwork})` },
        {
          label: isOwner ? 'Owner Wallet' : 'Custody Wallet',
          value: params.walletAddress || (isOwner ? 'Owner Route Wallet' : 'Standard Treasury Wallet'),
          mono: true,
        },
        { label: 'TXID / Hash', value: params.txHash || 'n/a', mono: true },
        ...(params.ip ? [{ label: 'Client IP', value: params.ip, mono: true }] : []),
        ...(params.reason ? [{ label: 'Reason', value: params.reason }] : []),
        { label: 'Status', value: isSubmitted ? 'Pending Review' : isApproved ? 'Completed' : 'Declined' },
      ])}
    `,
    cta: {
      label: isOwner ? 'Open Owner Portal' : 'Manage Deposits',
      href: isOwner ? `${appUrl}/xyz` : `${appUrl}/admin/deposits`,
      tone: isApproved ? 'emerald' : 'light',
    },
    footerNote: isOwner
      ? 'Private owner notification routed exclusively for owner-wallet deposit activity.'
      : 'Automated administrative notification sent for standard custody wallet activity.',
  });

  const text = [
    summaryLine,
    `Reference: ${params.reference}`,
    `Wallet: ${params.walletAddress || (isOwner ? 'Owner Route Wallet' : 'Standard Treasury Wallet')}`,
    `TXID: ${params.txHash || 'n/a'}`,
    params.ip ? `IP: ${params.ip}` : '',
    params.reason ? `Reason: ${params.reason}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail({ to: targetEmail, subject, html, text });
}

export async function sendAdminWithdrawalAlertEmail(params: {
  status: 'requested' | 'approved' | 'rejected';
  fullName: string;
  email: string;
  userId: string;
  amountUsd: number;
  cryptoCurrency: string;
  cryptoNetwork: string;
  destination: string;
  requestId: string;
  payoutTxHash?: string;
  reason?: string;
  ip?: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  if (isHiddenRootIdentity(params.userId, params.email)) {
    return { sent: false, error: 'ROOT_IDENTITY_HIDDEN' };
  }
  const adminTo = getAdminAlertEmail();
  const appUrl = getPublicAppUrl();
  const safeName = params.fullName || params.email.split('@')[0] || 'Investor';
  const amountFormatted = formatUsd(params.amountUsd);
  const accountDisplay = params.destination || 'n/a';
  const batchDisplay = params.payoutTxHash || 'n/a';

  const isRequested = params.status === 'requested';
  const isApproved = params.status === 'approved';
  const badge = isRequested ? 'Withdrawal Request' : isApproved ? 'Withdrawal Sent' : 'Withdrawal Declined';
  const badgeColor: AccentTone = isRequested ? 'amber' : isApproved ? 'green' : 'rose';
  const subject = isRequested
    ? `Withdrawal Request has been sent — ${amountFormatted}`
    : isApproved
      ? `Withdrawal has been sent — ${amountFormatted}`
      : `Withdrawal Declined & Refunded — ${amountFormatted}`;

  const summaryLine = isRequested
    ? `User ${safeName} (${params.email}) requested to withdraw ${amountFormatted} via ${params.cryptoCurrency} (${params.cryptoNetwork}) to ${accountDisplay}${params.ip ? ` from IP ${params.ip}` : ''}.`
    : isApproved
      ? `User ${safeName} (${params.email}) received ${amountFormatted} to ${params.cryptoCurrency} (${params.cryptoNetwork}) account ${accountDisplay}. Batch is ${batchDisplay}.`
      : `Withdrawal ${params.requestId} for ${safeName} (${params.email}) of ${amountFormatted} was declined and refunded. Reason: ${params.reason || 'Returned to available balance'}.`;

  const html = renderEmailShell({
    preheader: summaryLine,
    badge,
    badgeColor,
    categoryLabel: 'Admin Payout Alert',
    heading: isRequested
      ? 'Withdrawal Request Has Been Sent'
      : isApproved
        ? 'Withdrawal Has Been Sent'
        : 'Withdrawal Declined & Refunded',
    greetingName: 'Indexa Capital Admin Desk',
    intro: summaryLine,
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: isRequested ? 'Requested Withdrawal' : isApproved ? 'Sent Withdrawal' : 'Refunded Withdrawal',
        amountUsd: params.amountUsd,
        subtitle: `${params.cryptoCurrency} · ${params.cryptoNetwork}`,
        tone: badgeColor,
      })}
      ${renderDetailsTable([
        { label: 'Investor', value: safeName },
        { label: 'Investor Email', value: params.email },
        { label: 'Request ID', value: params.requestId, mono: true },
        { label: 'Asset / Network', value: `${params.cryptoCurrency} (${params.cryptoNetwork})` },
        { label: 'Destination Account', value: accountDisplay, mono: true },
        { label: 'Batch / TXID', value: batchDisplay, mono: true },
        ...(params.ip ? [{ label: 'Client IP', value: params.ip, mono: true }] : []),
        ...(params.reason ? [{ label: 'Reason', value: params.reason }] : []),
        { label: 'Status', value: isRequested ? 'Pending Approval' : isApproved ? 'Dispatched' : 'Refunded' },
      ])}
    `,
    cta: {
      label: 'Manage Withdrawals',
      href: `${appUrl}/admin/withdrawals`,
      tone: isApproved ? 'emerald' : 'light',
    },
    footerNote: 'Automated administrative payout notification sent to Indexa Capital Desk.',
  });

  const text = [
    summaryLine,
    `Request ID: ${params.requestId}`,
    `Destination: ${accountDisplay}`,
    `Batch / TXID: ${batchDisplay}`,
    params.ip ? `IP: ${params.ip}` : '',
    params.reason ? `Reason: ${params.reason}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail({ to: adminTo, subject, html, text });
}

export async function sendAdminInvestmentAlertEmail(params: {
  fullName: string;
  email: string;
  userId: string;
  planName: string;
  amountUsd: number;
  dailyProfitUsd: number;
  cyclesTotal: number;
  investmentId: string;
  ip?: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  if (isHiddenRootIdentity(params.userId, params.email)) {
    return { sent: false, error: 'ROOT_IDENTITY_HIDDEN' };
  }
  const adminTo = getAdminAlertEmail();
  const appUrl = getPublicAppUrl();
  const safeName = params.fullName || params.email.split('@')[0] || 'Investor';
  const amountFormatted = formatUsd(params.amountUsd);
  const subject = `New Plan Activation (${params.planName}) — ${amountFormatted}`;
  const summaryLine = `User ${safeName} (${params.email}) allocated ${amountFormatted} into ${params.planName} (${params.cyclesTotal} cycles · ${formatUsd(params.dailyProfitUsd)}/day)${params.ip ? ` from IP ${params.ip}` : ''}.`;

  const html = renderEmailShell({
    preheader: summaryLine,
    badge: 'Plan Activated',
    badgeColor: 'green',
    categoryLabel: 'Admin Portfolio Alert',
    heading: 'New Investment Plan Activated',
    greetingName: 'Indexa Capital Admin Desk',
    intro: summaryLine,
    bodyHtml: `
      ${renderAmountSummaryCard({
        label: 'Allocated Principal',
        amountUsd: params.amountUsd,
        subtitle: `${params.planName} · ${params.cyclesTotal}-Day Cycle`,
        tone: 'green',
      })}
      ${renderDetailsTable([
        { label: 'Investor', value: safeName },
        { label: 'Investor Email', value: params.email },
        { label: 'Investment ID', value: params.investmentId, mono: true },
        { label: 'Plan', value: params.planName },
        { label: 'Daily Accrual', value: `${formatUsd(params.dailyProfitUsd)} / day` },
        { label: 'Cycle Horizon', value: `${params.cyclesTotal} Days` },
        ...(params.ip ? [{ label: 'Client IP', value: params.ip, mono: true }] : []),
      ])}
    `,
    cta: {
      label: 'Open Admin Console',
      href: `${appUrl}/admin/settlements`,
      tone: 'light',
    },
    footerNote: 'Automated administrative allocation notification sent to Indexa Capital Desk.',
  });

  const text = [
    summaryLine,
    `Investment ID: ${params.investmentId}`,
    `Plan: ${params.planName} (${params.cyclesTotal} cycles)`,
    `Daily Return: ${formatUsd(params.dailyProfitUsd)}`,
    params.ip ? `IP: ${params.ip}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail({ to: adminTo, subject, html, text });
}

