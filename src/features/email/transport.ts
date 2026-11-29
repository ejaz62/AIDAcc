/**
 * Email delivery. Three transports:
 *  - "preview" (default): nothing leaves the server; messages are recorded for viewing in Admin → Emails.
 *  - "resend": sends through the Resend HTTP API (https://resend.com), using RESEND_API_KEY.
 *  - "gmail": sends from AIDA's own Gmail account over SMTP, using a Google app password (free).
 *
 * Configuration (environment variables):
 *   EMAIL_PROVIDER      "resend" or "gmail" to send real email; anything else = preview
 *   RESEND_API_KEY      API key from Resend (required for "resend")
 *   EMAIL_FROM          Sender, e.g. "AIDA <noreply@your-verified-domain>" (required for "resend")
 *   GMAIL_USER          The Gmail address that sends (required for "gmail")
 *   GMAIL_APP_PASSWORD  A 16-character Google app password for that account (required for "gmail")
 *   EMAIL_REPLY_TO      Optional reply-to address
 */

export type ProviderName = "preview" | "resend" | "gmail";

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailTransport {
  name: ProviderName;
  /** False for preview: messages are recorded but not delivered. */
  delivers: boolean;
  send(message: OutgoingEmail): Promise<{ providerId?: string }>;
}

export class EmailSendError extends Error {
  constructor(
    message: string,
    /** Permanent errors (e.g. invalid address) are not retried. */
    readonly permanent = false,
  ) {
    super(message);
    this.name = "EmailSendError";
  }
}

export const previewTransport: EmailTransport = {
  name: "preview",
  delivers: false,
  async send() {
    return {};
  },
};

export function createResendTransport(opts: {
  apiKey: string;
  from: string;
  replyTo?: string;
  fetchImpl?: typeof fetch;
}): EmailTransport {
  const doFetch = opts.fetchImpl ?? fetch;
  return {
    name: "resend",
    delivers: true,
    async send(message) {
      let res: Response;
      try {
        res = await doFetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: opts.from,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
            ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
          }),
          signal: AbortSignal.timeout(15_000),
        });
      } catch (err) {
        throw new EmailSendError(`Network error contacting the email provider: ${err instanceof Error ? err.name : "unknown"}`);
      }
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as { id?: string };
        return { providerId: body.id };
      }
      // Only the provider's short message is kept — never request headers (which contain the key).
      const body = (await res.json().catch(() => ({}))) as { message?: string; name?: string };
      const detail = `${res.status} ${body.name ?? ""} ${body.message ?? ""}`.trim().slice(0, 300);
      const permanent = res.status === 400 || res.status === 403 || res.status === 422;
      throw new EmailSendError(`Email provider rejected the message: ${detail}`, permanent);
    },
  };
}

export interface SmtpSender {
  sendMail(mail: { from: string; to: string; subject: string; html: string; text: string; replyTo?: string }): Promise<{ messageId?: string }>;
}

/** Sends through Gmail's SMTP server with an app password. `smtp` is injectable for tests. */
export function createGmailTransport(opts: { user: string; appPassword: string; replyTo?: string; smtp?: SmtpSender }): EmailTransport {
  let smtp = opts.smtp;
  const from = `"AIDA" <${opts.user}>`;
  return {
    name: "gmail",
    delivers: true,
    async send(message) {
      if (!smtp) {
        const nodemailer = await import("nodemailer");
        smtp = nodemailer.createTransport({
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          auth: { user: opts.user, pass: opts.appPassword.replace(/s+/g, "") },
          connectionTimeout: 15_000,
          greetingTimeout: 15_000,
          socketTimeout: 20_000,
        }) as unknown as SmtpSender;
      }
      try {
        const info = await smtp.sendMail({ from, to: message.to, subject: message.subject, html: message.html, text: message.text, ...(opts.replyTo ? { replyTo: opts.replyTo } : {}) });
        return { providerId: info.messageId };
      } catch (err) {
        // Keep only the server's short reply — never the credentials.
        const e = err as { responseCode?: number; code?: string; message?: string };
        const code = e.responseCode ?? 0;
        const detail = `${code || e.code || ""} ${(e.message ?? "").replace(opts.appPassword, "[hidden]")}`.trim().slice(0, 300);
        // 535 = wrong user/app password; 550/553 = address rejected. Retrying won't help.
        const permanent = code === 535 || code === 550 || code === 553;
        throw new EmailSendError(`Gmail could not send the message: ${detail}`, permanent);
      }
    },
  };
}

export interface EmailConfigStatus {
  provider: ProviderName;
  /** Present when a provider is chosen but its required settings are missing. */
  problem?: string;
  from?: string;
}

/** Resolves the transport from environment variables. Misconfiguration falls back to preview. */
export function resolveTransport(env: Record<string, string | undefined> = process.env): { transport: EmailTransport; status: EmailConfigStatus } {
  // Gmail can reach any student; Resend's test sender reaches only the account owner. So when
  // Gmail credentials are present they take priority over Resend.
  const gmailReady = Boolean(env.GMAIL_USER && env.GMAIL_APP_PASSWORD);
  if (env.EMAIL_PROVIDER === "gmail" || (env.EMAIL_PROVIDER === "resend" && gmailReady)) {
    const missing = [!env.GMAIL_USER && "GMAIL_USER", !env.GMAIL_APP_PASSWORD && "GMAIL_APP_PASSWORD"].filter(Boolean);
    if (missing.length) {
      return {
        transport: previewTransport,
        status: { provider: "preview", problem: `EMAIL_PROVIDER is "gmail" but ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not set.` },
      };
    }
    return {
      transport: createGmailTransport({ user: env.GMAIL_USER!, appPassword: env.GMAIL_APP_PASSWORD!, replyTo: env.EMAIL_REPLY_TO || undefined }),
      status: { provider: "gmail", from: `AIDA <${env.GMAIL_USER}>` },
    };
  }
  if (env.EMAIL_PROVIDER !== "resend") {
    return { transport: previewTransport, status: { provider: "preview" } };
  }
  const missing = [!env.RESEND_API_KEY && "RESEND_API_KEY", !env.EMAIL_FROM && "EMAIL_FROM"].filter(Boolean);
  if (missing.length) {
    return {
      transport: previewTransport,
      status: { provider: "preview", problem: `EMAIL_PROVIDER is "resend" but ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not set.` },
    };
  }
  return {
    transport: createResendTransport({ apiKey: env.RESEND_API_KEY!, from: env.EMAIL_FROM!, replyTo: env.EMAIL_REPLY_TO || undefined }),
    status: { provider: "resend", from: env.EMAIL_FROM },
  };
}
