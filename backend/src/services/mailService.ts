/**
 * Outgoing email through Brevo SMTP (smtp-relay.brevo.com:587, STARTTLS).
 * Credentials come only from server/.env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM) and never leave the server.
 * If Brevo is not configured the app keeps working: inquiries are still saved and visible in Admin → Requests.
 */
import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const b = config.brevo;
/** Values still set to the "YOUR_…" placeholders count as not configured. */
const real = (v: string) => !!v && !/^YOUR_/i.test(v.trim());

/** SMTP login + sender are set: emails to clients can be sent. */
export const smtpReady = () => real(b.user) && real(b.key) && real(b.fromEmail);
/** ...and there is an address for the admin notifications. */
export const mailConfigured = () => smtpReady() && real(b.adminNotifyEmail);

const transports = new Map<number, Transporter>();
function getTransport(port = b.port) {
  let t = transports.get(port);
  if (!t) {
    t = nodemailer.createTransport({
      host: b.host,
      port,
      secure: port === 465,          // 587/2525 → STARTTLS, 465 → implicit TLS
      requireTLS: port !== 465,      // refuse to send credentials over an unencrypted connection
      auth: { user: b.user, pass: b.key },
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    transports.set(port, t);
  }
  return t;
}

/** Brevo also listens on 2525. Some hosts (e.g. Render's free plan) block outbound 25/465/587,
 *  so when the configured port cannot even be reached we retry once on 2525 with the same credentials. */
const FALLBACK_PORT = 2525;
const isNetworkError = (e: any) => ['ETIMEDOUT', 'ECONNECTION', 'ECONNREFUSED', 'ECONNRESET', 'ESOCKET', 'EDNS'].includes(e?.code);

/** SMTP error summary that is safe to log: code + server reply, never the credentials. */
const describe = (e: any) => [e?.code, e?.responseCode, (e?.response || e?.message || '').toString().slice(0, 200)].filter(Boolean).join(' ');
const hint = (e: any) => /unauthori[sz]ed ip/i.test(e?.response || e?.message || '')
  ? ' → Brevo is blocking this server\'s IP. In Brevo open Settings → Security → Authorised IPs and add this IP or deactivate the IP restriction.'
  : e?.code === 'EAUTH' ? ' → Brevo rejected the SMTP login: check SMTP_USER / SMTP_PASS in Brevo → SMTP & API.' : '';

type Mail = Parameters<Transporter['sendMail']>[0];
/** Sends one email; logs and returns false on failure (never throws, never logs secrets). */
async function deliver(kind: string, mail: Mail, toClient = false): Promise<boolean> {
  if (!(toClient ? smtpReady() : mailConfigured())) {
    logger.warn(`${kind}: no email sent — set SMTP_USER, SMTP_PASS and SMTP_FROM in server/.env.`);
    return false;
  }
  const ports = b.port === FALLBACK_PORT ? [b.port] : [b.port, FALLBACK_PORT];
  for (const port of ports) {
    try {
      const info = await getTransport(port).sendMail(mail);
      logger.info(`${kind}: email accepted by Brevo (port ${port}, id ${info.messageId}).`);
      return true;
    } catch (e) {
      const retry = port !== ports[ports.length - 1] && isNetworkError(e);
      logger.error(`${kind}: Brevo SMTP send failed on port ${port}: ${describe(e)}${hint(e)}${retry ? ` — retrying on port ${FALLBACK_PORT}` : ''}`);
      if (!retry) return false;
    }
  }
  return false;
}

/** Start-up check: logs whether the Brevo login works, so a broken setup is visible right away. */
export async function verifyMailOnStartup() {
  if (!mailConfigured()) { logger.warn('Email notifications are OFF: Brevo SMTP is not configured in server/.env.'); return; }
  for (const port of b.port === FALLBACK_PORT ? [b.port] : [b.port, FALLBACK_PORT]) {
    try { await getTransport(port).verify(); logger.info(`Brevo SMTP ready (port ${port}). Admin notifications go to CONTACT_ADMIN_EMAIL (or SMTP_FROM).`); return; }
    catch (e) { logger.error(`Brevo SMTP check failed on port ${port}: ${describe(e)}${hint(e)}`); if (!isNetworkError(e)) return; }
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Header values must be one line: strips CR/LF so nothing can be injected into the mail headers. */
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();

export interface ContactInquiry { name: string; email: string; subject: string; message: string; ip?: string }

/** Notifies the admin about a new Contact Us inquiry. Returns true if Brevo accepted the email. */
export async function sendContactNotification(q: ContactInquiry): Promise<boolean> {
  const subject = oneLine(`New inquiry: ${q.subject}`).slice(0, 200);
  const when = new Date().toLocaleString('en-IN', { timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata' });
  const text = [
    `New message from the ${b.fromName} Contact Us form`, '',
    `Name:    ${q.name}`, `Email:   ${q.email}`, `Subject: ${q.subject}`, `Time:    ${when}`, '',
    'Message:', q.message, '',
    'Reply to this email to answer the visitor directly. The inquiry is also saved in Admin → Contact Requests.',
  ].join('\n');
  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#64748b;font-size:13px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:6px 0;font-size:14px;color:#0f172a">${v}</td></tr>`;
  const html = `<!doctype html><html><body style="margin:0;background:#f7f7fb;font-family:Inter,Segoe UI,Arial,sans-serif">
  <div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#5734c4,#6a46e0 55%,#c026d3);padding:20px 24px;color:#fff">
      <div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.8">${esc(b.fromName)}</div>
      <div style="font-size:20px;font-weight:700;margin-top:4px">New contact inquiry</div>
    </div>
    <div style="padding:20px 24px">
      <table style="border-collapse:collapse;width:100%">
        ${row('Name', esc(q.name))}
        ${row('Email', `<a href="mailto:${esc(q.email)}" style="color:#6a46e0">${esc(q.email)}</a>`)}
        ${row('Subject', esc(q.subject))}
        ${row('Received', esc(when))}
      </table>
      <div style="margin-top:16px;padding:14px 16px;background:#f3f0ff;border-radius:12px;font-size:14px;line-height:1.6;color:#0f172a;white-space:pre-wrap">${esc(q.message)}</div>
      <p style="margin-top:16px;font-size:12px;color:#64748b">Reply to this email to answer the visitor directly. The inquiry is also saved in Admin → Contact Requests.</p>
    </div>
  </div></body></html>`;

  // never expose SMTP details to the visitor; the inquiry is already saved
  return deliver('Contact notification', {
    from: { name: oneLine(b.fromName), address: b.fromEmail },
    to: b.adminNotifyEmail,
    replyTo: { name: oneLine(q.name), address: q.email },
    subject, text, html,
  });
}

export interface SignupInfo { name: string; email: string; plan: string; status: string; createdAt: Date }

/** Notifies the admin about a new self-service sign-up (free / trial account). */
export async function sendSignupNotification(u: SignupInfo): Promise<boolean> {
  const when = u.createdAt.toLocaleString('en-IN', { timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata' });
  const rows: [string, string][] = [['Name', u.name], ['Email', u.email], ['Registered', when], ['Plan', u.plan], ['Status', u.status]];
  const text = [`New sign-up on ${b.fromName}`, '', ...rows.map(([k, v]) => `${(k + ':').padEnd(12)}${v}`), '',
    'Manage this account in Admin → Users.'].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f7f7fb;font-family:Inter,Segoe UI,Arial,sans-serif">
  <div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#5734c4,#6a46e0 55%,#c026d3);padding:20px 24px;color:#fff">
      <div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.8">${esc(b.fromName)}</div>
      <div style="font-size:20px;font-weight:700;margin-top:4px">New user registration</div>
    </div>
    <div style="padding:20px 24px"><table style="border-collapse:collapse;width:100%">
      ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#64748b;font-size:13px;white-space:nowrap">${k}</td><td style="padding:6px 0;font-size:14px;color:#0f172a">${esc(v)}</td></tr>`).join('')}
    </table><p style="margin-top:16px;font-size:12px;color:#64748b">Manage this account in Admin → Users.</p></div>
  </div></body></html>`;
  return deliver('Sign-up notification', {
    from: { name: oneLine(b.fromName), address: b.fromEmail },
    to: b.adminNotifyEmail,
    subject: oneLine(`New sign-up: ${u.name}`).slice(0, 200),
    text, html,
  });
}

/* ───────────── Emails to clients (account details, replies to their requests) ───────────── */

const NL = String.fromCharCode(10);
export const setPasswordUrl = (token: string) => `${config.publicAppUrl.replace(/\/+$/, '')}/set-password?token=${encodeURIComponent(token)}`;
const loginUrl = () => `${config.publicAppUrl.replace(/\/+$/, '')}/client/login`;

/** Shared branded layout for every email a client receives. `body` is already-escaped HTML. */
function clientHtml(title: string, body: string, cta?: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f2fb;font-family:Inter,Segoe UI,Arial,sans-serif">
  <div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #e7e3f5;border-radius:18px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#4c2bb8,#6a46e0 55%,#c026d3);padding:24px 28px;color:#fff">
      <div style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;opacity:.85">${esc(b.fromName)}</div>
      <div style="font-size:22px;font-weight:700;margin-top:6px">${esc(title)}</div>
    </div>
    <div style="padding:24px 28px;font-size:15px;line-height:1.65;color:#1e1b2e">${body}
      ${cta ? `<div style="margin:26px 0 6px"><a href="${esc(cta.url)}" style="display:inline-block;background:#6a46e0;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">${esc(cta.label)}</a></div>` : ''}
    </div>
    <div style="padding:14px 28px;background:#faf9fe;border-top:1px solid #eee9fb;font-size:12px;color:#7a7590">This email was sent by ${esc(b.fromName)}. If you did not expect it, you can ignore it.</div>
  </div></body></html>`;
}

export async function sendAccountCreatedEmail(u: { name: string; email: string; link: string; hours: number; note?: string }): Promise<boolean> {
  const note = u.note?.trim() ? `<p style="white-space:pre-wrap">${esc(u.note.trim())}</p>` : '';
  const html = clientHtml('Your account is ready', `<p>Hi ${esc(u.name)},</p>
    <p>Your ${esc(b.fromName)} account has been created for <b>${esc(u.email)}</b>.</p>
    <p>Click the button below to choose your own password. For your security we never send passwords by email.</p>
    ${note}<p style="color:#6b6585;font-size:13px">The link works once and expires in ${u.hours} hours. If it has expired, ask us for a new one.</p>`, { label: 'Set my password', url: u.link });
  const text = [`Hi ${u.name},`, '', `Your ${b.fromName} account has been created for ${u.email}.`, '', 'Choose your password here (works once, expires in ' + u.hours + ' hours):', u.link, '',
    ...(u.note?.trim() ? [u.note.trim(), ''] : []), 'For your security we never send passwords by email.'].join(NL);
  return deliver('Account email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    subject: oneLine(`Set up your ${b.fromName} account`), text, html }, true);
}

/** After the admin reset a password: a link to choose a new one (the password itself is never emailed). */
export async function sendPasswordResetEmail(u: { name: string; email: string; link: string; hours: number }): Promise<boolean> {
  const html = clientHtml('Choose a new password', `<p>Hi ${esc(u.name)},</p>
    <p>Your password has been reset and you were signed out on all devices. Click the button below to choose a new password.</p>
    <p style="color:#6b6585;font-size:13px">The link works once and expires in ${u.hours} hours. If you did not ask for this, please contact us.</p>`, { label: 'Choose new password', url: u.link });
  const text = [`Hi ${u.name},`, '', 'Your password has been reset. Choose a new one here (works once, expires in ' + u.hours + ' hours):', u.link].join(NL);
  return deliver('Password reset email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    subject: oneLine(`Choose a new ${b.fromName} password`), text, html }, true);
}

/** The admin's answer to a Contact Us / account-help request. */
export async function sendContactReplyEmail(r: { name: string; email: string; subject: string; reply: string; original: string }): Promise<boolean> {
  const html = clientHtml('Reply to your request', `<p>Hi ${esc(r.name)},</p>
    <div style="white-space:pre-wrap">${esc(r.reply)}</div>
    <div style="margin-top:22px;padding:12px 14px;border-left:3px solid #c9bdf5;background:#faf9fe;color:#6b6585;font-size:13px">
      <div style="font-weight:700;margin-bottom:4px">Your message${r.subject ? ` — ${esc(r.subject)}` : ''}</div>
      <div style="white-space:pre-wrap">${esc(r.original.slice(0, 1500))}</div></div>`);
  const text = [`Hi ${r.name},`, '', r.reply, '', '— Your message —', r.original.slice(0, 1500)].join(NL);
  return deliver('Contact reply', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: r.email,
    replyTo: b.adminNotifyEmail || b.fromEmail, subject: oneLine(r.subject ? `Re: ${r.subject}` : `Reply from ${b.fromName}`).slice(0, 200), text, html }, true);
}

/** Tells the client their plan is active (after the admin activated it). */
export async function sendPlanActivatedEmail(u: { name: string; email: string; plan: string; decks: number; price: string; until?: string | null }): Promise<boolean> {
  const url = loginUrl();
  const html = clientHtml('Your plan is active', `<p>Hi ${esc(u.name)},</p>
    <p>Your <b>${esc(u.plan)}</b> plan (${esc(u.price)}) is now active. You can create up to <b>${u.decks}</b> AI presentations in this plan${u.until ? `, valid until ${esc(u.until)}` : ''}.</p>
    <p>Thank you for choosing ${esc(b.fromName)}!</p>`, { label: 'Start creating', url });
  const text = [`Hi ${u.name},`, '', `Your ${u.plan} plan (${u.price}) is now active: up to ${u.decks} AI presentations in this plan${u.until ? `, valid until ${u.until}` : ''}.`, '', `Sign in: ${url}`].join(NL);
  return deliver('Plan activated email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    subject: oneLine(`Your ${u.plan} plan is active`), text, html }, true);
}

/** The 6-digit code a new user enters to confirm their email (sign-up). */
export async function sendOtpEmail(u: { name: string; email: string; code: string; minutes: number }): Promise<boolean> {
  const digits = u.code.split('').map((d) => `<span style="display:inline-block;width:40px;height:50px;line-height:50px;margin:0 3px;border-radius:10px;background:#f3f0ff;border:1px solid #d9cffb;font-size:26px;font-weight:800;color:#4c2bb8;text-align:center">${esc(d)}</span>`).join('');
  const html = clientHtml('Verify your email', `<p>Hi ${esc(u.name)},</p>
    <p>Welcome to ${esc(b.fromName)}! Enter this code to verify your email and start your free trial:</p>
    <div style="margin:22px 0;text-align:center">${digits}</div>
    <p style="color:#6b6585;font-size:13px">The code expires in ${u.minutes} minutes. Never share it with anyone — we will never ask for it.</p>`);
  const text = [`Hi ${u.name},`, '', `Your ${b.fromName} verification code is: ${u.code}`, '', `It expires in ${u.minutes} minutes. Never share it with anyone.`].join(NL);
  return deliver('Verification code email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    subject: oneLine(`${u.code} is your ${b.fromName} verification code`), text, html }, true);
}

/** "Congratulations": sent to the client right after an online payment activated their plan, with a short receipt. */
export async function sendPlanPurchasedEmail(u: {
  name: string; email: string; plan: string; decks: number; maxSlides: number; amount: string; until: string; paymentId: string; orderId: string; renewed: boolean;
}): Promise<boolean> {
  const url = loginUrl();
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#6b6585">${esc(k)}</td><td style="padding:6px 0;text-align:right;font-weight:600">${esc(v)}</td></tr>`;
  const html = clientHtml(`Congratulations, your ${u.plan} plan is active! 🎉`, `<p>Hi ${esc(u.name)},</p>
    <p>Congratulations! Your payment was successful and your <b>${esc(u.plan)}</b> plan is ${u.renewed ? 'renewed' : 'now active'}.
    You can create up to <b>${u.decks}</b> AI presentations with up to <b>${u.maxSlides}</b> slides each, until <b>${esc(u.until)}</b>.</p>
    <table style="width:100%;margin:18px 0;border-top:1px solid #eee;border-bottom:1px solid #eee;font-size:14px">
      ${row('Plan', u.plan)}${row('Amount paid', u.amount)}${row('Valid until', u.until)}${row('Payment ID', u.paymentId)}${row('Order ID', u.orderId)}
    </table>
    <p>Thank you for choosing ${esc(b.fromName)}. Keep this email as your receipt.</p>`, { label: 'Start creating', url });
  const text = [`Hi ${u.name},`, '', `Congratulations! Your payment was successful and your ${u.plan} plan is ${u.renewed ? 'renewed' : 'now active'}.`,
    `Up to ${u.decks} AI presentations (${u.maxSlides} slides each), valid until ${u.until}.`, '',
    `Amount paid: ${u.amount}`, `Payment ID: ${u.paymentId}`, `Order ID: ${u.orderId}`, '', `Start creating: ${url}`].join(NL);
  return deliver('Plan purchased email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    subject: oneLine(`🎉 Congratulations! Your ${u.plan} plan is active`), text, html }, true);
}

/** The 6-digit code that confirms the email address on a Contact Us / Contact admin message. */
export async function sendContactCodeEmail(u: { name: string; email: string; code: string; minutes: number }): Promise<boolean> {
  const digits = u.code.split('').map((d) => `<span style="display:inline-block;width:40px;height:50px;line-height:50px;margin:0 3px;border-radius:10px;background:#f3f0ff;border:1px solid #d9cffb;font-size:26px;font-weight:800;color:#4c2bb8;text-align:center">${esc(d)}</span>`).join('');
  const html = clientHtml('Confirm your email', `<p>Hi ${esc(u.name)},</p>
    <p>Enter this code on the contact form to confirm your email, and your message will be sent to our team:</p>
    <div style="margin:22px 0;text-align:center">${digits}</div>
    <p style="color:#6b6585;font-size:13px">The code expires in ${u.minutes} minutes. If you did not try to contact us, you can ignore this email.</p>`);
  const text = [`Hi ${u.name},`, '', `Your ${b.fromName} contact code is: ${u.code}`, '', `It expires in ${u.minutes} minutes. If you did not try to contact us, ignore this email.`].join(NL);
  return deliver('Contact code email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    subject: oneLine(`${u.code} is your ${b.fromName} contact code`), text, html }, true);
}

/** "Forgot password": the 6-digit code that lets the account owner choose a new password. */
export async function sendPasswordCodeEmail(u: { name: string; email: string; code: string; minutes: number }): Promise<boolean> {
  const digits = u.code.split('').map((d) => `<span style="display:inline-block;width:40px;height:50px;line-height:50px;margin:0 3px;border-radius:10px;background:#f3f0ff;border:1px solid #d9cffb;font-size:26px;font-weight:800;color:#4c2bb8;text-align:center">${esc(d)}</span>`).join('');
  const html = clientHtml('Reset your password', `<p>Hi ${esc(u.name)},</p>
    <p>We got a request to reset the password of your ${esc(b.fromName)} account. Enter this code on the reset page to choose a new password:</p>
    <div style="margin:22px 0;text-align:center">${digits}</div>
    <p style="color:#6b6585;font-size:13px">The code expires in ${u.minutes} minutes. If you did not ask for this, ignore this email: your password stays the same. Never share this code with anyone.</p>`);
  const text = [`Hi ${u.name},`, '', `Your ${b.fromName} password reset code is: ${u.code}`, '', `It expires in ${u.minutes} minutes. If you did not ask for this, ignore this email.`].join(NL);
  return deliver('Password reset code email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    subject: oneLine(`${u.code} is your ${b.fromName} password reset code`), text, html }, true);
}

/** The payment for a plan did not go through: what happened and what the client can do next. */
export async function sendPaymentFailedEmail(u: { name: string; email: string; plan: string; amount: string; reason: string; orderId: string }): Promise<boolean> {
  const url = `${loginUrl()}`;
  const html = clientHtml('Your payment did not go through', `<p>Hi ${esc(u.name)},</p>
    <p>Your payment of <b>${esc(u.amount)}</b> for the <b>${esc(u.plan)}</b> plan did not go through.</p>
    <p style="color:#6b6585">What the payment page said: ${esc(u.reason)}</p>
    <p>No plan was charged for this attempt. If money was taken from your account, it is safe: the bank returns it automatically within 5 to 7 working days, or we use it for your plan. Just reply to this email with the details.</p>
    <p>You can try again with another method (UPI, card, net banking or wallet), or choose <b>Request this plan</b> and our team will help you pay and switch it on.</p>
    <p style="color:#6b6585;font-size:13px">Reference: ${esc(u.orderId)}</p>`, { label: 'Try again', url });
  const text = [`Hi ${u.name},`, '', `Your payment of ${u.amount} for the ${u.plan} plan did not go through.`, `Reason: ${u.reason}`, '',
    'If money was taken from your account, it is safe: the bank returns it within 5 to 7 working days, or we use it for your plan. Reply to this email with the details.',
    'You can try again, or choose "Request this plan" and our team will help you.', '', `Reference: ${u.orderId}`, `Try again: ${url}`].join(NL);
  return deliver('Payment failed email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    replyTo: b.adminNotifyEmail || b.fromEmail, subject: oneLine(`Your ${u.plan} plan payment did not go through`), text, html }, true);
}

/** Confirms to the client that their plan request reached the team. */
export async function sendPlanRequestReceivedEmail(u: { name: string; email: string; plan: string; price: string }): Promise<boolean> {
  const html = clientHtml('We got your plan request', `<p>Hi ${esc(u.name)},</p>
    <p>Thanks! We received your request for the <b>${esc(u.plan)}</b> plan (${esc(u.price)}).</p>
    <p>Our team will contact you soon by email or phone to help you pay and switch the plan on. You'll get another email the moment it is active.</p>
    <p>Questions? Just reply to this email.</p>`, { label: 'Open PPTStudio', url: loginUrl() });
  const text = [`Hi ${u.name},`, '', `We received your request for the ${u.plan} plan (${u.price}).`, 'Our team will contact you soon to help you pay and switch it on. You will get another email when it is active.'].join(NL);
  return deliver('Plan request email', { from: { name: oneLine(b.fromName), address: b.fromEmail }, to: u.email,
    replyTo: b.adminNotifyEmail || b.fromEmail, subject: oneLine(`We got your ${u.plan} plan request`), text, html }, true);
}
