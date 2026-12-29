import { sendTransactionalEmail } from "./mailgunService.js";

/** @deprecated Prefer emailTemplates + mailgunService directly */
export async function sendEmail({ to, subject, text, html }) {
  return sendTransactionalEmail({ to, subject, text, html });
}
