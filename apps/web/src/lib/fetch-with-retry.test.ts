import { describe, expect, it, vi } from "vitest";
import { fetchWithRetry } from "./fetch-with-retry";

const ok = () => new Response("{}", { status: 200 });

describe("fetchWithRetry", () => {
  it("retries a read once when the connection fails", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("connect timeout")).mockResolvedValueOnce(ok());
    const res = await fetchWithRetry("http://x", { method: "GET" }, { fetcher, delayMs: 0 });
    expect(res.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("retries a read once on a gateway error", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("", { status: 503 })).mockResolvedValueOnce(ok());
    const res = await fetchWithRetry("http://x", { method: "GET" }, { fetcher, delayMs: 0 });
    expect(res.status).toBe(200);
  });

  it("never repeats a write", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("reset"));
    await expect(
      fetchWithRetry("http://x", { method: "POST" }, { fetcher, delayMs: 0 })
    ).rejects.toThrow("reset");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("gives up after the retry and reports the failure", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("down"));
    await expect(
      fetchWithRetry("http://x", { method: "GET" }, { fetcher, delayMs: 0 })
    ).rejects.toThrow("down");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
