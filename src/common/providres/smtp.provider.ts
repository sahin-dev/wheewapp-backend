import { Inject, Injectable, Logger } from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import nodemailer, { Transporter } from 'nodemailer'
import mailerConfig, { MailerConfig } from "src/config/mailer.config";

@Injectable()
export class SMTPProvider {
    private readonly logger = new Logger(SMTPProvider.name)
    private transporter?: Transporter
    private readonly fromAddress: string

    constructor(@Inject(mailerConfig.KEY) private readonly mailerConfiguration: ConfigType<typeof MailerConfig>) {
        // Many SMTP relays (Gmail, Office365, SES) reject or spam-flag mail whose
        // "from" differs from the authenticated account, so default to MAILER_MAIL.
        this.fromAddress = this.mailerConfiguration.from || this.mailerConfiguration.user || "noreply@platechat.app"

        try {
            const port = parseInt(this.mailerConfiguration.port!)
            this.transporter = nodemailer.createTransport({
                host: this.mailerConfiguration.host,
                port,
                // 465 = TLS from the start; 587/25 = plain connection upgraded via STARTTLS
                secure: port === 465,
                auth: {
                    user: this.mailerConfiguration.user,
                    pass: this.mailerConfiguration.password
                }
            })
            // Never log the config object itself: it contains the SMTP password.
            this.logger.log(`SMTP transporter initialized (host=${this.mailerConfiguration.host}, port=${port}, from=${this.fromAddress})`)
        } catch (err) {
            this.logger.error(`SMTP transporter initialization failed: ${err instanceof Error ? err.message : String(err)}`)
        }
    }

    /**
     * Sends an HTML email. Never throws (several callers fire-and-forget);
     * returns true when the SMTP server accepted the message.
     */
    async sendMail(to: string, subject: string, body: string): Promise<boolean> {
        if (!this.transporter) {
            this.logger.error(`Cannot send "${subject}" to ${to}: SMTP transporter is not initialized`)
            return false
        }

        try {
            const res = await this.transporter.sendMail({
                from: this.fromAddress,
                to,
                subject,
                html: body
            })
            this.logger.log(`Email "${subject}" sent to ${to} (messageId=${res.messageId})`)
            return true
        } catch (err) {
            this.logger.error(`Sending "${subject}" to ${to} failed: ${err instanceof Error ? err.message : String(err)}`)
            return false
        }
    }
}
