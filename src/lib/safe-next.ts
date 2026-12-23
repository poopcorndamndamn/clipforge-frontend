const DUMMY_ORIGIN = "http://next.invalid";
const MAX_LENGTH = 300;
/** Every ASCII control character, space and DEL. The URL parser silently strips TAB, CR and LF, so "/\t/evil.example" would become "//evil.example". */
const FORBIDDEN = /[\u0000- \u007f\\]/;
/** The same characters written as %XX (TAB, CR, LF, other controls, backslash, and an encoded slash right after the first one): a server or proxy that decodes twice would turn these into the dangerous forms above. */
const ENCODED_FORBIDDEN = /%(?:[01][0-9a-f]|7f|5c|2f)/i;

/**
 * Where to go after signing in. Only a path on this website is accepted, never another address (open redirect).
 * The value is rejected when it is not a string, is long, starts with anything but a single "/", holds a control
 * character or backslash, or when parsing it against a dummy origin lands on another origin.
 */
export function safeNext(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_LENGTH) return fallback;
  if (value[0] !== "/" || value[1] === "/" || FORBIDDEN.test(value) || ENCODED_FORBIDDEN.test(value)) return fallback;
  let parsed: URL;
  try {
    parsed = new URL(value, DUMMY_ORIGIN);
  } catch {
    return fallback;
  }
  if (parsed.origin !== DUMMY_ORIGIN) return fallback;
  // Dot-segments and %2e are resolved by the parser: "/.//evil.com" and "/a/..//evil.com" become the path "//evil.com", which
  // anything that reuses the normalised path (a CDN, later code) would read as another host.
  if (parsed.pathname.startsWith("//")) return fallback;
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
