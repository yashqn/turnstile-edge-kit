import type { TurnstileVerifyResult } from "./types.js";
import { verifyTurnstileToken } from "./verify.js";

/** Structural subset of Hono's `Context` so `turnstile-edge-kit/hono` requires zero hard dependency on `hono`. */
export interface HonoLikeContext {
  req: {
    header(name: string): string | undefined;
  };
}

/** Options for verifying a Turnstile token inside a Hono route handler on Cloudflare Workers. */
export interface VerifyHonoTurnstileOptions {
  /** Turnstile secret key (e.g. `c.env.TURNSTILE_SECRET`). */
  secret: string | undefined;
  /** Client response token parsed from JSON/form body. */
  token: string | undefined;
  /** Expected Turnstile widget action (e.g. `"login"`, `"signup"`). */
  expectedAction?: string | undefined;
  /** Allowed hostnames (e.g. `c.env.TURNSTILE_HOSTNAMES`). */
  expectedHostnames?: string | readonly string[] | ReadonlySet<string> | undefined;
  /** Require non-empty `expectedHostnames` when secret is set (defaults to `true`). */
  requireHostname?: boolean | undefined;
  /** Allow missing secret in local development (defaults to `false`, fail closed). */
  allowMissingSecret?: boolean | undefined;
  /** Optional custom `fetch` implementation for testing. */
  fetch?: typeof globalThis.fetch | undefined;
}

/**
 * Convenience helper for Hono route handlers on Cloudflare Workers.
 * Automatically extracts `cf-connecting-ip` (falling back to `x-forwarded-for`)
 * from `c.req.header(...)` and delegates to `verifyTurnstileToken`.
 */
export async function verifyHonoTurnstile(
  c: HonoLikeContext,
  options: VerifyHonoTurnstileOptions,
): Promise<TurnstileVerifyResult> {
  const remoteIp =
    c.req.header("cf-connecting-ip")?.trim() ||
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    undefined;

  return verifyTurnstileToken({
    secret: options.secret,
    token: options.token,
    expectedAction: options.expectedAction,
    expectedHostnames: options.expectedHostnames,
    requireHostname: options.requireHostname,
    allowMissingSecret: options.allowMissingSecret,
    remoteIp,
    fetch: options.fetch,
  });
}
