import { describe, expect, it, vi } from "vitest";
import { verifyHonoTurnstile } from "../src/hono.js";

describe("verifyHonoTurnstile", () => {
  it("extracts cf-connecting-ip from Hono context and verifies Siteverify", async () => {
    const headers = new Map<string, string>([
      ["cf-connecting-ip", "198.51.100.77"],
      ["x-forwarded-for", "10.0.0.1"],
    ]);
    const mockCtx = {
      req: {
        header: (name: string) => headers.get(name.toLowerCase()),
      },
    };

    const fetchMock = vi.fn<typeof globalThis.fetch>((_url, init) => {
      const body = init?.body as URLSearchParams;
      expect(body.get("remoteip")).toBe("198.51.100.77");
      return Promise.resolve(
        Response.json({
          success: true,
          hostname: "open-vichar.pages.dev",
          action: "signup",
        }),
      );
    });

    const result = await verifyHonoTurnstile(mockCtx, {
      secret: "secret-key",
      token: "token-abc",
      expectedAction: "signup",
      expectedHostnames: "open-vichar.pages.dev",
      fetch: fetchMock,
    });

    expect(result).toEqual({
      ok: true,
      hostname: "open-vichar.pages.dev",
      action: "signup",
    });
  });
});
