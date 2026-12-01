export interface SendEmailPayload {
  fromEmail: string;
  fromName?: string;
  toEmail: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  replyTo?: string;
  threadId?: string;
  inReplyTo?: string;
  unsubscribeUrl?: string;
}

export interface SendEmailResult {
  messageId: string;
  threadId?: string;
  provider: 'GMAIL' | 'SMTP';
  accepted: string[];
  rejected: string[];
  rawResponse?: unknown;
}

export interface GmailCredentials {
  accessToken: string;
  refreshToken: string;
  expiresAt?: number;
  scope?: string;
}

export interface SmtpCredentials {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  authSecret: string;
}

export interface IEmailTransportAdapter {
  readonly provider: 'GMAIL' | 'SMTP';
  verifyConnection(): Promise<boolean>;
  sendEmail(payload: SendEmailPayload): Promise<SendEmailResult>;
}
