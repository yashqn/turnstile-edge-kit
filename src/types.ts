/** Raw JSON payload returned by Cloudflare Turnstile Siteverify. */
export interface TurnstileSiteverifyPayload {
  success?: boolean;
  challenge_ts?: string;
  hostname?: string;
  action?: string;
  cdata?: string;
  "error-codes"?: string[];
}

/** Machine-readable failure reason returned when verification fails closed. */
export type TurnstileFailureCode =
  | "missing_token"
  | "token_too_long"
  | "missing_hostnames"
  | "network_error"
  | "upstream_error"
  | "invalid_token"
  | "action_mismatch"
  | "hostname_mismatch"
  | "cdata_mismatch";

/** Discriminated verification outcome returned by `verifyTurnstileToken`. */
export type TurnstileVerifyResult =
  | {
      ok: true;
      skipped?: boolean;
      hostname?: string;
      action?: string;
      challengeTs?: string;
      cdata?: string;
    }
  | {
      ok: false;
      code: TurnstileFailureCode;
      error: string;
      errorCodes?: string[];
    };

/** Public widget configuration safe to expose to frontend clients. */
export interface TurnstilePublicConfig {
  enabled: boolean;
  siteKey: string | null;
}

/** Options passed to `verifyTurnstileToken`. */
export interface VerifyTurnstileOptions {
  /** Turnstile secret key from Cloudflare Dashboard. */
  secret: string | undefined;
  /** Client response token (`cf-turnstile-response` / `turnstileToken`). */
  token: string | undefined;
  /** Expected widget `action` (validated strictly when provided). */
  expectedAction?: string | undefined;
  /** Allowed production hostnames (comma-separated string, array, or Set). */
  expectedHostnames?: string | readonly string[] | ReadonlySet<string> | undefined;
  /** Require a non-empty `expectedHostnames` allowlist when secret is set (defaults to `true`). */
  requireHostname?: boolean | undefined;
  /** Optional expected `cdata` string. */
  expectedCdata?: string | undefined;
  /** Optional client IP (`cf-connecting-ip` / `x-forwarded-for`). */
  remoteIp?: string | undefined;
  /** Optional UUIDv4 idempotency key for safe retries. */
  idempotencyKey?: string | undefined;
  /**
   * When `true` and `secret` is empty/undefined, returns `{ ok: true, skipped: true }`
   * (useful for local development without Turnstile credentials). Defaults to `false` (fail closed).
   */
  allowMissingSecret?: boolean | undefined;
  /** Siteverify HTTP timeout in milliseconds (defaults to `10000`). */
  timeoutMs?: number | undefined;
  /** Optional custom `fetch` implementation (defaults to global `fetch`). */
  fetch?: typeof globalThis.fetch | undefined;
  /** Optional override for the Siteverify endpoint URL. */
  endpoint?: string | undefined;
}

/** Supported Turnstile widget themes. */
export type TurnstileTheme = "auto" | "light" | "dark";

/** Supported Turnstile widget sizes. */
export type TurnstileSize = "normal" | "compact" | "flexible";

/** Props for the framework-agnostic React `<TurnstileWidget />`. */
export interface TurnstileWidgetProps {
  /** Cloudflare Turnstile public sitekey. If `null` or empty, nothing renders. */
  siteKey: string | null | undefined;
  /** Logical action tag (e.g. `"login"`, `"signup"`, `"forgot-password"`). */
  action?: string | undefined;
  /** Custom data passed back by Siteverify (`cdata`). */
  cData?: string | undefined;
  /** Widget visual theme (defaults to `"auto"`). */
  theme?: TurnstileTheme | undefined;
  /** Widget size (defaults to `"normal"`). */
  size?: TurnstileSize | undefined;
  /** Increment to reset the widget and clear the token after a form attempt. */
  resetSignal?: number | undefined;
  /** Optional wrapper CSS class name. */
  className?: string | undefined;
  /** Optional `data-testid` attribute for automated tests. */
  testId?: string | undefined;
  /** Called with a fresh verification token (or `""` on expiration/error/reset). */
  onToken: (token: string) => void;
  /** Optional callback fired when a token expires. */
  onExpire?: (() => void) | undefined;
  /** Optional callback fired when the Turnstile widget reports a client error. */
  onError?: ((errorCode?: string) => void) | undefined;
}
