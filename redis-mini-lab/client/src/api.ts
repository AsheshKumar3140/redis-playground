import type { ScenarioResponse } from "./types/trace";

export const API_BASE =
  (import.meta as any).env?.VITE_API_BASE ?? "http://localhost:3000";

async function parseJsonOrThrow(res: Response) {
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = data?.error ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export async function getCacheUsers(q?: string) {
  const url = new URL(`${API_BASE}/api/scenarios/cache-users`);
  if (q) url.searchParams.set("q", q);
  const res = await fetch(url);
  return (await parseJsonOrThrow(res)) as ScenarioResponse<{
    id: number;
    name: string;
  }[]>;
}

export async function createUser(name: string) {
  const res = await fetch(`${API_BASE}/api/scenarios/create-user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return (await parseJsonOrThrow(res)) as ScenarioResponse<{ id: number; name: string }>;
}

export async function rateLimited() {
  const res = await fetch(`${API_BASE}/api/scenarios/rate-limited`);
  // this endpoint can return 429; still parse and return trace
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return data as ScenarioResponse<unknown> & { status: number };
}

export async function publish(message: string) {
  const res = await fetch(`${API_BASE}/api/scenarios/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  return (await parseJsonOrThrow(res)) as ScenarioResponse<{ receivers: number }>;
}

export async function lastMessage() {
  const res = await fetch(`${API_BASE}/api/scenarios/last-message`);
  return (await parseJsonOrThrow(res)) as ScenarioResponse<{ value: string | null }>;
}

export async function score(userId: string, delta: number) {
  const res = await fetch(`${API_BASE}/api/scenarios/score`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, delta }),
  });
  return (await parseJsonOrThrow(res)) as ScenarioResponse<{ userId: string; newScore: number }>;
}

export async function leaderboard(topN = 5) {
  const url = new URL(`${API_BASE}/api/scenarios/leaderboard`);
  url.searchParams.set("topN", String(topN));
  const res = await fetch(url);
  return (await parseJsonOrThrow(res)) as ScenarioResponse<{
    entries: { value: string; score: number }[];
  }>;
}

export async function leaderboardDemo(userId: string, delta: number, topN = 5) {
  const res = await fetch(`${API_BASE}/api/scenarios/leaderboard-demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, delta, topN }),
  });
  return (await parseJsonOrThrow(res)) as ScenarioResponse<unknown>;
}

