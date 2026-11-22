import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

// With no SMTP configured, emails are rendered to JSON and printed, so the project
// runs out of the box. Add SMTP details in .env (e.g. a Gmail app password or
// Mailtrap) to send real emails.
const transporter = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });

const escapeHtml = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function sendTicketEmail({ to, name, movieTitle, startsAt, screen, seats, ticketCode, qrPng }) {
  const when = new Date(startsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const info = await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject: `Your tickets for ${movieTitle} (${ticketCode})`,
    text: `Hi ${name},\n\nYour booking is confirmed.\nMovie: ${movieTitle}\nWhen: ${when}\nScreen: ${screen}\nSeats: ${seats.join(', ')}\nTicket code: ${ticketCode}\n\nShow the attached QR code at the entrance.`,
    html: `<p>Hi ${escapeHtml(name)},</p><p>Your booking is confirmed.</p>
      <ul><li><b>Movie:</b> ${escapeHtml(movieTitle)}</li><li><b>When:</b> ${when}</li><li><b>Screen:</b> ${screen}</li>
      <li><b>Seats:</b> ${seats.join(', ')}</li><li><b>Ticket code:</b> ${ticketCode}</li></ul>
      <p>Show this QR code at the entrance:</p><img src="cid:ticket-qr" alt="Ticket QR code" />`,
    attachments: [{ filename: `${ticketCode}.png`, content: qrPng, cid: 'ticket-qr' }],
  });

  if (!env.smtp.host) {
    console.log(`[email] (console mode) ticket ${ticketCode} for ${to}, seats ${seats.join(', ')}`);
  }
  return info;
}
