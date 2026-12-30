# turnstile-edge-kit

[![npm version](https://img.shields.io/npm/v/turnstile-edge-kit.svg)](https://www.npmjs.com/package/turnstile-edge-kit)
[![CI](https://github.com/yashqn/turnstile-edge-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/yashqn/turnstile-edge-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](./package.json)

Fail-closed **Cloudflare Turnstile** Siteverify toolkit for edge and Node.js runtimes, paired with a zero-dependency Hono helper and a framework-agnostic React 18/19 `<TurnstileWidget />`.

## Features

- **Zero runtime dependencies** — Built exclusively on Web Standard APIs (`fetch`, `URLSearchParams`, `AbortSignal.timeout`).
- **Fail-closed security by default** — Rejects missing secrets, missing hostname allowlists, oversized tokens (`> 2048` chars), upstream HTTP errors, network timeouts, and `action` / `hostname` / `cdata` mismatches.
- **Modular subpath entrypoints** — Import only what your runtime needs without pulling React into edge workers or Hono into browser bundles.
- **Framework-agnostic React 18/19 widget** — Explicit-render `<TurnstileWidget />` with deduplicated script loading, automatic unmount cleanup, and `resetSignal` support for Next.js, Vite, Remix, Astro, and plain React SPAs.
- **Deterministic testing** — Injectable `fetch` and built-in official Cloudflare `TURNSTILE_TEST_KEYS` for local development and automated test suites.

## Package Entrypoints

| Entrypoint                 | Target Runtime                                        | Peer Dependencies                   | Exports                                                                                                                                                                          |
| -------------------------- | ----------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `turnstile-edge-kit`       | Cloudflare Workers, Node.js `>= 20`, Deno, Bun        | None                                | `verifyTurnstileToken`, `getTurnstilePublicConfig`, `extractClientIp`, `parseAllowedHostnames`, `TURNSTILE_SITEVERIFY_URL`, `TURNSTILE_SCRIPT_URL`, `TURNSTILE_TEST_KEYS`, types |
| `turnstile-edge-kit/hono`  | Hono on Cloudflare Workers / edge / Node.js           | None (structural `HonoLikeContext`) | `verifyHonoTurnstile`, `HonoLikeContext`, `VerifyHonoTurnstileOptions`                                                                                                           |
| `turnstile-edge-kit/react` | Browser / React 18 & 19 (Next.js, Vite, Remix, Astro) | `react >= 18.0.0` (optional)        | `TurnstileWidget`, `loadTurnstileScript`, widget prop types                                                                                                                      |

## Installation

```bash
npm install turnstile-edge-kit
```

> `react >= 18.0.0` is declared as an optional peer dependency and is only required when importing from `turnstile-edge-kit/react`. `hono` is not required as a dependency even when importing from `turnstile-edge-kit/hono`.

## Quick Start

### 1. Server-Side Siteverify (`turnstile-edge-kit`)

```ts
import { extractClientIp, verifyTurnstileToken } from "turnstile-edge-kit";

export interface Env {
  TURNSTILE_SECRET: string;
  TURNSTILE_HOSTNAMES: string; // e.g. "example.com,admin.example.com"
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  const body = (await request.json()) as { turnstileToken?: string };

  const verification = await verifyTurnstileToken({
    secret: env.TURNSTILE_SECRET,
    token: body.turnstileToken,
    expectedAction: "login",
    expectedHostnames: env.TURNSTILE_HOSTNAMES,
    remoteIp: extractClientIp(request.headers),
  });

  if (!verification.ok) {
    return Response.json({ error: verification.error, code: verification.code }, { status: 403 });
  }

  return Response.json({ ok: true, hostname: verification.hostname });
}
```

### 2. Exposing Public Config to the Client

Safely expose the public `siteKey` only when both `siteKey` and `secret` are configured:

```ts
import { getTurnstilePublicConfig } from "turnstile-edge-kit";

export function handleTurnstileConfig(env: {
  TURNSTILE_SITEKEY?: string;
  TURNSTILE_SECRET?: string;
}): Response {
  const config = getTurnstilePublicConfig({
    siteKey: env.TURNSTILE_SITEKEY,
    secret: env.TURNSTILE_SECRET,
  });
  // { enabled: true, siteKey: "0x..." } or { enabled: false, siteKey: null }
  return Response.json(config);
}
```

### 3. Hono Route Helper (`turnstile-edge-kit/hono`)

`verifyHonoTurnstile` automatically reads `cf-connecting-ip` (falling back to the first `x-forwarded-for` entry) from `c.req.header(...)`:

```ts
import { Hono } from "hono";
import { verifyHonoTurnstile } from "turnstile-edge-kit/hono";

type Bindings = {
  TURNSTILE_SECRET: string;
  TURNSTILE_HOSTNAMES: string;
};

const app = new Hono<{ Bindings: Bindings }>();

app.post("/api/signup", async (c) => {
  const body = await c.req.json<{ turnstileToken?: string }>();

  const verification = await verifyHonoTurnstile(c, {
    secret: c.env.TURNSTILE_SECRET,
    token: body.turnstileToken,
    expectedAction: "signup",
    expectedHostnames: c.env.TURNSTILE_HOSTNAMES,
  });

  if (!verification.ok) {
    return c.json({ error: verification.error, code: verification.code }, 403);
  }

  return c.json({ ok: true });
});
```

### 4. React 18/19 Widget (`turnstile-edge-kit/react`)

Includes `"use client"` so it works out of the box in Next.js App Router as well as Vite, Remix, and Astro:

```tsx
import { useState, type FormEvent } from "react";
import { TurnstileWidget } from "turnstile-edge-kit/react";

export function LoginForm({ siteKey }: { siteKey: string }) {
  const [token, setToken] = useState("");
  const [resetSignal, setResetSignal] = useState(0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turnstileToken: token }),
      });
    } finally {
      // Turnstile tokens are single-use: reset the widget after every submission attempt
      setResetSignal((n) => n + 1);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <TurnstileWidget
        siteKey={siteKey}
        action="login"
        theme="auto"
        size="normal"
        resetSignal={resetSignal}
        onToken={setToken}
        onExpire={() => setToken("")}
      />
      <button type="submit" disabled={!token}>
        Sign in
      </button>
    </form>
  );
}
```

## API Reference

### Core (`turnstile-edge-kit`)

#### `verifyTurnstileToken(options: VerifyTurnstileOptions): Promise<TurnstileVerifyResult>`

| Option               | Type                                                 | Default                    | Description                                                                                             |
| -------------------- | ---------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `secret`             | `string \| undefined`                                | **Required**               | Turnstile secret key from the Cloudflare Dashboard.                                                     |
| `token`              | `string \| undefined`                                | **Required**               | Client response token (`cf-turnstile-response` / `turnstileToken`).                                     |
| `expectedAction`     | `string`                                             | `undefined`                | When set, requires Siteverify `action` to strictly equal this value.                                    |
| `expectedHostnames`  | `string \| readonly string[] \| ReadonlySet<string>` | `undefined`                | Allowed production hostnames (comma-separated string, array, or `Set`, matched case-insensitively).     |
| `requireHostname`    | `boolean`                                            | `true`                     | Fails closed with `missing_hostnames` if `expectedHostnames` is empty while `secret` is set.            |
| `expectedCdata`      | `string`                                             | `undefined`                | When set, requires Siteverify `cdata` to strictly equal this value.                                     |
| `remoteIp`           | `string`                                             | `undefined`                | Optional client IP forwarded as `remoteip` to Siteverify.                                               |
| `idempotencyKey`     | `string`                                             | `undefined`                | Optional UUIDv4 idempotency key for safe Siteverify retries.                                            |
| `allowMissingSecret` | `boolean`                                            | `false`                    | When `true` and `secret` is empty, returns `{ ok: true, skipped: true }` (intended for local dev only). |
| `timeoutMs`          | `number`                                             | `10000`                    | Siteverify HTTP timeout in milliseconds via `AbortSignal.timeout`.                                      |
| `fetch`              | `typeof globalThis.fetch`                            | `globalThis.fetch`         | Custom `fetch` implementation for unit tests or proxies.                                                |
| `endpoint`           | `string`                                             | `TURNSTILE_SITEVERIFY_URL` | Optional override for the Siteverify endpoint URL.                                                      |

#### `TurnstileVerifyResult`

Returns a discriminated union on `ok`:

- **Success**: `{ ok: true, skipped?: boolean, hostname?: string, action?: string, challengeTs?: string, cdata?: string }`
- **Failure**: `{ ok: false, code: TurnstileFailureCode, error: string, errorCodes?: string[] }`

#### `TurnstileFailureCode`

| Code                  | Cause                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| `"missing_token"`     | Client token is missing or blank.                                                                  |
| `"token_too_long"`    | Client token exceeds `2048` characters.                                                            |
| `"missing_hostnames"` | `requireHostname` is `true` (default) and `expectedHostnames` is empty.                            |
| `"upstream_error"`    | Secret is missing (with `allowMissingSecret: false`) or Siteverify returned a non-2xx HTTP status. |
| `"network_error"`     | Network failure, timeout, or invalid JSON response from Siteverify.                                |
| `"invalid_token"`     | Siteverify returned `success !== true` (Cloudflare `error-codes` are attached in `errorCodes`).    |
| `"action_mismatch"`   | Returned `action` does not match `expectedAction`.                                                 |
| `"hostname_mismatch"` | Returned `hostname` is not in the `expectedHostnames` allowlist.                                   |
| `"cdata_mismatch"`    | Returned `cdata` does not match `expectedCdata`.                                                   |

#### Utility Functions & Constants

- `getTurnstilePublicConfig({ siteKey, secret }): TurnstilePublicConfig` — Returns `{ enabled: true, siteKey }` only when both values are non-empty.
- `extractClientIp(headers): string | undefined` — Reads `cf-connecting-ip` first, then the first entry of `x-forwarded-for`, across both `Headers` instances and plain header records.
- `parseAllowedHostnames(raw): Set<string>` — Normalizes a comma-separated string, array, or `Set` into a trimmed lowercase `Set<string>`.
- `TURNSTILE_SITEVERIFY_URL` — `"https://challenges.cloudflare.com/turnstile/v0/siteverify"`.
- `TURNSTILE_SCRIPT_URL` — `"https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"`.
- `TURNSTILE_TEST_KEYS` — Official Cloudflare dummy sitekeys and secret keys for local development and CI tests:

| Key                       | Value                                 | Behavior                      |
| ------------------------- | ------------------------------------- | ----------------------------- |
| `siteKeyAlwaysPass`       | `1x00000000000000000000AA`            | Always passes (visible)       |
| `siteKeyAlwaysBlock`      | `2x00000000000000000000AB`            | Always blocks (visible)       |
| `siteKeyForceInteractive` | `3x00000000000000000000FF`            | Forces interactive challenge  |
| `secretAlwaysPass`        | `1x0000000000000000000000000000000AA` | Always passes Siteverify      |
| `secretAlwaysFail`        | `2x0000000000000000000000000000000AA` | Always fails Siteverify       |
| `secretTokenSpent`        | `3x0000000000000000000000000000000AA` | Yields `timeout-or-duplicate` |

### Hono (`turnstile-edge-kit/hono`)

#### `verifyHonoTurnstile(c: HonoLikeContext, options: VerifyHonoTurnstileOptions): Promise<TurnstileVerifyResult>`

Extracts `remoteIp` from `c.req.header("cf-connecting-ip")` (or `x-forwarded-for`) and delegates directly to `verifyTurnstileToken`. Accepts `secret`, `token`, `expectedAction`, `expectedHostnames`, `requireHostname`, `allowMissingSecret`, and `fetch`.

### React (`turnstile-edge-kit/react`)

#### `<TurnstileWidget />`

| Prop          | Type                                  | Default                                           | Description                                                                       |
| ------------- | ------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `siteKey`     | `string \| null \| undefined`         | **Required**                                      | Public Turnstile sitekey. Renders `null` when empty.                              |
| `onToken`     | `(token: string) => void`             | **Required**                                      | Receives a fresh token on success, or `""` on expiration, error, or reset.        |
| `action`      | `string`                              | `undefined`                                       | Action identifier validated server-side via `expectedAction`.                     |
| `cData`       | `string`                              | `undefined`                                       | Custom payload validated server-side via `expectedCdata`.                         |
| `theme`       | `"auto" \| "light" \| "dark"`         | `"auto"`                                          | Widget color theme.                                                               |
| `size`        | `"normal" \| "compact" \| "flexible"` | `"normal"`                                        | Widget layout size.                                                               |
| `resetSignal` | `number`                              | `0`                                               | Incrementing this value calls `window.turnstile.reset(...)` and clears the token. |
| `className`   | `string`                              | `undefined`                                       | CSS class applied to the wrapper `<div>`.                                         |
| `testId`      | `string`                              | `turnstile-widget` or `turnstile-widget-<action>` | `data-testid` attribute on the wrapper `<div>`.                                   |
| `onExpire`    | `() => void`                          | `undefined`                                       | Called when a previously issued token expires.                                    |
| `onError`     | `(errorCode?: string) => void`        | `undefined`                                       | Called on widget error or script load failure (`"script-load-failed"`).           |

#### `loadTurnstileScript(): Promise<TurnstileGlobalApi>`

Injects Cloudflare's explicit-render Turnstile script once per document (`id="turnstile-edge-kit-script"`) and shares the in-flight promise across concurrently mounted widgets.

## Security Best Practices

1. **Keep fail-closed defaults in production**: Leave `allowMissingSecret: false` and `requireHostname: true` in production so misconfigured secrets or missing hostname allowlists never silently bypass verification.
2. **Always validate `expectedAction`**: Pass a distinct `action` per form (`"login"`, `"signup"`, `"password-reset"`) on both `<TurnstileWidget />` and `verifyTurnstileToken` to prevent cross-endpoint token replay.
3. **Always enforce `expectedHostnames`**: Restrict accepted tokens to your exact production hostnames so tokens minted on another domain cannot be replayed against your API.
4. **Reset after every attempt**: Turnstile tokens are single-use—increment `resetSignal` after each form submission (success or error) to mint a fresh token.
5. **Never ship test keys to production**: Only use `TURNSTILE_TEST_KEYS` in local development and automated tests.
6. **Vulnerability reporting**: See [SECURITY.md](./SECURITY.md) to report security issues privately.

## Testing

Inject a mock `fetch` into `verifyTurnstileToken` or `verifyHonoTurnstile` to test all verification outcomes deterministically without network access:

```ts
import { verifyTurnstileToken } from "turnstile-edge-kit";

const result = await verifyTurnstileToken({
  secret: "test-secret",
  token: "test-token",
  expectedAction: "login",
  expectedHostnames: "app.example.com",
  fetch: async () =>
    Response.json({
      success: true,
      hostname: "app.example.com",
      action: "login",
    }),
});
```

## Development

```bash
npm install
npm run check         # typecheck + format:check + lint + test + build + pack:smoke
npm run test:coverage # run unit tests with V8 coverage thresholds
```

## License

MIT © [Yash Kaushik](https://github.com/yashqn)
