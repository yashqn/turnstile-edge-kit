# `turnstile-edge-kit`

Fail-closed **Cloudflare Turnstile** Siteverify toolkit for edge and Node.js runtimes, paired with a zero-lock-in Hono helper and a framework-agnostic React 18/19 `<TurnstileWidget />`.

Originally extracted from [Open Vichar](https://open-vichar.pages.dev).

## Features

- **Zero runtime dependencies** — uses native `fetch`, `URLSearchParams`, and `AbortSignal.timeout`.
- **Fail-closed security by default** — validates `success === true`, `expectedAction`, lowercase `expectedHostnames` allowlist, optional `expectedCdata`, and token length caps (`<= 2048` chars).
- **Multi-entrypoint architecture**:
  - `turnstile-edge-kit` — core server verifier, public status helper, IP extraction, and official Cloudflare test keys.
  - `turnstile-edge-kit/hono` — lightweight `verifyHonoTurnstile(c, ...)` helper with zero hard dependency on `hono`.
  - `turnstile-edge-kit/react` — explicit-render `<TurnstileWidget />` with deduplicated script loading (works in Next.js, Vite, Remix, Astro, and plain React SPAs).
- **Testable** — injectable `fetch` for deterministic unit tests.

## Installation

```bash
npm install turnstile-edge-kit
```

## Quick Start

### 1. Server-Side Siteverify (Cloudflare Workers / Node / Hono)

```ts
import { verifyTurnstileToken, extractClientIp } from "turnstile-edge-kit";

const check = await verifyTurnstileToken({
  secret: env.TURNSTILE_SECRET,
  token: body.turnstileToken,
  expectedAction: "login",
  expectedHostnames: env.TURNSTILE_HOSTNAMES, // "example.com,admin.example.com"
  remoteIp: extractClientIp(request.headers),
});

if (!check.ok) {
  return Response.json({ error: check.error, code: check.code }, { status: 403 });
}
```

### 2. Hono Route Helper (`turnstile-edge-kit/hono`)

```ts
import { verifyHonoTurnstile } from "turnstile-edge-kit/hono";

const check = await verifyHonoTurnstile(c, {
  secret: c.env.TURNSTILE_SECRET,
  token: body.turnstileToken,
  expectedAction: "signup",
  expectedHostnames: c.env.TURNSTILE_HOSTNAMES,
});
```

### 3. React Widget (`turnstile-edge-kit/react`)

```tsx
import { useState } from "react";
import { TurnstileWidget } from "turnstile-edge-kit/react";

export function LoginForm({ siteKey }: { siteKey: string }) {
  const [token, setToken] = useState("");
  const [resetSignal, setResetSignal] = useState(0);

  return (
    <form
      onSubmit={() => {
        // After submitting (or on error), bump resetSignal to force a fresh token:
        setResetSignal((n) => n + 1);
      }}
    >
      <TurnstileWidget
        siteKey={siteKey}
        action="login"
        theme="auto"
        resetSignal={resetSignal}
        onToken={setToken}
      />
      <button type="submit" disabled={!token}>
        Sign in
      </button>
    </form>
  );
}
```

## Development

```bash
npm install
npm run check         # typecheck + prettier + eslint + vitest + build + pack:smoke
npm run test:coverage # run unit tests with V8 coverage thresholds
```

## License

MIT © [Yash Kaushik](https://github.com/yashqn)
