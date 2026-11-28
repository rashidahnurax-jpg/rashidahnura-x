export class EmailConfigurationError extends Error {
  constructor() {
    super("Password reset email is not configured.");
    this.name = "EmailConfigurationError";
  }
}

export class EmailDeliveryError extends Error {
  constructor(status?: number) {
    super(status ? `Password reset email delivery failed (HTTP ${status}).` : "Password reset email service is unavailable.");
    this.name = "EmailDeliveryError";
  }
}

export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.NURAX_EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new EmailConfigurationError();

  const escapedUrl = resetUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Reset your NURA-X STUDIO password",
        text: `Use this secure link to reset your NURA-X STUDIO password. It expires in one hour:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#12383a"><p>We received a request to reset your NURA-X STUDIO password.</p><p><a href="${escapedUrl}" style="display:inline-block;background:#30d5b4;color:#073b3c;padding:12px 20px;text-decoration:none;font-weight:bold">Reset password</a></p><p>This secure link expires in one hour. If you did not request a reset, you can ignore this email.</p></div>`,
      }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new EmailDeliveryError();
  }

  if (!response.ok) {
    await response.body?.cancel();
    throw new EmailDeliveryError(response.status);
  }

  await response.body?.cancel();
}
