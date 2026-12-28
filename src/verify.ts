import type {
  TurnstilePublicConfig,
  TurnstileSiteverifyPayload,
  TurnstileVerifyResult,
  VerifyTurnstileOptions,
} from "./types.js";

/** Official Cloudflare Turnstile server-side Siteverify URL. */
export const TURNSTILE_SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Official Cloudflare Turnstile explicit-render client script URL. */
export const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/**
 * Official Cloudflare Turnstile dummy keys for local development and automated testing.
 * Never use these keys in production!
 */
export const TURNSTILE_TEST_KEYS = {
  siteKeyAlwaysPass: "1x00000000000000000000AA",
  siteKeyAlwaysBlock: "2x00000000000000000000AB",
  siteKeyForceInteractive: "3x00000000000000000000FF",
  secretAlwaysPass: "1x0000000000000000000000000000000AA",
  secretAlwaysFail: "2x0000000000000000000000000000000AA",
  secretTokenSpent: "3x0000000000000000000000000000000AA",
} as const;

const MAX_TOKEN_LENGTH = 2048;
const DEFAULT_TIMEOUT_MS = 10_000;

/** Normalizes a comma-separated string, array, or Set of hostnames into a lowercase Set. */
export function parseAllowedHostnames(
  raw: string | readonly string[] | ReadonlySet<string> | undefined,
): Set<string> {
  if (raw === undefined) {
    return new Set();
  }
  const items: string[] = typeof raw === "string" ? raw.split(",") : Array.from(raw);
  const out = new Set<string>();
  for (const item of items) {
    const clean = item.trim().toLowerCase();
    if (clean.length > 0) {
      out.add(clean);
    }
  }
  return out;
}

/** Extracts the best client IP header (`cf-connecting-ip` first, then first `x-forwarded-for`). */
export function extractClientIp(
  headers: Headers | Record<string, string | readonly string[] | undefined>,
): string | undefined {
  const read = (name: string): string | undefined => {
    if (headers instanceof Headers) {
      return headers.get(name) ?? undefined;
    }
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower) {
        if (typeof v === "string") {
          return v;
        }
        if (Array.isArray(v) && typeof v[0] === "string") {
          return v[0];
        }
      }
    }
    return undefined;
  };

  const cfIp = read("cf-connecting-ip")?.trim();
  if (cfIp && cfIp.length > 0) {
    return cfIp;
  }
  const forwarded = read("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded && forwarded.length > 0) {
    return forwarded;
  }
  return undefined;
}

/** Returns public Turnstile widget status safe to expose from a `/turnstile/status` endpoint. */
export function getTurnstilePublicConfig(env: {
  siteKey?: string | undefined;
  secret?: string | undefined;
}): TurnstilePublicConfig {
  const siteKey = env.siteKey?.trim() ?? "";
  const secret = env.secret?.trim() ?? "";
  const enabled = siteKey.length > 0 && secret.length > 0;
  return {
    enabled,
    siteKey: enabled ? siteKey : null,
  };
}

/**
 * Fail-closed server-side Cloudflare Turnstile Siteverify verifier.
 * Validates `success === true`, optional `expectedAction`, lowercase `expectedHostnames`
 * allowlist, and optional `expectedCdata`.
 */
export async function verifyTurnstileToken(
  options: VerifyTurnstileOptions,
): Promise<TurnstileVerifyResult> {
  const secret = options.secret?.trim() ?? "";
  if (secret.length === 0) {
    if (options.allowMissingSecret === true) {
      return { ok: true, skipped: true };
    }
    return {
      ok: false,
      code: "upstream_error",
      error: "Turnstile secret key is not configured on the server.",
    };
  }

  const requireHostname = options.requireHostname ?? true;
  const allowedHostnames = parseAllowedHostnames(options.expectedHostnames);
  if (requireHostname && allowedHostnames.size === 0) {
    return {
      ok: false,
      code: "missing_hostnames",
      error: "Turnstile hostname allowlist is not configured on the server.",
    };
  }

  const rawToken = typeof options.token === "string" ? options.token.trim() : "";
  if (rawToken.length === 0) {
    return {
      ok: false,
      code: "missing_token",
      error: "Please complete the human verification check and try again.",
    };
  }
  if (rawToken.length > MAX_TOKEN_LENGTH) {
    return {
      ok: false,
      code: "token_too_long",
      error: "Verification token is invalid. Please refresh and try again.",
    };
  }

  const form = new URLSearchParams({
    secret,
    response: rawToken,
  });
  if (options.remoteIp && options.remoteIp.trim().length > 0) {
    form.set("remoteip", options.remoteIp.trim());
  }
  if (options.idempotencyKey && options.idempotencyKey.trim().length > 0) {
    form.set("idempotency_key", options.idempotencyKey.trim());
  }

  const fetchImpl = options.fetch ?? globalThis.fetch;
  const endpoint = options.endpoint ?? TURNSTILE_SITEVERIFY_URL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let payload: TurnstileSiteverifyPayload;
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return {
        ok: false,
        code: "upstream_error",
        error: "Bot verification service unavailable. Please try again.",
      };
    }
    payload = (await response.json()) as TurnstileSiteverifyPayload;
  } catch {
    return {
      ok: false,
      code: "network_error",
      error: "Bot verification could not be completed. Please try again.",
    };
  }

  const errorCodes = Array.isArray(payload["error-codes"]) ? payload["error-codes"] : undefined;

  if (payload.success !== true) {
    return {
      ok: false,
      code: "invalid_token",
      error: "Human verification failed or expired. Please try again.",
      ...(errorCodes !== undefined ? { errorCodes } : {}),
    };
  }

  if (options.expectedAction !== undefined && payload.action !== options.expectedAction) {
    return {
      ok: false,
      code: "action_mismatch",
      error: "Human verification action mismatch. Please try again.",
    };
  }

  const returnedHostname = (payload.hostname ?? "").trim().toLowerCase();
  if (allowedHostnames.size > 0 && !allowedHostnames.has(returnedHostname)) {
    return {
      ok: false,
      code: "hostname_mismatch",
      error: "Human verification hostname mismatch. Please try again.",
    };
  }

  if (options.expectedCdata !== undefined && payload.cdata !== options.expectedCdata) {
    return {
      ok: false,
      code: "cdata_mismatch",
      error: "Human verification payload mismatch. Please try again.",
    };
  }

  return {
    ok: true,
    ...(returnedHostname.length > 0 ? { hostname: returnedHostname } : {}),
    ...(payload.action !== undefined ? { action: payload.action } : {}),
    ...(payload.challenge_ts !== undefined ? { challengeTs: payload.challenge_ts } : {}),
    ...(payload.cdata !== undefined ? { cdata: payload.cdata } : {}),
  };
}
