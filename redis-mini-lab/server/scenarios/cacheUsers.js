import { createTrace } from "../trace.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 * @param {string} args.q
 * @param {number} args.ttlSeconds
 * @param {{id:number,name:string}[]} args.usersDb
 */
export async function runCacheUsersScenario({ redis, q, ttlSeconds, usersDb }) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain:
      "The browser calls the backend API. The backend decides whether it can serve from cache (Redis) or must fetch from the database.",
    data: { endpoint: "/api/scenarios/cache-users", q: q || null },
  });

  const cacheKey = q ? `users:search:${q}` : "users:all";

  push({
    from: "backend",
    to: "redis",
    action: "CACHE_GET",
    explain:
      "Cache-aside pattern: backend checks Redis first. If the key exists and is not expired, we can return instantly.",
    data: { key: cacheKey },
  });

  const cached = await redis.get(cacheKey);
  if (cached) {
    const ttl = await redis.ttl(cacheKey);
    push({
      from: "redis",
      to: "backend",
      action: "CACHE_HIT",
      explain:
        "Redis had the value (cache hit). This avoids a slow database call and makes the response much faster.",
      data: { key: cacheKey, ttlSecondsRemaining: ttl },
    });

    push({
      from: "backend",
      to: "client",
      action: "HTTP_RESPONSE",
      explain: "Backend returns the cached response to the client.",
      data: { source: "redis_cache" },
    });

    return { scenarioId: "cache-users", result: JSON.parse(cached), trace };
  }

  push({
    from: "redis",
    to: "backend",
    action: "CACHE_MISS",
    explain:
      "Redis did not have the key (miss). Now the backend must fetch/compute the fresh result from the database.",
    data: { key: cacheKey },
  });

  push({
    from: "backend",
    to: "db",
    action: "DB_QUERY",
    explain:
      "This simulates a slow database query. In real apps, DB work is often slower than Redis because it may involve disk I/O and heavier query processing.",
    data: { simulatedDelayMs: 2000 },
  });

  await sleep(2000);
  const qLower = q.trim().toLowerCase();
  const fresh = qLower
    ? usersDb.filter((u) => u.name.toLowerCase().includes(qLower))
    : usersDb;

  push({
    from: "db",
    to: "backend",
    action: "DB_RESULT",
    explain: "Database returns the fresh result to the backend.",
    data: { rows: fresh.length },
  });

  push({
    from: "backend",
    to: "redis",
    action: "CACHE_SET",
    explain:
      "Backend saves the fresh result in Redis with a TTL, so the next request can be served quickly until it expires.",
    data: { key: cacheKey, ttlSeconds },
  });

  await redis.set(cacheKey, JSON.stringify(fresh), { EX: ttlSeconds });

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Backend returns the fresh result to the client (and it is now cached).",
    data: { source: "db_then_cached" },
  });

  return { scenarioId: "cache-users", result: fresh, trace };
}

