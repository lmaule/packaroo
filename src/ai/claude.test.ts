import { vi } from "vitest";
import { askClaude, ClaudeError, testKey } from "./claude";
import { looksLikeKey, maskKey } from "./keystore";

const ok = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("askClaude", () => {
  it("sends the key and version headers and joins text blocks", async () => {
    const f = ok({ content: [{ type: "text", text: "Hel" }, { type: "tool_use" }, { type: "text", text: "lo" }] });
    const out = await askClaude({ apiKey: "k", messages: [{ role: "user", content: "hi" }], fetchImpl: f });
    expect(out).toBe("Hello");
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("k");
    expect((init.headers as Record<string, string>)["anthropic-version"]).toBe("2023-06-01");
  });

  it("explains a rejected key without leaking the response", async () => {
    await expect(testKey("bad", ok({ error: { message: "secret detail" } }, 401))).rejects.toThrow(/rejected this key/);
  });

  it("reports rate limits and server trouble", async () => {
    await expect(testKey("k", ok({}, 429))).rejects.toThrow(/rate limiting/);
    await expect(testKey("k", ok({}, 529))).rejects.toThrow(/busy/);
  });

  it("reports being offline", async () => {
    const f = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    await expect(testKey("k", f as unknown as typeof fetch)).rejects.toBeInstanceOf(ClaudeError);
  });

  it("rejects an empty answer", async () => {
    await expect(testKey("k", ok({ content: [] }))).rejects.toThrow(/empty/);
  });
});

describe("key helpers", () => {
  it("masks all but the last four characters", () => {
    expect(maskKey("sk-ant-api03-abcdefghijklmnop1234")).toBe("sk-ant-…1234");
  });
  it("recognises a plausible key", () => {
    expect(looksLikeKey(" sk-ant-api03-abcdefghijklmnopqrstuv ")).toBe(true);
    expect(looksLikeKey("hello")).toBe(false);
  });
});
