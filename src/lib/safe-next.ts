/** Where to go after signing in. Only a path on this website is accepted, never another address (open redirect). */
export function safeNext(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || value.length > 300) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n]/.test(value)) return fallback;
  return value;
}

/** Plain-English messages for the error codes the server puts on /login?error=... after a provider sign-in. */
export const PROVIDER_ERRORS: Record<string, string> = {
  access_denied: "Sign-in was cancelled.",
  bad_state: "That sign-in link expired or came from another browser. Please try again.",
  invalid_provider_token: "We could not verify that sign-in. Please try again.",
  provider_unreachable: "We could not reach the sign-in provider. Try again in a moment.",
  provider_email_unverified: "The provider has not confirmed your email address, so we cannot sign you in with it.",
  registration_disabled: "New accounts are not being accepted yet. Ask the owner for an invitation.",
  account_disabled: "This account is disabled.",
  too_many_attempts: "Too many attempts. Try again in a few minutes.",
  provider_disabled: "That sign-in option is not available.",
};
