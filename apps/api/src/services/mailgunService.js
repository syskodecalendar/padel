import FormData from "form-data";
import Mailgun from "mailgun.js";

/** Fixed sender for all transactional mail (OTP, bookings, announcements). */
export const TRANSACTIONAL_FROM = "Padel Tour Club <support@padeltourclub.com>";

let cachedClient = null;
/** @type {import("mailgun.js").Interfaces.IMailgunClient | null} */
let testClientOverride = null;

function isMailgunConfigured() {
  const apiKey = process.env.MAILGUN_API_KEY?.trim();
  const domain = process.env.MAILGUN_DOMAIN?.trim();
  return Boolean(apiKey && domain);
}

function getFromAddress() {
  const configured = process.env.MAIL_FROM?.trim();
  if (configured) return configured;
  return TRANSACTIONAL_FROM;
}

function normalizeRecipients(to) {
  if (Array.isArray(to)) return to;
  return [to];
}

function buildMailgunClient() {
  const mailgun = new Mailgun(FormData);
  const options = {
    username: "api",
    key: process.env.MAILGUN_API_KEY.trim()
  };
  const apiUrl = process.env.MAILGUN_API_URL?.trim();
  if (apiUrl) {
    options.url = apiUrl;
  }
  return mailgun.client(options);
}

function getMailgunClient() {
  if (testClientOverride) return testClientOverride;
  if (!cachedClient) {
    cachedClient = buildMailgunClient();
  }
  return cachedClient;
}

/**
 * @param {import("mailgun.js").Interfaces.IMailgunClient | null} client
 */
export function __setMailgunClientForTests(client) {
  testClientOverride = client;
  cachedClient = null;
}

export function __resetMailgunClientForTests() {
  testClientOverride = null;
  cachedClient = null;
}

export async function sendTransactionalEmail({ to, subject, text, html }) {
  if (!isMailgunConfigured()) {
    console.log(`[mailgun] skipped => ${to}: ${subject}\n${text}`);
    return { delivered: false, mocked: true };
  }

  const domain = process.env.MAILGUN_DOMAIN.trim();
  const message = {
    from: getFromAddress(),
    to: normalizeRecipients(to),
    subject,
    text
  };
  if (html) {
    message.html = html;
  }

  try {
    const mg = getMailgunClient();
    const data = await mg.messages.create(domain, message);
    console.log(`[mailgun] sent id=${data?.id ?? "n/a"} to=${normalizeRecipients(to).join(",")} subject=${subject}`);
    return { delivered: true, mocked: false, id: data?.id };
  } catch (error) {
    const detail = error?.message ?? String(error);
    console.warn(`[mailgun] delivery failed for ${to}: ${detail}`);
    return { delivered: false, mocked: true, error: detail };
  }
}
