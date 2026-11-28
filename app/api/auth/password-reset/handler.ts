import { db, get, nowIso, ready, transaction } from "@/lib/db";
import { clientIp, jsonError, jsonOk, normalizeEmail, readJson, sameOrigin } from "@/lib/http";
import { EmailConfigurationError, sendPasswordResetEmail } from "@/lib/email";
import { hashPassword, randomToken, sha256 } from "@/lib/password";

export const runtime = "nodejs";

const TOKEN_LIFETIME_MS = 60 * 60 * 1000;
const REQUEST_WINDOW_MS = 60 * 60 * 1000;
const MAX_EMAIL_REQUESTS = 5;
const MAX_CLIENT_REQUESTS = 10;

function publicOrigin(req: Request): string | null {
  const configured = process.env.NURAX_PUBLIC_URL?.trim();
  const deployment = process.env.VERCEL_URL?.trim();
  const origin =
    configured || (deployment ? `https://${deployment}` : process.env.NODE_ENV === "production" ? "" : new URL(req.url).origin);
  if (!origin) return null;

  try {
    const url = new URL(origin);
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  if (!sameOrigin(req)) return jsonError("Invalid origin", 403);
  await ready();
  const { action } = await params;

  if (action === "request") return requestReset(req);
  if (action === "complete") return completeReset(req);
  return jsonError("Not found.", 404);
}

async function requestReset(req: Request): Promise<Response> {
  const body = await readJson<{ email?: string }>(req);
  const email = normalizeEmail(body?.email);
  if (!email) return jsonError("Enter a valid email address.", 400);

  const origin = publicOrigin(req);
  const mailConfigured = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.NURAX_EMAIL_FROM?.trim());
  if (!origin || (process.env.NODE_ENV === "production" && !mailConfigured)) {
    return jsonError("Password reset email is not configured. Contact the NURA-X administrator.", 503);
  }

  const now = nowIso();
  const since = new Date(Date.now() - REQUEST_WINDOW_MS).toISOString();
  const emailHash = sha256(email);
  const client = sha256(clientIp(req).slice(0, 100));
  const token = randomToken(32);
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + TOKEN_LIFETIME_MS).toISOString();

  const result = transaction(() => {
    db.prepare("DELETE FROM password_reset_attempts WHERE created_at < ?").run(since);
    db.prepare("DELETE FROM password_reset_tokens WHERE expires_at < ? OR used_at IS NOT NULL").run(now);

    const emailAttempts =
      get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM password_reset_attempts WHERE email_hash = ? AND created_at >= ?",
        emailHash,
        since,
      )?.count ?? 0;
    const clientAttempts =
      get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM password_reset_attempts WHERE client = ? AND created_at >= ?",
        client,
        since,
      )?.count ?? 0;

    if (emailAttempts >= MAX_EMAIL_REQUESTS || clientAttempts >= MAX_CLIENT_REQUESTS) {
      return { kind: "rate_limited" as const };
    }

    db.prepare("INSERT INTO password_reset_attempts (email_hash, client, created_at) VALUES (?, ?, ?)").run(
      emailHash,
      client,
      now,
    );
    const user = get<{ id: string }>(
      "SELECT id FROM users WHERE email = ? COLLATE NOCASE AND status = 'active'",
      email,
    );
    if (!user) return { kind: "no_account" as const };

    db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").run(user.id);
    db.prepare(
      "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    ).run(tokenHash, user.id, expiresAt, now);
    return { kind: "issued" as const };
  });

  if (result.kind === "rate_limited") {
    return jsonError("Too many reset requests. Please try again later.", 429);
  }

  const message = "If an active account uses that email, a secure reset link is on its way.";
  if (result.kind === "no_account") return jsonOk({ message });

  const resetUrl = new URL(`/signin?reset=complete&token=${encodeURIComponent(token)}`, origin).toString();
  if (!mailConfigured) {
    return jsonOk({ message, developmentResetUrl: resetUrl });
  }

  try {
    await sendPasswordResetEmail(email, resetUrl);
  } catch (error) {
    db.prepare("DELETE FROM password_reset_tokens WHERE token_hash = ?").run(tokenHash);
    console.error("NURA-X password reset email delivery failed.", error);
    if (error instanceof EmailConfigurationError) {
      return jsonError("Password reset email is not configured. Contact the NURA-X administrator.", 503);
    }
    return jsonError("We could not deliver a reset email right now. Please try again later.", 502);
  }

  return jsonOk({ message });
}

async function completeReset(req: Request): Promise<Response> {
  const body = await readJson<{ token?: string; password?: string }>(req);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (token.length < 32 || token.length > 128) return jsonError("This reset link is invalid or expired.", 400);
  if (password.length < 12 || password.length > 128) {
    return jsonError("Choose a password between 12 and 128 characters.", 400);
  }

  const tokenHash = sha256(token);
  const now = nowIso();
  const reset = get<{ user_id: string; status: string }>(
    `SELECT t.user_id, u.status
     FROM password_reset_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > ?`,
    tokenHash,
    now,
  );
  if (!reset || reset.status !== "active") return jsonError("This reset link is invalid or expired.", 400);

  const passwordHash = hashPassword(password);
  const updated = transaction(() => {
    const activeUser = get<{ id: string }>(
      "SELECT id FROM users WHERE id = ? AND status = 'active'",
      reset.user_id,
    );
    if (!activeUser) return false;

    const consumed = db
      .prepare(
        "UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?",
      )
      .run(now, tokenHash, now);
    if (Number(consumed.changes) !== 1) return false;

    const changed = db
      .prepare("UPDATE users SET password_hash = ? WHERE id = ? AND status = 'active'")
      .run(passwordHash, reset.user_id);
    if (Number(changed.changes) !== 1) throw new Error("Password reset account could not be updated.");

    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(reset.user_id);
    return true;
  });

  if (!updated) return jsonError("This reset link is invalid or expired.", 400);
  return jsonOk({ message: "Your password has been updated. Sign in with your new password." });
}
