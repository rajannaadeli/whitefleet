/**
 * email.service.ts
 *
 * Transactional email via Gmail SMTP using Nodemailer.
 * All templates use inline HTML for broad client compatibility.
 */

import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

// ─── Transport ────────────────────────────────────────────────────────────────

function createTransport() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
}

// ─── Shared HTML wrapper ──────────────────────────────────────────────────────

function htmlWrapper(content: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WhiteFleet</title>
</head>
<body style="margin:0;padding:0;background:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f172a;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:560px;background:#1e293b;border-radius:16px;overflow:hidden;border:1px solid #334155;">
          <!-- Header -->
          <tr>
            <td style="background:#1e3a5f;padding:28px 32px;text-align:left;">
              <span style="display:inline-block;background:#3b82f6;color:#fff;font-weight:700;font-size:13px;letter-spacing:1.5px;padding:4px 12px;border-radius:6px;text-transform:uppercase;">WhiteFleet</span>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              ${content}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #334155;background:#0f172a;">
              <p style="margin:0;font-size:12px;color:#64748b;text-align:center;">
                WhiteFleet Workforce Management · Australia<br/>
                You received this because a company admin sent you an invitation.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function ctaButton(url: string, label: string): string {
  return `
    <table cellpadding="0" cellspacing="0" style="margin:24px 0;">
      <tr>
        <td style="background:#3b82f6;border-radius:10px;text-align:center;">
          <a href="${url}" style="display:inline-block;padding:14px 32px;color:#fff;font-size:15px;font-weight:600;text-decoration:none;letter-spacing:0.3px;">${label} →</a>
        </td>
      </tr>
    </table>`;
}

// ─── Template: New User Invitation ───────────────────────────────────────────

interface NewUserInviteOptions {
  toEmail: string;
  toFirstName?: string;
  companyName: string;
  role: string;
  inviteToken: string;
}

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    user: 'Employee', supervisor: 'Supervisor',
    accountant: 'Accountant', admin: 'Administrator',
  };
  return map[role] ?? 'Employee';
}

export async function sendNewUserInvitationEmail(opts: NewUserInviteOptions): Promise<void> {
  const registrationUrl = `${env.MOBILE_APP_URL}/sign-up?inviteToken=${opts.inviteToken}&email=${encodeURIComponent(opts.toEmail)}`;
  const greeting = opts.toFirstName ? `Hi ${opts.toFirstName},` : 'Hi there,';

  const html = htmlWrapper(`
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#f1f5f9;">You've been invited! 🎉</h1>
    <p style="margin:0 0 20px;font-size:14px;color:#94a3b8;">${greeting}</p>
    <p style="margin:0 0 20px;font-size:15px;color:#cbd5e1;line-height:1.6;">
      <strong style="color:#f1f5f9;">${opts.companyName}</strong> has invited you to join their team 
      as a <strong style="color:#3b82f6;">${roleLabel(opts.role)}</strong> on WhiteFleet — 
      Australia's workforce management platform.
    </p>

    <div style="background:#0f172a;border-radius:10px;padding:20px;margin:0 0 20px;">
      <p style="margin:0 0 12px;font-size:13px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:1px;">With WhiteFleet you can</p>
      <p style="margin:4px 0;font-size:14px;color:#94a3b8;">✓ &nbsp;Receive and complete tasks digitally</p>
      <p style="margin:4px 0;font-size:14px;color:#94a3b8;">✓ &nbsp;Track your earnings in real time</p>
      <p style="margin:4px 0;font-size:14px;color:#94a3b8;">✓ &nbsp;Store and share compliance documents</p>
      <p style="margin:4px 0;font-size:14px;color:#94a3b8;">✓ &nbsp;Work with multiple companies from one profile</p>
    </div>

    ${ctaButton(registrationUrl, 'Create Your Free Account')}

    <p style="margin:16px 0 0;font-size:12px;color:#475569;">
      Or copy this link: <br/>
      <span style="color:#3b82f6;word-break:break-all;">${registrationUrl}</span>
    </p>
    <p style="margin:16px 0 0;font-size:12px;color:#475569;">This invitation expires in 7 days.</p>
  `);

  const text = `${greeting}\n\n${opts.companyName} has invited you to join their team as ${roleLabel(opts.role)} on WhiteFleet.\n\nCreate your free account here:\n${registrationUrl}\n\nThis invitation expires in 7 days.`;

  const transport = createTransport();
  await transport.sendMail({
    from: env.SMTP_FROM,
    to: opts.toEmail,
    subject: `${opts.companyName} has invited you to join their team on WhiteFleet`,
    html,
    text,
  });

  console.log(`[Email] New-user invite sent to ${opts.toEmail} for company ${opts.companyName}`);
}

// ─── Template: Existing User Invitation ──────────────────────────────────────

interface ExistingUserInviteOptions {
  toEmail: string;
  toFirstName?: string;
  companyName: string;
  role: string;
}

export async function sendExistingUserInvitationEmail(opts: ExistingUserInviteOptions): Promise<void> {
  const appUrl = `${env.MOBILE_APP_URL}/invitations`;
  const greeting = opts.toFirstName ? `Hi ${opts.toFirstName},` : 'Hi there,';

  const html = htmlWrapper(`
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#f1f5f9;">New team invitation 📨</h1>
    <p style="margin:0 0 20px;font-size:14px;color:#94a3b8;">${greeting}</p>
    <p style="margin:0 0 20px;font-size:15px;color:#cbd5e1;line-height:1.6;">
      <strong style="color:#f1f5f9;">${opts.companyName}</strong> has sent you an invitation to join 
      their team as a <strong style="color:#3b82f6;">${roleLabel(opts.role)}</strong>.
    </p>

    <div style="background:#0f172a;border:1px solid #1d4ed8;border-radius:10px;padding:18px;margin:0 0 24px;">
      <p style="margin:0;font-size:14px;color:#93c5fd;">
        💡 &nbsp;Since you already have a WhiteFleet account, simply open the app 
        and go to your <strong>Invitations</strong> tab to accept.
      </p>
    </div>

    ${ctaButton(appUrl, 'Open WhiteFleet App')}

    <p style="margin:16px 0 0;font-size:12px;color:#475569;">
      If you don't want to join <strong style="color:#94a3b8;">${opts.companyName}</strong>, you can decline in the app. No action needed to ignore.
    </p>
  `);

  const text = `${greeting}\n\n${opts.companyName} has sent you an invitation to join their team as ${roleLabel(opts.role)} on WhiteFleet.\n\nOpen the app and go to your Invitations tab to accept:\n${appUrl}`;

  const transport = createTransport();
  await transport.sendMail({
    from: env.SMTP_FROM,
    to: opts.toEmail,
    subject: `${opts.companyName} wants you to join their team on WhiteFleet`,
    html,
    text,
  });

  console.log(`[Email] Existing-user invite sent to ${opts.toEmail} for company ${opts.companyName}`);
}

// ─── Template: Resend Invite ──────────────────────────────────────────────────

export async function resendInvitationEmail(opts: NewUserInviteOptions | (ExistingUserInviteOptions & { inviteToken?: string })): Promise<void> {
  if ('inviteToken' in opts && opts.inviteToken) {
    await sendNewUserInvitationEmail(opts as NewUserInviteOptions);
  } else {
    await sendExistingUserInvitationEmail(opts);
  }
}
