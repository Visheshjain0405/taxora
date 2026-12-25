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

export const maskEmail = (email) => {
  if (!email || typeof email !== 'string' || !email.includes('@')) return '***';
  const [local, domain] = email.trim().split('@');
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(1, local.length - 2))}@${domain}`;
};

export const logEmailDiagnostic = ({
  eventType,
  to,
  serviceFn,
  status,
  messageId = null,
  errorCode = '',
  errorMessage = '',
}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    eventType,
    recipient: maskEmail(to),
    service: serviceFn,
    status,
    ...(messageId ? { messageId } : {}),
    ...(errorCode ? { errorCode } : {}),
    ...(errorMessage ? { errorMessage } : {}),
  };
  if (status === 'FAILED') {
    console.error('[EmailDelivery]', JSON.stringify(entry));
  } else {
    console.info('[EmailDelivery]', JSON.stringify(entry));
  }
};

const getResendConfig = () => {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = sanitizeHeaderValue(
    process.env.RESEND_FROM_EMAIL || process.env.SMTP_FROM_EMAIL || ''
  );
  const fromName = sanitizeHeaderValue(process.env.SMTP_FROM_NAME || 'Taxora') || 'Taxora';
  return { apiKey, fromEmail, fromName };
};

export const isResendConfigured = () => {
  const { apiKey } = getResendConfig();
  return Boolean(apiKey);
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
  if (isResendConfigured()) {
    return true;
  }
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

  if (code === 'RESEND_API_ERROR' && err?.message) {
    return {
      code: 'RESEND_API_ERROR',
      message: err.message,
    };
  }

  return {
    code: 'SMTP_ERROR',
    message: 'SMTP verification or email delivery failed.',
  };
};

const resendRequest = async (path, { method = 'GET', body } = {}) => {
  const { apiKey } = getResendConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`https://api.resend.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(data?.message || `Resend request failed (${response.status}).`);
      err.code = response.status === 401 || response.status === 403 ? 'EAUTH' : 'RESEND_API_ERROR';
      throw err;
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Resend API request timed out.');
      timeoutErr.code = 'ETIMEDOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const createResendTransporter = () => ({
  async verify() {
    await resendRequest('/domains', { method: 'GET' });
    return true;
  },
  async sendMail({ from, to, replyTo, subject, text, html }) {
    const recipients = Array.isArray(to) ? to : [to].filter(Boolean);
    const data = await resendRequest('/emails', {
      method: 'POST',
      body: {
        from,
        to: recipients,
        subject,
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      },
    });
    return { messageId: data?.id || null };
  },
});

export const createTransporter = () => {
  if (isResendConfigured()) {
    return createResendTransporter();
  }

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

const parseFromValue = (rawValue, fallbackName) => {
  const value = sanitizeHeaderValue(rawValue || '');
  const bracketMatch = value.match(/^(.*?)<([^<>]+)>$/);
  if (bracketMatch) {
    const parsedName = sanitizeHeaderValue(bracketMatch[1]).replace(/^["']|["']$/g, '').trim();
    const parsedEmail = bracketMatch[2].trim();
    return {
      name: parsedName || fallbackName,
      email: isValidEmail(parsedEmail) ? parsedEmail : '',
    };
  }
  return {
    name: fallbackName,
    email: isValidEmail(value) ? value : '',
  };
};

const formatFromAddress = () => {
  if (isResendConfigured()) {
    const { fromName, fromEmail } = getResendConfig();
    const parsed = parseFromValue(fromEmail, fromName);
    const safeEmail = parsed.email || 'onboarding@resend.dev';
    const safeName = sanitizeHeaderValue(parsed.name) || 'Taxora';
    return `"${safeName.replace(/"/g, '')}" <${safeEmail}>`;
  }
  const { fromName, fromEmail } = getSmtpConfig();
  const parsed = parseFromValue(fromEmail, fromName);
  const safeEmail = parsed.email || 'no-reply@taxora.local';
  const safeName = sanitizeHeaderValue(parsed.name) || 'Taxora';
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

export const sendAdminInvitationEmail = async (
  { to, adminName, activationUrl, expiresInHours = 48, firmName, firmCode },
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
  const safeName = escapeHtml(adminName || 'Administrator');
  const safeFirm = escapeHtml(firmName || 'Your CA Firm');
  const safeCode = escapeHtml(firmCode || '');
  const safeUrl = escapeHtml(activationUrl);

  const subject = sanitizeHeaderValue(
    `Activate your Taxora CA Admin account (${firmName || 'Taxora'})`
  );
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a;">
      <h2 style="margin:0 0 12px;color:#1d4ed8;">Welcome to Taxora</h2>
      <p>Hello ${safeName},</p>
      <p>Your CA firm workspace <strong>${safeFirm}</strong>${safeCode ? ` (${safeCode})` : ''} has been provisioned on Taxora.</p>
      <p>Please activate your firm administrator account and set your password using the link below (valid for ${expiresInHours} hours):</p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">Activate Admin Account</a>
      </p>
      <p style="font-size:12px;color:#64748b;">If you were not expecting this invitation, you can safely ignore this email.</p>
    </div>
  `.trim();

  const text = [
    `Hello ${sanitizeHeaderValue(adminName || 'Administrator')},`,
    `Your CA firm workspace ${sanitizeHeaderValue(firmName || 'Taxora')} has been provisioned on Taxora.`,
    `Activate your admin account and set your password (valid for ${expiresInHours} hours): ${activationUrl}`,
  ].join('\n\n');

  const info = await transporter.sendMail({
    from: formatFromAddress(),
    to: sanitizedTo,
    subject,
    text,
    html,
  });

  logEmailDiagnostic({
    eventType: 'ADMIN_INVITATION',
    to: sanitizedTo,
    serviceFn: 'sendAdminInvitationEmail',
    status: 'SENT',
    messageId: info?.messageId,
  });

  return {
    sent: true,
    messageId: info && info.messageId ? String(info.messageId) : null,
  };
};

export const buildPasswordResetEmailTemplate = ({
  userName,
  resetUrl,
  expiresInMinutes = 15,
  firmName = 'Taxora',
}) => {
  const safeName = sanitizeHeaderValue(userName) || 'User';
  const safeFirm = sanitizeHeaderValue(firmName) || 'Taxora';
  const htmlName = escapeHtml(safeName);
  const htmlFirm = escapeHtml(safeFirm);
  const htmlUrl = escapeHtml(resetUrl);
  const expiryText = `${expiresInMinutes} minute${expiresInMinutes === 1 ? '' : 's'}`;

  const subject = `Reset Your ${safeFirm} Password`;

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
              <span style="display:inline-block;margin-left:8px;font-size:12px;color:#94a3b8;font-weight:500;">Security Notice</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px 0;font-size:20px;line-height:1.35;font-weight:700;color:#0f172a;">
                Reset your password
              </h1>
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
                Hello ${htmlName},
              </p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#334155;">
                We received a request to reset the password for your <strong>${htmlFirm}</strong> account. Click the button below to choose a new password.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
                <tr>
                  <td align="center" style="border-radius:8px;background-color:#2563eb;">
                    <a href="${htmlUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#475569;">
                This password reset link will expire in <strong>${escapeHtml(expiryText)}</strong> and can only be used once.
              </p>
              <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#64748b;">
                If the button above does not work, copy and paste the link below into your browser:
              </p>
              <p style="margin:0 0 24px 0;padding:12px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:12px;line-height:1.5;color:#334155;word-break:break-all;">
                ${htmlUrl}
              </p>
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 20px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                Sent by ${htmlFirm}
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
    `We received a request to reset the password for your ${safeFirm} account.`,
    '',
    'Reset your password by opening the link below:',
    resetUrl,
    '',
    `This link will expire in ${expiryText} and can only be used once.`,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  return { subject, html, text };
};

export const sendPasswordResetEmail = async (
  { to, userName, resetUrl, expiresInMinutes = 15, firmName },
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
  const { subject, html, text } = buildPasswordResetEmailTemplate({
    userName,
    resetUrl,
    expiresInMinutes,
    firmName: safeFirm,
  });

  const info = await transporter.sendMail({
    from: formatFromAddress(),
    to: sanitizedTo,
    subject: sanitizeHeaderValue(subject),
    text,
    html,
  });

  const messageId = info && info.messageId ? String(info.messageId) : null;
  logEmailDiagnostic({
    eventType: 'PASSWORD_RESET',
    to: sanitizedTo,
    serviceFn: 'sendPasswordResetEmail',
    status: 'SENT',
    messageId,
  });

  return {
    sent: true,
    messageId,
  };
};

export const buildDocumentNotificationEmailTemplate = ({
  eventType,
  clientName,
  documentTitle,
  documentCategory = '',
  financialYear = '',
  portalUrl = '',
  firmName = 'Taxora',
}) => {
  const safeName = sanitizeHeaderValue(clientName) || 'Client';
  const safeFirm = sanitizeHeaderValue(firmName) || 'Taxora';
  const safeDoc = sanitizeHeaderValue(documentTitle) || 'Document';
  const safeCategory = sanitizeHeaderValue(documentCategory);
  const safeFy = sanitizeHeaderValue(financialYear);
  const safeUrl =
    portalUrl && typeof portalUrl === 'string' && !/[\r\n]/.test(portalUrl) ? portalUrl.trim() : '';

  const htmlName = escapeHtml(safeName);
  const htmlFirm = escapeHtml(safeFirm);
  const htmlDoc = escapeHtml(safeDoc);
  const htmlCategory = escapeHtml(safeCategory);
  const htmlFy = escapeHtml(safeFy);
  const htmlUrl = escapeHtml(safeUrl);

  const metaParts = [safeCategory, safeFy ? `FY ${safeFy}` : ''].filter(Boolean);
  const metaSummary = metaParts.join(' · ');

  let subject = `A New Document Is Available on ${safeFirm}`;
  let heading = 'New Document Available';
  let bodyLine = `Your CA firm has uploaded a new document to your <strong>${htmlFirm}</strong> Client Portal.`;
  let textBodyLine = `Your CA firm has uploaded a new document to your ${safeFirm} Client Portal.`;
  let ctaLabel = 'View Document';
  let footerNote =
    'For your security, please never share your Taxora login credentials or password with anyone.';

  if (eventType === 'DOCUMENT_UPDATED') {
    subject = `Your ${safeFirm} Document Has Been Updated`;
    heading = 'Document Updated';
    bodyLine = `Your document on the <strong>${htmlFirm}</strong> Client Portal has been updated by your CA firm.`;
    textBodyLine = `Your document on the ${safeFirm} Client Portal has been updated by your CA firm.`;
  } else if (eventType === 'DOCUMENT_ARCHIVED') {
    subject = `${safeFirm} Document Status Update`;
    heading = 'Document Archived';
    bodyLine = `Your document has been archived by your CA firm and is no longer active in your portal.`;
    textBodyLine = `Your document has been archived by your CA firm and is no longer active in your portal.`;
    ctaLabel = '';
    footerNote =
      'If you still need access to this document, please contact your CA firm directly.';
  } else if (eventType === 'DOCUMENT_RESTORED') {
    subject = `Your ${safeFirm} Document Is Available Again`;
    heading = 'Document Restored';
    bodyLine = `Your previously archived document is now available again in your <strong>${htmlFirm}</strong> Client Portal.`;
    textBodyLine = `Your previously archived document is now available again in your ${safeFirm} Client Portal.`;
  }

  const ctaHtml =
    ctaLabel && htmlUrl
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
          <tr>
            <td align="center" style="border-radius:8px;background-color:#2563eb;">
              <a href="${htmlUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                ${escapeHtml(ctaLabel)}
              </a>
            </td>
          </tr>
        </table>`
      : '';

  const metaHtml =
    htmlCategory || htmlFy
      ? `<p style="margin:6px 0 0 0;font-size:13px;color:#475569;">${[
          htmlCategory ? `Category: ${htmlCategory}` : '',
          htmlFy ? `Financial Year: ${htmlFy}` : '',
        ]
          .filter(Boolean)
          .join(' &bull; ')}</p>`
      : '';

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
                ${escapeHtml(heading)}
              </h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#334155;">
                Hello ${htmlName},
              </p>
              <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#334155;">
                ${bodyLine}
              </p>
              <div style="margin:0 0 24px 0;padding:16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                <p style="margin:0;font-size:15px;font-weight:600;color:#0f172a;">${htmlDoc}</p>
                ${metaHtml}
              </div>
              ${ctaHtml}
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 18px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                ${escapeHtml(footerNote)}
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

  const textLines = [
    `Hello ${safeName},`,
    '',
    textBodyLine,
    '',
    `Document: ${safeDoc}${metaSummary ? ` (${metaSummary})` : ''}`,
  ];
  if (ctaLabel && safeUrl) {
    textLines.push('', `${ctaLabel}: ${safeUrl}`);
  }
  textLines.push('', footerNote);

  return { subject, html, text: textLines.join('\n') };
};

const sendDocumentEmailByType = async (
  eventType,
  { to, clientName, documentTitle, documentCategory, financialYear, portalUrl, firmName },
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

  const { subject, html, text } = buildDocumentNotificationEmailTemplate({
    eventType,
    clientName,
    documentTitle,
    documentCategory,
    financialYear,
    portalUrl,
    firmName: safeFirm,
  });

  const info = await transporter.sendMail({
    from: formatFromAddress(),
    to: sanitizedTo,
    subject: sanitizeHeaderValue(subject),
    text,
    html,
  });

  const messageId = info && info.messageId ? String(info.messageId) : null;
  logEmailDiagnostic({
    eventType,
    to: sanitizedTo,
    serviceFn: 'sendDocumentEmailByType',
    status: 'SENT',
    messageId,
  });

  return {
    sent: true,
    messageId,
  };
};

export const sendNewDocumentNotificationEmail = (params, opts) =>
  sendDocumentEmailByType('DOCUMENT_UPLOADED', params, opts);

export const sendDocumentUpdatedNotificationEmail = (params, opts) =>
  sendDocumentEmailByType('DOCUMENT_UPDATED', params, opts);

export const sendDocumentArchivedNotificationEmail = (params, opts) =>
  sendDocumentEmailByType('DOCUMENT_ARCHIVED', params, opts);

export const sendDocumentRestoredNotificationEmail = (params, opts) =>
  sendDocumentEmailByType('DOCUMENT_RESTORED', params, opts);

export const buildDocumentRequestEmailTemplate = ({
  eventType,
  recipientName = 'Client',
  clientName = '',
  requestTitle = 'Document Request',
  requestRefId = '',
  financialYear = '',
  assessmentYear = '',
  dueDate = '',
  instructions = '',
  reason = '',
  portalUrl = '',
  firmName = 'Taxora',
}) => {
  const safeRecipient = sanitizeHeaderValue(recipientName) || 'User';
  const safeClient = sanitizeHeaderValue(clientName);
  const safeFirm = sanitizeHeaderValue(firmName) || 'Taxora';
  const safeTitle = sanitizeHeaderValue(requestTitle) || 'Document Request';
  const safeRef = sanitizeHeaderValue(requestRefId);
  const safeFy = sanitizeHeaderValue(financialYear);
  const safeAy = sanitizeHeaderValue(assessmentYear);
  const safeDue = sanitizeHeaderValue(dueDate);
  const safeInstructions = sanitizeHeaderValue(instructions);
  const safeReason = sanitizeHeaderValue(reason);
  const safeUrl =
    portalUrl && typeof portalUrl === 'string' && !/[\r\n]/.test(portalUrl) ? portalUrl.trim() : '';

  const htmlRecipient = escapeHtml(safeRecipient);
  const htmlFirm = escapeHtml(safeFirm);
  const htmlTitle = escapeHtml(safeTitle);
  const htmlRef = escapeHtml(safeRef);
  const htmlFy = escapeHtml(safeFy);
  const htmlAy = escapeHtml(safeAy);
  const htmlDue = escapeHtml(safeDue);
  const htmlInstructions = escapeHtml(safeInstructions);
  const htmlReason = escapeHtml(safeReason);
  const htmlUrl = escapeHtml(safeUrl);

  let subject = `${safeFirm}: Document Request Update`;
  let heading = 'Document Request Update';
  let bodyLine = `There is an update on your document request in the <strong>${htmlFirm}</strong> portal.`;
  let textBodyLine = `There is an update on your document request in the ${safeFirm} portal.`;
  let ctaLabel = 'View Document Requests';

  switch (eventType) {
    case 'DOCUMENT_REQUEST_CREATED':
      subject = `New Document Request from ${safeFirm}: ${safeTitle}`;
      heading = 'New Document Request';
      bodyLine = `Your CA firm has requested a document via your <strong>${htmlFirm}</strong> Client Portal. Please upload the requested file before the due date.`;
      textBodyLine = `Your CA firm has requested a document via your ${safeFirm} Client Portal. Please upload the requested file before the due date.`;
      ctaLabel = 'Upload Document';
      break;
    case 'DOCUMENT_REQUEST_SUBMITTED':
      subject = safeClient
        ? `Client Submission Received (${safeClient}): ${safeTitle}`
        : `Submission Received: ${safeTitle}`;
      heading = safeClient ? 'Client Document Submitted' : 'Submission Received';
      bodyLine = safeClient
        ? `Client <strong>${escapeHtml(safeClient)}</strong> has uploaded a file for the requested document.`
        : `We have received your uploaded file for the requested document. Your CA firm will review it shortly.`;
      textBodyLine = safeClient
        ? `Client ${safeClient} has uploaded a file for the requested document.`
        : `We have received your uploaded file for the requested document. Your CA firm will review it shortly.`;
      ctaLabel = safeClient ? 'Review Submission' : 'View Request Status';
      break;
    case 'DOCUMENT_SUBMISSION_APPROVED':
      subject = `Document Approved on ${safeFirm}: ${safeTitle}`;
      heading = 'Submission Approved';
      bodyLine = `Your submitted document has been reviewed and approved by <strong>${htmlFirm}</strong>. It is now available in your My Documents library.`;
      textBodyLine = `Your submitted document has been reviewed and approved by ${safeFirm}. It is now available in your My Documents library.`;
      ctaLabel = 'View My Documents';
      break;
    case 'DOCUMENT_SUBMISSION_REJECTED':
    case 'DOCUMENT_REVISION_REQUESTED':
      subject = `Action Required: Re-upload Requested for ${safeTitle}`;
      heading = 'Corrected Document Requested';
      bodyLine = `Your CA firm reviewed your submission and requested a corrected document.`;
      textBodyLine = `Your CA firm reviewed your submission and requested a corrected document.`;
      ctaLabel = 'Upload Corrected File';
      break;
    case 'DOCUMENT_REQUEST_DUE_SOON':
      subject = `Reminder: Document Due Soon (${safeTitle})`;
      heading = 'Upcoming Document Due Reminder';
      bodyLine = `This is a friendly reminder from <strong>${htmlFirm}</strong> that your requested document is due soon on your Client Portal.`;
      textBodyLine = `This is a friendly reminder from ${safeFirm} that your requested document is due soon on your Client Portal.`;
      ctaLabel = 'Upload Document';
      break;
    case 'DOCUMENT_REQUEST_DUE_TODAY':
      subject = `Action Due Today: ${safeTitle} (${safeFirm})`;
      heading = 'Document Due Today';
      bodyLine = `Your requested document for <strong>${htmlFirm}</strong> is due today. Please upload it through your Client Portal.`;
      textBodyLine = `Your requested document for ${safeFirm} is due today. Please upload it through your Client Portal.`;
      ctaLabel = 'Upload Document Now';
      break;
    case 'DOCUMENT_REQUEST_OVERDUE':
      subject = `Overdue Document Request: ${safeTitle}`;
      heading = 'Document Request Overdue';
      bodyLine = `Your requested document for <strong>${htmlFirm}</strong> has passed its due date. Please upload it as soon as possible.`;
      textBodyLine = `Your requested document for ${safeFirm} has passed its due date. Please upload it as soon as possible.`;
      ctaLabel = 'Upload Document';
      break;
    case 'DOCUMENT_REQUEST_MANUAL_REMINDER':
      subject = `Reminder from ${safeFirm}: ${safeTitle}`;
      heading = 'Document Upload Reminder';
      bodyLine = `Your CA firm (<strong>${htmlFirm}</strong>) sent a reminder to upload the requested document on your Client Portal.`;
      textBodyLine = `Your CA firm (${safeFirm}) sent a reminder to upload the requested document on your Client Portal.`;
      ctaLabel = 'Upload Document';
      break;
    default:
      break;
  }

  const metaParts = [
    safeRef ? `Ref: ${safeRef}` : '',
    safeFy ? `FY ${safeFy}` : '',
    safeAy ? `AY ${safeAy}` : '',
    safeDue ? `Due: ${safeDue}` : '',
  ].filter(Boolean);

  const metaHtml = metaParts.length
    ? `<p style="margin:6px 0 0 0;font-size:13px;color:#475569;">${metaParts.map(escapeHtml).join(' &bull; ')}</p>`
    : '';

  const instructionsHtml = htmlInstructions
    ? `<p style="margin:8px 0 0 0;font-size:13px;color:#334155;"><strong>Instructions:</strong> ${htmlInstructions}</p>`
    : '';

  const reasonHtml = htmlReason
    ? `<div style="margin:0 0 20px 0;padding:12px 14px;background-color:#fff1f2;border:1px solid #fecdd3;border-radius:8px;font-size:13px;color:#9f1239;">
        <strong>Reviewer Note:</strong> ${htmlReason}
      </div>`
    : '';

  const ctaHtml =
    ctaLabel && htmlUrl
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
          <tr>
            <td align="center" style="border-radius:8px;background-color:#2563eb;">
              <a href="${htmlUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                ${escapeHtml(ctaLabel)}
              </a>
            </td>
          </tr>
        </table>`
      : '';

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
              <span style="display:inline-block;margin-left:8px;font-size:12px;color:#94a3b8;font-weight:500;">Document Requests</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px 0;font-size:20px;line-height:1.35;font-weight:700;color:#0f172a;">
                ${escapeHtml(heading)}
              </h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#334155;">
                Hello ${htmlRecipient},
              </p>
              <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#334155;">
                ${bodyLine}
              </p>
              <div style="margin:0 0 20px 0;padding:16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                <p style="margin:0;font-size:15px;font-weight:600;color:#0f172a;">${htmlTitle}</p>
                ${metaHtml}
                ${instructionsHtml}
              </div>
              ${reasonHtml}
              ${ctaHtml}
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 18px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                For your security, please sign in to Taxora directly and never share your credentials.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `Hello ${safeRecipient},`,
    '',
    textBodyLine,
    '',
    `Request: ${safeTitle}${metaParts.length ? ` (${metaParts.join(' · ')})` : ''}`,
  ];
  if (safeReason) {
    textLines.push('', `Reviewer Note: ${safeReason}`);
  }
  if (ctaLabel && safeUrl) {
    textLines.push('', `${ctaLabel}: ${safeUrl}`);
  }

  return { subject, html, text: textLines.join('\n') };
};

export const sendDocumentRequestNotificationEmail = async (
  params,
  { transporter: customTransporter } = {}
) => {
  const sanitizedTo = sanitizeHeaderValue(params.to);
  if (!isValidEmail(sanitizedTo)) {
    const err = new Error('Invalid recipient email address.');
    err.code = 'INVALID_RECIPIENT_EMAIL';
    throw err;
  }

  const transporter = customTransporter || createTransporter();
  const safeFirm = sanitizeHeaderValue(params.firmName || process.env.SMTP_FROM_NAME || 'Taxora') || 'Taxora';

  const { subject, html, text } = buildDocumentRequestEmailTemplate({
    ...params,
    firmName: safeFirm,
  });

  const info = await transporter.sendMail({
    from: formatFromAddress(),
    to: sanitizedTo,
    subject: sanitizeHeaderValue(subject),
    text,
    html,
  });

  const messageId = info && info.messageId ? String(info.messageId) : null;
  logEmailDiagnostic({
    eventType: params.eventType,
    to: sanitizedTo,
    serviceFn: 'sendDocumentRequestNotificationEmail',
    status: 'SENT',
    messageId,
  });

  return {
    sent: true,
    messageId,
  };
};
