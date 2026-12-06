const nodemailer = require('nodemailer');

/**
 * Sends an email. Priority:
 *  1. SendGrid (HTTP API)  - if SENDGRID_API_KEY is set
 *  2. Nodemailer + Gmail   - if EMAIL_USER / EMAIL_PASS are set
 *  3. Otherwise logs to the console (so development never breaks)
 */
module.exports = async function sendEmail({ to, subject, html }) {
  try {
    const from = process.env.EMAIL_FROM || `Showtime <${process.env.EMAIL_USER}>`;

    if (process.env.SENDGRID_API_KEY) {
      const senderEmail = (from.match(/<(.+)>/) || [null, from])[1];
      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: senderEmail, name: 'Showtime' },
          subject,
          content: [{ type: 'text/html', value: html }],
        }),
      });
      if (!res.ok) throw new Error(`SendGrid responded ${res.status}`);
      console.log(`Email sent via SendGrid to ${to}`);
      return;
    }

    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
      });
      await transporter.sendMail({ from, to, subject, html });
      console.log(`Email sent via Nodemailer to ${to}`);
      return;
    }

    console.log(`[email not configured] To: ${to} | Subject: ${subject}`);
  } catch (err) {
    // Never let an email failure break a booking
    console.error('Email failed:', err.message);
  }
};
