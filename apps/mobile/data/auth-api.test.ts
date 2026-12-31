import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mapAuthError } from "@/lib/auth-error";
import { api, ApiError } from "./api";

vi.hoisted(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://fixture.invalid";
});
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-constants", () => ({
  default: { expoConfig: { version: "0.2.0" } },
}));
vi.mock("./workspace-store", () => ({ getCurrentSlug: () => null }));

describe("native phone login", () => {
  const send = vi.fn();
  const phone = "13800001234";
  beforeEach(() => {
    vi.stubGlobal("fetch", send);
    send.mockReset();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses the same contact for send and verification", async () => {
    send.mockResolvedValueOnce(Response.json({ message: "sent" }));
    await api.sendCode({ phone });
    expect(JSON.parse(send.mock.calls[0]![1].body)).toEqual({ phone });
    send.mockResolvedValueOnce(Response.json({
      token: "test-token", user: { id: "u", masked_phone: "138****1234" },
    }));
    const login = await api.verifyCode({ phone }, "012345");
    expect(JSON.parse(send.mock.calls[1]![1].body)).toEqual({ phone, code: "012345" });
    expect(login.user.masked_phone).toBe("138****1234");
  });

  it("rejects malformed responses without logging a token", async () => {
    send.mockResolvedValueOnce(Response.json({ message: 42 }));
    await expect(api.sendCode({ phone })).rejects.toThrow();
    send.mockResolvedValueOnce(Response.json({ token: "private-token", user: null }));
    await expect(api.verifyCode({ phone }, "012345")).rejects.toThrow();
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("private-token");
  });

  it("explains the server's rate limit and signup restriction", () => {
    const limited = new ApiError("429", 429, { error: "please wait before requesting another code" });
    const denied = new ApiError("403", 403, { error: "user registration is disabled on this self-hosted instance" });
    expect(mapAuthError(limited, "fallback")).toMatch(/wait/i);
    expect(mapAuthError(denied, "fallback")).toMatch(/existing account/i);
  });
});
