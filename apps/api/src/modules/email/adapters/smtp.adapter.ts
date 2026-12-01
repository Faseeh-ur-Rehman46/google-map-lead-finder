import nodemailer, { Transporter } from 'nodemailer';
import {
  IEmailTransportAdapter,
  SendEmailPayload,
  SendEmailResult,
  SmtpCredentials,
} from './email-provider.interface.js';
import { AppError } from '../../../utils/errors.util.js';

export class SmtpEmailAdapter implements IEmailTransportAdapter {
  public readonly provider = 'SMTP' as const;
  private transporter: Transporter;

  constructor(credentials: SmtpCredentials) {
    this.transporter = nodemailer.createTransport({
      host: credentials.host,
      port: credentials.port,
      secure: credentials.secure,
      auth: {
        user: credentials.username,
        pass: credentials.authSecret,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }

  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      return true;
    } catch (err: any) {
      throw new AppError(
        `SMTP connection verification failed: ${err.message}`,
        400,
        'SMTP_CONNECTION_FAILED'
      );
    }
  }

  async sendEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
    try {
      const from = payload.fromName
        ? `"${payload.fromName.replace(/"/g, '')}" <${payload.fromEmail}>`
        : payload.fromEmail;

      const headers: Record<string, string> = {};
      if (payload.unsubscribeUrl) {
        headers['List-Unsubscribe'] = `<${payload.unsubscribeUrl}>`;
      }
      if (payload.inReplyTo) {
        headers['In-Reply-To'] = payload.inReplyTo;
        headers['References'] = payload.inReplyTo;
      }

      const info = await this.transporter.sendMail({
        from,
        to: payload.toEmail,
        replyTo: payload.replyTo || payload.fromEmail,
        subject: payload.subject,
        text: payload.bodyText,
        html: payload.bodyHtml,
        headers,
      });

      const accepted = (info.accepted || []).map(String);
      const rejected = (info.rejected || []).map(String);

      return {
        messageId: info.messageId,
        threadId: payload.threadId || info.messageId,
        provider: 'SMTP',
        accepted,
        rejected,
        rawResponse: { response: info.response },
      };
    } catch (err: any) {
      throw new AppError(`SMTP send failed: ${err.message}`, 502, 'SMTP_SEND_FAILED');
    }
  }
}
