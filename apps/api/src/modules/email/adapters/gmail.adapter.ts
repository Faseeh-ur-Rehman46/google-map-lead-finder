import {
  GmailCredentials,
  IEmailTransportAdapter,
  SendEmailPayload,
  SendEmailResult,
} from './email-provider.interface.js';
import { env } from '../../../config/env.js';
import { AppError, BadRequestError } from '../../../utils/errors.util.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
];

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function buildMimeMessage(payload: SendEmailPayload): string {
  const boundary = `lf_boundary_${Date.now().toString(36)}`;
  const fromHeader = payload.fromName
    ? `"${payload.fromName.replace(/"/g, '')}" <${payload.fromEmail}>`
    : payload.fromEmail;

  const lines = [
    `From: ${fromHeader}`,
    `To: ${payload.toEmail}`,
    `Subject: ${payload.subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  if (payload.replyTo) {
    lines.push(`Reply-To: ${payload.replyTo}`);
  }
  if (payload.inReplyTo) {
    lines.push(`In-Reply-To: ${payload.inReplyTo}`);
    lines.push(`References: ${payload.inReplyTo}`);
  }
  if (payload.unsubscribeUrl) {
    lines.push(`List-Unsubscribe: <${payload.unsubscribeUrl}>`);
  }

  lines.push(
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    payload.bodyText,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    payload.bodyHtml,
    '',
    `--${boundary}--`
  );

  return lines.join('\r\n');
}

export class GmailOAuthAdapter implements IEmailTransportAdapter {
  public readonly provider = 'GMAIL' as const;
  private credentials: GmailCredentials;
  private onTokensRefreshed?: (updated: GmailCredentials) => Promise<void>;

  constructor(
    credentials: GmailCredentials,
    onTokensRefreshed?: (updated: GmailCredentials) => Promise<void>
  ) {
    this.credentials = credentials;
    this.onTokensRefreshed = onTokensRefreshed;
  }

  static isConfigured(): boolean {
    return Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REDIRECT_URI);
  }

  static buildAuthorizationUrl(state: string): string {
    if (!GmailOAuthAdapter.isConfigured()) {
      throw new BadRequestError(
        'Gmail OAuth 2.0 is not configured. Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_REDIRECT_URI in .env.'
      );
    }

    const params = new URLSearchParams({
      client_id: env.GMAIL_CLIENT_ID,
      redirect_uri: env.GMAIL_REDIRECT_URI,
      response_type: 'code',
      scope: GMAIL_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state,
    });

    return `${GOOGLE_AUTH_URL}?${params.toString()}`;
  }

  static async exchangeCodeForTokens(
    code: string
  ): Promise<{ credentials: GmailCredentials; emailAddress: string }> {
    if (!GmailOAuthAdapter.isConfigured()) {
      throw new BadRequestError(
        'Gmail OAuth 2.0 is not configured. Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env.'
      );
    }

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GMAIL_CLIENT_ID,
        client_secret: env.GMAIL_CLIENT_SECRET,
        redirect_uri: env.GMAIL_REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text();
      throw new AppError(
        `Failed to exchange Google OAuth code: ${errBody}`,
        400,
        'GMAIL_OAUTH_EXCHANGE_FAILED'
      );
    }

    const tokenData: any = await tokenRes.json();
    const credentials: GmailCredentials = {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || '',
      expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
      scope: tokenData.scope,
    };

    // Fetch Gmail profile email address
    const profileRes = await fetch(`${GMAIL_API_BASE}/profile`, {
      headers: { Authorization: `Bearer ${credentials.accessToken}` },
    });

    if (!profileRes.ok) {
      const errBody = await profileRes.text();
      throw new AppError(
        `Failed to fetch Gmail profile after OAuth: ${errBody}`,
        400,
        'GMAIL_PROFILE_FAILED'
      );
    }

    const profile: any = await profileRes.json();
    return {
      credentials,
      emailAddress: profile.emailAddress,
    };
  }

  private async ensureFreshAccessToken(): Promise<string> {
    const bufferMs = 60_000;
    const isExpired =
      this.credentials.expiresAt !== undefined &&
      Date.now() + bufferMs >= this.credentials.expiresAt;

    if (!isExpired && this.credentials.accessToken) {
      return this.credentials.accessToken;
    }

    if (!this.credentials.refreshToken) {
      throw new AppError(
        'Gmail access token expired and no refresh token is available. Reconnect your Gmail account.',
        401,
        'GMAIL_TOKEN_EXPIRED'
      );
    }

    if (!GmailOAuthAdapter.isConfigured()) {
      throw new AppError(
        'Cannot refresh Gmail OAuth token: GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET missing.',
        500,
        'GMAIL_CONFIG_MISSING'
      );
    }

    const res = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GMAIL_CLIENT_ID,
        client_secret: env.GMAIL_CLIENT_SECRET,
        refresh_token: this.credentials.refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new AppError(`Gmail token refresh failed: ${errText}`, 401, 'GMAIL_REFRESH_FAILED');
    }

    const data: any = await res.json();
    this.credentials = {
      ...this.credentials,
      accessToken: data.access_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
    };

    if (this.onTokensRefreshed) {
      await this.onTokensRefreshed(this.credentials);
    }

    return this.credentials.accessToken;
  }

  async verifyConnection(): Promise<boolean> {
    const token = await this.ensureFreshAccessToken();
    const res = await fetch(`${GMAIL_API_BASE}/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new AppError('Gmail OAuth token verification failed', 401, 'GMAIL_VERIFY_FAILED');
    }
    return true;
  }

  async sendEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
    const token = await this.ensureFreshAccessToken();
    const rawMime = buildMimeMessage(payload);
    const encodedRaw = encodeBase64Url(rawMime);

    const requestBody: Record<string, string> = { raw: encodedRaw };
    if (payload.threadId) {
      requestBody.threadId = payload.threadId;
    }

    const res = await fetch(`${GMAIL_API_BASE}/messages/send`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new AppError(`Gmail send failed (${res.status}): ${errText}`, 502, 'GMAIL_SEND_FAILED');
    }

    const data: any = await res.json();
    return {
      messageId: data.id,
      threadId: data.threadId || data.id,
      provider: 'GMAIL',
      accepted: [payload.toEmail],
      rejected: [],
      rawResponse: data,
    };
  }

  async fetchThreadMessages(threadId: string): Promise<
    Array<{
      messageId: string;
      threadId: string;
      from: string;
      to: string;
      subject: string;
      snippet: string;
      bodyText: string;
      internalDate: Date;
    }>
  > {
    const token = await this.ensureFreshAccessToken();
    const res = await fetch(`${GMAIL_API_BASE}/threads/${encodeURIComponent(threadId)}?format=full`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 404) {
      return [];
    }
    if (!res.ok) {
      const errText = await res.text();
      throw new AppError(`Gmail thread fetch failed (${res.status}): ${errText}`, 502, 'GMAIL_SYNC_FAILED');
    }

    const thread: any = await res.json();
    const rawMessages = thread.messages || [];

    return rawMessages.map((msg: any) => {
      const headers: Array<{ name: string; value: string }> = msg.payload?.headers || [];
      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      let bodyText = msg.snippet || '';
      const plainPart = msg.payload?.parts?.find((p: any) => p.mimeType === 'text/plain');
      const rawData = plainPart?.body?.data || msg.payload?.body?.data;
      if (rawData) {
        try {
          bodyText = Buffer.from(rawData.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
        } catch {
          bodyText = msg.snippet || '';
        }
      }

      return {
        messageId: msg.id,
        threadId: msg.threadId || threadId,
        from: getHeader('From'),
        to: getHeader('To'),
        subject: getHeader('Subject'),
        snippet: msg.snippet || '',
        bodyText,
        internalDate: msg.internalDate ? new Date(Number(msg.internalDate)) : new Date(),
      };
    });
  }
}
