import type { ScenarioResponse, TraceStep } from "./types/trace";
import * as api from "./api";

export type ScenarioId =
  | "cache-users"
  | "create-user"
  | "rate-limited"
  | "publish"
  | "last-message"
  | "leaderboard-demo";

export type ScenarioRunResult = {
  title: string;
  response: ScenarioResponse<unknown>;
};

export type ScenarioDefinition = {
  id: ScenarioId;
  title: string;
  description: string;
  run: (input: Record<string, string>) => Promise<ScenarioRunResult>;
  defaultInput?: Record<string, string>;
  fields?: { key: string; label: string; placeholder?: string }[];
};

export const scenarios: ScenarioDefinition[] = [
  {
    id: "cache-users",
    title: "Cache-aside (GET users)",
    description: "Redis GET → HIT/MISS → DB (on miss) → SET EX (cache)",
    fields: [{ key: "q", label: "Search q", placeholder: "e.g. jane (optional)" }],
    defaultInput: { q: "" },
    run: async (input) => ({
      title: "Cache-aside",
      response: await api.getCacheUsers(input.q?.trim() ? input.q.trim() : undefined),
    }),
  },
  {
    id: "create-user",
    title: "Cache update on write (POST user)",
    description: "Write data → update users:all cache if present → update matching search caches",
    fields: [{ key: "name", label: "Name", placeholder: "e.g. Aashu" }],
    defaultInput: { name: "Aashu" },
    run: async (input) => ({
      title: "Create user + cache update",
      response: await api.createUser(input.name ?? ""),
    }),
  },
  {
    id: "rate-limited",
    title: "Rate limit (INCR + EXPIRE)",
    description: "Atomic counter per IP with TTL window; blocks with 429 after limit",
    run: async () => ({
      title: "Rate limiting",
      response: await api.rateLimited(),
    }),
  },
  {
    id: "publish",
    title: "Pub/Sub publish",
    description: "PUBLISH to channel; subscriber stores last message",
    fields: [{ key: "message", label: "Message", placeholder: "e.g. hello" }],
    defaultInput: { message: "hello" },
    run: async (input) => ({
      title: "Publish event",
      response: await api.publish(input.message ?? ""),
    }),
  },
  {
    id: "last-message",
    title: "Pub/Sub state read (GET last message)",
    description: "Read the latest stored message from Redis",
    run: async () => ({
      title: "Read last message",
      response: await api.lastMessage(),
    }),
  },
  {
    id: "leaderboard-demo",
    title: "Leaderboard (Sorted Set demo)",
    description: "ZINCRBY score then ZREVRANGE top N with scores",
    fields: [
      { key: "userId", label: "User ID", placeholder: "e.g. u1" },
      { key: "delta", label: "Delta", placeholder: "e.g. 5" },
      { key: "topN", label: "Top N", placeholder: "e.g. 5" },
    ],
    defaultInput: { userId: "u1", delta: "5", topN: "5" },
    run: async (input) => ({
      title: "Leaderboard demo",
      response: await api.leaderboardDemo(
        input.userId ?? "",
        Number(input.delta ?? 0),
        Number(input.topN ?? 5),
      ),
    }),
  },
];

export function normalizeTrace(trace: TraceStep[]): TraceStep[] {
  // future-proof: ensure ids are strings and stable
  return trace.map((s, idx) => ({
    ...s,
    id: String(s.id ?? idx + 1),
  }));
}

