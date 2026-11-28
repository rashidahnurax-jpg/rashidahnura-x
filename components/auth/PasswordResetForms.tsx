"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";

export function PasswordResetRequestForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [developmentUrl, setDevelopmentUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setDevelopmentUrl(null);
    setBusy(true);

    try {
      const response = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "We could not request a password reset.");
        return;
      }
      setMessage(data.message ?? "If an active account uses that email, a secure reset link is on its way.");
      setDevelopmentUrl(data.developmentResetUrl ?? null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8">
      {message ? (
        <div className="space-y-4">
          <p role="status" className="rounded-sm border border-turquoise/30 bg-turquoise/10 px-4 py-3 text-[12px] leading-relaxed text-teal-950">
            {message}
          </p>
          {developmentUrl && (
            <a href={developmentUrl} className="btn-outline w-full">
              Open local reset link <ArrowRight className="h-3.5 w-3.5" />
            </a>
          )}
          <Link href="/signin" className="block text-center text-[11px] font-semibold text-teal-900 underline underline-offset-2">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-[13px] leading-relaxed text-ink/55">
            Enter the email on your account. If it is active, we&apos;ll send a private reset link that expires in one hour.
          </p>
          <div>
            <label htmlFor="reset-request-email" className="field-label">Email</label>
            <input
              id="reset-request-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@studio.com"
              className="field mt-2"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-sm border border-red-900/15 bg-red-50 px-3 py-2.5 text-[12px] text-red-800">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? "Sending request…" : "Send reset link"}
            {!busy && <ArrowRight className="h-4 w-4" />}
          </button>
          <Link href="/signin" className="block pt-1 text-center text-[11px] font-semibold text-teal-900 underline underline-offset-2">
            Back to sign in
          </Link>
        </form>
      )}
    </div>
  );
}

export function PasswordResetCompleteForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!token) {
      setError("This reset link is missing its security token. Request a new link.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "We could not update your password.");
        return;
      }
      setMessage(data.message ?? "Your password has been updated.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (message) {
    return (
      <div className="mt-8 space-y-4">
        <p role="status" className="rounded-sm border border-turquoise/30 bg-turquoise/10 px-4 py-3 text-[12px] leading-relaxed text-teal-950">
          {message}
        </p>
        <Link href="/signin" className="btn-primary w-full">
          Continue to sign in <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-4">
      <p className="text-[13px] leading-relaxed text-ink/55">
        Choose a new password with at least 12 characters. Reset links can only be used once.
      </p>
      <div>
        <label htmlFor="reset-new-password" className="field-label">New password</label>
        <input
          id="reset-new-password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="At least 12 characters"
          className="field mt-2"
        />
      </div>
      <div>
        <label htmlFor="reset-confirm-password" className="field-label">Confirm new password</label>
        <input
          id="reset-confirm-password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          placeholder="Repeat the new password"
          className="field mt-2"
        />
      </div>
      {error && (
        <p role="alert" className="rounded-sm border border-red-900/15 bg-red-50 px-3 py-2.5 text-[12px] text-red-800">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {busy ? "Updating password…" : "Update password"}
        {!busy && <ArrowRight className="h-4 w-4" />}
      </button>
      <Link href="/signin?reset=request" className="block pt-1 text-center text-[11px] font-semibold text-teal-900 underline underline-offset-2">
        Request a new reset link
      </Link>
    </form>
  );
}
