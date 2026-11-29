import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/summarize", { spy: true });
import { POST } from "@/app/api/summary/route";
import { summarize } from "@/lib/server/summarize";

const origin = "https://heed.example";
const note = {
  mode: "guided",
  entries: [{ kind: "verse", reference: "Ephesians 4:24", text: "Putting on the new self is something I do daily." }],
  prayer: "Private prayer",
};
const request = (urlOrigin = origin, includePrayers = false) => new Request(`${origin}/api/summary`, {
  method: "POST", headers: { origin: urlOrigin }, body: JSON.stringify({ note, translation: "KJV", includePrayers }),
});
const result = { thin: false as const, corePoint: "Put on the new self daily.", keyVerses: [], takeaways: ["Make it a habit."], application: "Practice today." };

beforeEach(() => {
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  vi.stubEnv("OPENROUTER_MODEL", "test/model");
  vi.mocked(summarize).mockResolvedValue(result);
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("summarizes an outline for a guest without including prayers by default", async () => {
  const res = await POST(request());
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ summary: { corePoint: result.corePoint } });
  const [sent, translation] = vi.mocked(summarize).mock.calls[0];
  expect(sent.entries).toEqual(note.entries);
  expect(sent).not.toHaveProperty("prayer");
  expect(translation).toBe("KJV");
  expect((await POST(request(origin, true))).status).toBe(200);
  expect(vi.mocked(summarize).mock.calls[1][0].prayer).toBe(note.prayer);
});

it("rejects browser cross-origin requests without spending provider credits", async () => {
  expect((await POST(request("https://other.example"))).status).toBe(403);
  expect(summarize).not.toHaveBeenCalled();
});

it("accepts the public host when Next reports its internal URL", async () => {
  const proxied = new Request("http://localhost:3000/api/summary", {
    method: "POST",
    headers: { origin, host: "heed.example", "x-forwarded-proto": "https", "sec-fetch-site": "same-origin" },
    body: JSON.stringify({ note, translation: "KJV" }),
  });
  expect((await POST(proxied)).status).toBe(200);
});

it("recovers after a burst without imposing a weekly allowance", async () => {
  let release!: (value: typeof result) => void;
  vi.mocked(summarize).mockImplementation(() => new Promise((resolve) => { release = resolve; }));
  // One stalled invocation per request, to fill this instance's three slots.
  const unblock: (typeof release)[] = [];
  const requests = [];
  for (let i = 0; i < 3; i++) {
    requests.push(POST(request()));
    await vi.waitFor(() => expect(summarize).toHaveBeenCalledTimes(i + 1));
    unblock.push(release);
  }
  expect((await POST(request())).status).toBe(429);
  for (const unblockOne of unblock) unblockOne(result);
  await Promise.all(requests);
  vi.mocked(summarize).mockResolvedValue(result);
  expect((await POST(request())).status).toBe(200);
});
