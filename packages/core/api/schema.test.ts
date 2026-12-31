import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiClient } from "./client";
import { parseWithFallback } from "./schema";

// Helper: stub fetch with a single JSON response. Status defaults to 200.
function stubFetchJson(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// These tests cover the five failure modes that white-screened the desktop
// app in past incidents. The contract is: a malformed response degrades to
// an empty/safe shape, never throws into React.
describe("ApiClient schema fallback", () => {
  describe("verification codes", () => {
    const client = new ApiClient("https://api.example.test");
    const contact = { phone: "13800001234" };

    it("keeps phone and email requests separate", async () => {
      stubFetchJson({ message: "Verification code sent" });
      await client.sendCode(contact);
      expect(vi.mocked(fetch).mock.calls[0]?.[1]?.body).toBe(JSON.stringify(contact));
      stubFetchJson({ token: "token", user: { id: "u", masked_phone: "138****1234" } });
      const login = await client.verifyCode(contact, "123456");
      expect(login.user.masked_phone).toBe("138****1234");
      expect(vi.mocked(fetch).mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ ...contact, code: "123456" }));
      stubFetchJson({ message: "Verification code sent" });
      await client.sendCode({ email: "test@example.com" });
      expect(vi.mocked(fetch).mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ email: "test@example.com" }));
    });

    it("rejects malformed sends and never returns a partial login", async () => {
      stubFetchJson({ message: 123 });
      await expect(client.sendCode(contact)).rejects.toThrow();
      for (const raw of [{}, { token: "secret", user: { id: "" } }, { token: "", user: { id: "u" } }]) {
        stubFetchJson(raw);
        await expect(client.verifyCode(contact, "123456")).rejects.toThrow();
      }
    });
  });

  describe("getConfig", () => {
    it("requires an explicit SMS capability from the server", async () => {
      const client = new ApiClient("https://api.example.test");
      for (const value of [undefined, "true", true, false]) {
        stubFetchJson({ sms_login_enabled: value });
        expect((await client.getConfig()).sms_login_enabled).toBe(value === true);
      }
    });


  });

});

// Direct tests for the helper, decoupled from any specific endpoint —
// guards against an endpoint refactor masking a regression in the helper.
describe("parseWithFallback", () => {
  const opts = { endpoint: "TEST /unit" };

  it("returns parsed data on success", () => {
    const schema = z.object({ id: z.string() });
    const out = parseWithFallback({ id: "x" }, schema, { id: "fallback" }, opts);
    expect(out).toEqual({ id: "x" });
  });

  it("returns the fallback when validation fails", () => {
    const schema = z.object({ id: z.string() });
    const fallback = { id: "fallback" };
    const out = parseWithFallback({ id: 123 }, schema, fallback, opts);
    expect(out).toBe(fallback);
  });

  it("returns the fallback when data is null", () => {
    const schema = z.object({ id: z.string() });
    const fallback = { id: "fallback" };
    const out = parseWithFallback(null, schema, fallback, opts);
    expect(out).toBe(fallback);
  });
});
