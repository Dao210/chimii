/**
 * Map backend auth errors to user-facing strings. The backend returns raw
 * English messages that are fine for logs but should not surface as-is —
 * we map the known shapes to friendlier copy and fall back to the caller's
 * default for anything unrecognised.
 */
export function mapAuthError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const body = "body" in err ? err.body : undefined;
  const detail = body && typeof body === "object" && "error" in body ? body.error : undefined;
  const msg = (typeof detail === "string" ? detail : err.message).toLowerCase();
  if (/registration is disabled/.test(msg)) {
    return "Sign in with an existing account or contact your administrator.";
  }
  if (/sms login unavailable|failed to send sms/.test(msg)) {
    return "Could not send the text message. Try again later or use email.";
  }
  if (/invalid|incorrect|wrong/.test(msg)) {
    return "That code didn't match. Double-check and try again.";
  }
  if (/expired/.test(msg)) {
    return "That code has expired. Tap resend to get a new one.";
  }
  if (/rate.?limit|too many|throttle|please wait/.test(msg)) {
    return "Too many attempts. Wait a moment and try again.";
  }
  if (/network|fetch|timeout|unreachable/.test(msg)) {
    return "Can't reach Chimii. Check your connection and retry.";
  }
  return fallback;
}
