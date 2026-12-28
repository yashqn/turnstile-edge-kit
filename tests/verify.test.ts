import { describe, expect, it, vi } from "vitest";
import {
  extractClientIp,
  getTurnstilePublicConfig,
  parseAllowedHostnames,
  TURNSTILE_SITEVERIFY_URL,
  verifyTurnstileToken,
} from "../src/index.js";

describe("parseAllowedHostnames & helpers", () => {
  it("normalizes comma-separated strings, arrays, and sets to lowercase", () => {
    expect([...parseAllowedHostnames(" Example.com , APP.Example.com, ")]).toEqual([
      "example.com",
      "app.example.com",
    ]);
    expect([...parseAllowedHostnames(["A.DEV", "b.dev"])]).toEqual(["a.dev", "b.dev"]);
    expect([...parseAllowedHostnames(undefined)]).toEqual([]);
  });

  it("extracts cf-connecting-ip before x-forwarded-for across Headers and plain records", () => {
    const headers = new Headers({
      "cf-connecting-ip": "203.0.113.10",
      "x-forwarded-for": "198.51.100.1, 10.0.0.1",
    });
    expect(extractClientIp(headers)).toBe("203.0.113.10");
    expect(extractClientIp({ "X-Forwarded-For": "198.51.100.2, 10.0.0.1" })).toBe("198.51.100.2");
    expect(extractClientIp({ "cf-connecting-ip": ["203.0.113.11"] })).toBe("203.0.113.11");
    expect(extractClientIp({})).toBeUndefined();
  });

  it("exposes siteKey only when both siteKey and secret are configured", () => {
    expect(getTurnstilePublicConfig({ siteKey: "0xABC", secret: "0xSECRET" })).toEqual({
      enabled: true,
      siteKey: "0xABC",
    });
    expect(getTurnstilePublicConfig({ siteKey: "0xABC", secret: "" })).toEqual({
      enabled: false,
      siteKey: null,
    });
  });
});

describe("verifyTurnstileToken", () => {
  it("fails closed by default when secret or hostnames or token are missing", async () => {
    expect(await verifyTurnstileToken({ secret: "", token: "tok" })).toMatchObject({
      ok: false,
      code: "upstream_error",
    });

    expect(await verifyTurnstileToken({ secret: "", token: "", allowMissingSecret: true })).toEqual(
      { ok: true, skipped: true },
    );

    expect(await verifyTurnstileToken({ secret: "sec", token: "tok" })).toMatchObject({
      ok: false,
      code: "missing_hostnames",
    });

    expect(
      await verifyTurnstileToken({
        secret: "sec",
        token: "   ",
        expectedHostnames: "example.com",
      }),
    ).toMatchObject({ ok: false, code: "missing_token" });

    expect(
      await verifyTurnstileToken({
        secret: "sec",
        token: "x".repeat(2049),
        expectedHostnames: "example.com",
      }),
    ).toMatchObject({ ok: false, code: "token_too_long" });
  });

  it("verifies a valid Siteverify response including action, hostname, remoteIp, and cdata", async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>((url, init) => {
      expect(url).toBe(TURNSTILE_SITEVERIFY_URL);
      expect(init?.method).toBe("POST");
      const body = init?.body as URLSearchParams;
      expect(body.get("secret")).toBe("live-secret");
      expect(body.get("response")).toBe("valid-token-123");
      expect(body.get("remoteip")).toBe("203.0.113.5");
      expect(body.get("idempotency_key")).toBe("idem-1");

      return Promise.resolve(
        Response.json({
          success: true,
          hostname: "Open-Vichar.Pages.Dev",
          action: "login",
          cdata: "session-42",
          challenge_ts: "2026-12-28T10:00:00Z",
        }),
      );
    });

    const res = await verifyTurnstileToken({
      secret: "live-secret",
      token: "valid-token-123",
      expectedAction: "login",
      expectedHostnames: "open-vichar.pages.dev,open-vichar-admin.pages.dev",
      expectedCdata: "session-42",
      remoteIp: "203.0.113.5",
      idempotencyKey: "idem-1",
      fetch: fetchMock,
    });

    expect(res).toEqual({
      ok: true,
      hostname: "open-vichar.pages.dev",
      action: "login",
      cdata: "session-42",
      challengeTs: "2026-12-28T10:00:00Z",
    });
  });

  it("rejects action mismatch, hostname mismatch, cdata mismatch, invalid tokens, and upstream/network errors", async () => {
    const respond = (payload: unknown, status = 200) =>
      vi.fn<typeof globalThis.fetch>(() =>
        Promise.resolve(
          new Response(JSON.stringify(payload), {
            status,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      );

    expect(
      await verifyTurnstileToken({
        secret: "s",
        token: "t",
        expectedAction: "signup",
        expectedHostnames: "example.com",
        fetch: respond({ success: true, hostname: "example.com", action: "login" }),
      }),
    ).toMatchObject({ ok: false, code: "action_mismatch" });

    expect(
      await verifyTurnstileToken({
        secret: "s",
        token: "t",
        expectedHostnames: "example.com",
        fetch: respond({ success: true, hostname: "evil.example" }),
      }),
    ).toMatchObject({ ok: false, code: "hostname_mismatch" });

    expect(
      await verifyTurnstileToken({
        secret: "s",
        token: "t",
        expectedHostnames: "example.com",
        expectedCdata: "expected",
        fetch: respond({ success: true, hostname: "example.com", cdata: "other" }),
      }),
    ).toMatchObject({ ok: false, code: "cdata_mismatch" });

    expect(
      await verifyTurnstileToken({
        secret: "s",
        token: "t",
        expectedHostnames: "example.com",
        fetch: respond({ success: false, "error-codes": ["timeout-or-duplicate"] }),
      }),
    ).toMatchObject({
      ok: false,
      code: "invalid_token",
      errorCodes: ["timeout-or-duplicate"],
    });

    expect(
      await verifyTurnstileToken({
        secret: "s",
        token: "t",
        expectedHostnames: "example.com",
        fetch: respond({}, 503),
      }),
    ).toMatchObject({ ok: false, code: "upstream_error" });

    expect(
      await verifyTurnstileToken({
        secret: "s",
        token: "t",
        expectedHostnames: "example.com",
        fetch: vi.fn<typeof globalThis.fetch>(() => Promise.reject(new Error("timeout"))),
      }),
    ).toMatchObject({ ok: false, code: "network_error" });
  });
});
