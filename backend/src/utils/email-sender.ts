import nodemailer, { type Transporter } from "nodemailer";
import environment from "../config/environment";

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailTransportEnv {
  EMAIL_HOST: string;
  EMAIL_PORT: number;
  EMAIL_USER: string;
  EMAIL_PASSWORD: string;
}

export type TransportConfig =
  | {
      service: string;
      auth: { user: string; pass: string };
    }
  | {
      host: string;
      port: number;
      secure: boolean;
      auth: { user: string; pass: string };
    };

export const buildTransportConfig = (
  config: EmailTransportEnv = environment,
): TransportConfig | null => {
  if (!config.EMAIL_HOST || !config.EMAIL_USER || !config.EMAIL_PASSWORD) {
    return null;
  }

  // Nodemailer service names (e.g. "gmail") contain no dots, unlike SMTP hostnames.
  if (!config.EMAIL_HOST.includes(".")) {
    return {
      service: config.EMAIL_HOST,
      auth: {
        user: config.EMAIL_USER,
        pass: config.EMAIL_PASSWORD,
      },
    };
  }

  return {
    host: config.EMAIL_HOST,
    port: config.EMAIL_PORT,
    secure: config.EMAIL_PORT === 465,
    auth: {
      user: config.EMAIL_USER,
      pass: config.EMAIL_PASSWORD,
    },
  };
};

let cachedTransporter: Transporter | null = null;

export const getTransporter = (): Transporter | null => {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  const transportConfig = buildTransportConfig(environment);
  if (!transportConfig) {
    return null;
  }

  cachedTransporter = nodemailer.createTransport(transportConfig);
  return cachedTransporter;
};

/**
 * Sends transactional emails via Nodemailer when SMTP credentials are configured,
 * falls back to stdout logging in unconfigured local dev, and stays silent in tests.
 */
export const emailSender = {
  async sendEmail(input: SendEmailInput): Promise<void> {
    if (process.env.NODE_ENV === "test") {
      return;
    }

    const transporter = getTransporter();
    if (transporter) {
      await transporter.sendMail({
        from: environment.EMAIL_FROM || environment.EMAIL_USER,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      return;
    }

    console.log(
      `[EmailSender] To: ${input.to} | Subject: ${input.subject} | ${input.text}`,
    );
  },
};
