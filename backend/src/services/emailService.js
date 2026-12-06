import nodemailer from 'nodemailer';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const sanitizeHeaderValue = (value) =>
  String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const isValidEmail = (email) => {
  if (typeof email !== 'string') return false;
  if (/[\r\n]/.test(email)) return false;
  return EMAIL_REGEX.test(email.trim());
};

const getSmtpConfig = () => {
  const host = (process.env.SMTP_HOST || '').trim();
  const portRaw = (process.env.SMTP_PORT || '').trim();
  const port = portRaw ? Number(portRaw) : 0;
  const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true';
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  const fromName = sanitizeHeaderValue(process.env.SMTP_FROM_NAME || 'Taxora') || 'Taxora';
  const fromEmail = sanitizeHeaderValue(process.env.SMTP_FROM_EMAIL || '');

  return { host, port, secure, user, pass, fromName, fromEmail };
};

export const isSmtpConfigured = () => {
  const { host, port, user, pass, fromEmail } = getSmtpConfig();
  return Boolean(
    host &&
      Number.isFinite(port) &&
      port > 0 &&
      user &&
      pass &&
      isValidEmail(fromEmail)
  );
};

export const mapSmtpError = (err) => {
  const code = String(err?.code || '').toUpperCase();
  const responseCode = Number(err?.responseCode || 0);
  const msg = String(err?.message || '').toLowerCase();

  if (code === 'SMTP_NOT_CONFIGURED') {
    return {
      code: 'SMTP_NOT_CONFIGURED',
      message:
        'SMTP is not configured. Please configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM_EMAIL.',
    };
  }

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534 || msg.includes('invalid login') || msg.includes('username and password not accepted')) {
    return {
      code: 'SMTP_AUTH_FAILED',
      message: 'Gmail SMTP authentication failed. Please verify your Gmail address and Google App Password.',
    };
  }

  if (code === 'ETIMEDOUT' || msg.includes('timeout') || msg.includes('timed out')) {
    return {
      code: 'SMTP_TIMEOUT',
      message: 'SMTP connection timed out while reaching the mail server.',
    };
  }

  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EHOSTUNREACH' ||
    code === 'ESOCKET' ||
    code === 'ECONNRESET'
  ) {
    return {
      code: 'SMTP_CONNECTION_FAILED',
      message: 'Unable to connect to the SMTP server. Please check SMTP_HOST, SMTP_PORT, and SMTP_SECURE.',
    };
  }

  return {
    code: 'SMTP_ERROR',
    message: 'SMTP verification or email delivery failed.',
  };
};

export const createTransporter = () => {
  const { host, port, secure, user, pass } = getSmtpConfig();
  if (!isSmtpConfigured()) {
    const err = new Error('SMTP is not configured.');
    err.code = 'SMTP_NOT_CONFIGURED';
    throw err;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
};

export const verifySmtpConnection = async (customTransporter = null) => {
  const transporter = customTransporter || createTransporter();
  await transporter.verify();
  return { ok: true };
};

const formatFromAddress = () => {
  const { fromName, fromEmail } = getSmtpConfig();
  const safeEmail = isValidEmail(fromEmail) ? fromEmail : 'no-reply@taxora.local';
  const safeName = sanitizeHeaderValue(fromName) || 'Taxora';
  return `"${safeName.replace(/"/g, '')}" <${safeEmail}>`;
};

export const buildInvitationEmailTemplate = ({
  clientName,
  activationUrl,
  expiresInHours = 24,
  firmName = 'Taxora',
}) => {
  const safeName = sanitizeHeaderValue(clientName) || 'Client';
  const safeFirm = sanitizeHeaderValue(firmName) || 'Taxora';
  const htmlName = escapeHtml(safeName);
  const htmlFirm = escapeHtml(safeFirm);
  const htmlUrl = escapeHtml(activationUrl);
  const expiryText = `${expiresInHours} hour${expiresInHours === 1 ? '' : 's'}`;

  const subject = `You're Invited to ${safeFirm} – Activate Your Client Account`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
          <tr>
            <td style="background-color:#0f172a;padding:24px 32px;">
              <span style="font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">${htmlFirm}</span>
              <span style="display:inline-block;margin-left:8px;font-size:12px;color:#94a3b8;font-weight:500;">Client Portal</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px 0;font-size:20px;line-height:1.35;font-weight:700;color:#0f172a;">
                Activate your client portal account
              </h1>
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
                Hello ${htmlName},
              </p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#334155;">
                You have been invited to access the <strong>${htmlFirm}</strong> Client Portal, where you can securely view and download your tax and compliance documents.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
                <tr>
                  <td align="center" style="border-radius:8px;background-color:#2563eb;">
                    <a href="${htmlUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                      Activate Client Account
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#475569;">
                This invitation link will expire in <strong>${escapeHtml(expiryText)}</strong> and can only be used once.
              </p>
              <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#64748b;">
                If the button above does not work, copy and paste the link below into your browser:
              </p>
              <p style="margin:0 0 24px 0;padding:12px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:12px;line-height:1.5;color:#334155;word-break:break-all;">
                ${htmlUrl}
              </p>
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 20px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                If you were not expecting this invitation, you can safely ignore this email. No account will be activated unless you set a password using the link above.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                Sent by ${htmlFirm} Client Portal
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Hello ${safeName},`,
    '',
    `You have been invited to access the ${safeFirm} Client Portal, where you can securely view and download your tax and compliance documents.`,
    '',
    'Activate your account by opening the link below:',
    activationUrl,
    '',
    `This invitation link will expire in ${expiryText} and can only be used once.`,
    '',
    'If you were not expecting this invitation, you can safely ignore this email.',
  ].join('\n');

  return { subject, html, text };
};

export const sendClientInvitationEmail = async (
  { to, clientName, activationUrl, expiresInHours = 24, firmName },
  { transporter: customTransporter } = {}
) => {
  const sanitizedTo = sanitizeHeaderValue(to);
  if (!isValidEmail(sanitizedTo)) {
    const err = new Error('Invalid recipient email address.');
    err.code = 'INVALID_RECIPIENT_EMAIL';
    throw err;
  }

  if (!activationUrl || typeof activationUrl !== 'string' || /[\r\n]/.test(activationUrl)) {
    const err = new Error('Invalid activation URL.');
    err.code = 'INVALID_ACTIVATION_URL';
    throw err;
  }

  const transporter = customTransporter || createTransporter();
  const resolvedFirmName =
    sanitizeHeaderValue(firmName || process.env.SMTP_FROM_NAME || 'Taxora') || 'Taxora';

  const { subject, html, text } = buildInvitationEmailTemplate({
    clientName,
    activationUrl,
    expiresInHours,
    firmName: resolvedFirmName,
  });

  const info = await transporter.sendMail({
    from: formatFromAddress(),
    to: sanitizedTo,
    subject: sanitizeHeaderValue(subject),
    html,
    text,
  });

  return {
    sent: true,
    messageId: info && info.messageId ? String(info.messageId) : null,
  };
};

// Prepared for future password reset notifications
export const sendPasswordResetEmail = async (
  { to, userName, resetUrl, expiresInMinutes = 30, firmName },
  { transporter: customTransporter } = {}
) => {
  const sanitizedTo = sanitizeHeaderValue(to);
  if (!isValidEmail(sanitizedTo)) {
    const err = new Error('Invalid recipient email address.');
    err.code = 'INVALID_RECIPIENT_EMAIL';
    throw err;
  }
  if (!resetUrl || typeof resetUrl !== 'string' || /[\r\n]/.test(resetUrl)) {
    const err = new Error('Invalid reset URL.');
    err.code = 'INVALID_RESET_URL';
    throw err;
  }

  const transporter = customTransporter || createTransporter();
  const safeFirm = sanitizeHeaderValue(firmName || process.env.SMTP_FROM_NAME || 'Taxora') || 'Taxora';
  const safeName = sanitizeHeaderValue(userName) || 'User';
  const subject = `${safeFirm} – Password Reset Request`;

  const info = await transporter.sendMail({
    from: formatFromAddress(),
    to: sanitizedTo,
    subject,
    text: `Hello ${safeName},\n\nReset your password using this link (expires in ${expiresInMinutes} minutes):\n${resetUrl}\n\nIf you did not request this, please ignore this email.`,
    html: `<p>Hello ${escapeHtml(safeName)},</p><p>Reset your password using the link below (expires in ${expiresInMinutes} minutes):</p><p><a href="${escapeHtml(resetUrl)}">Reset Password</a></p><p>If you did not request this, please ignore this email.</p>`,
  });

  return {
    sent: true,
    messageId: info && info.messageId ? String(info.messageId) : null,
  };
};

// Prepared for future document upload notifications
export const sendNewDocumentNotificationEmail = async (
  { to, clientName, documentTitle, portalUrl, firmName },
  { transporter: customTransporter } = {}
) => {
  const sanitizedTo = sanitizeHeaderValue(to);
  if (!isValidEmail(sanitizedTo)) {
    const err = new Error('Invalid recipient email address.');
    err.code = 'INVALID_RECIPIENT_EMAIL';
    throw err;
  }

  const transporter = customTransporter || createTransporter();
  const safeFirm = sanitizeHeaderValue(firmName || process.env.SMTP_FROM_NAME || 'Taxora') || 'Taxora';
  const safeName = sanitizeHeaderValue(clientName) || 'Client';
  const safeDoc = sanitizeHeaderValue(documentTitle) || 'New Document';
  const subject = `${safeFirm} – New Document Available: ${safeDoc}`;

  const info = await transporter.sendMail({
    from: formatFromAddress(),
    to: sanitizedTo,
    subject,
    text: `Hello ${safeName},\n\nA new document ("${safeDoc}") has been uploaded to your ${safeFirm} Client Portal.${portalUrl ? `\n\nView it here: ${portalUrl}` : ''}`,
    html: `<p>Hello ${escapeHtml(safeName)},</p><p>A new document (<strong>${escapeHtml(safeDoc)}</strong>) has been uploaded to your ${escapeHtml(safeFirm)} Client Portal.</p>${portalUrl ? `<p><a href="${escapeHtml(portalUrl)}">Open Client Portal</a></p>` : ''}`,
  });

  return {
    sent: true,
    messageId: info && info.messageId ? String(info.messageId) : null,
  };
};
