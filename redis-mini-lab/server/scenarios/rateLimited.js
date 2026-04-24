import { createTrace } from "../trace.js";

/**
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 * @param {string} args.ip
 * @param {number} args.limit
 * @param {number} args.windowSeconds
 */
export async function runRateLimitScenario({ redis, ip, limit, windowSeconds }) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain:
      "Client calls an endpoint. Backend applies rate limiting to protect itself (and the database) from spam or abuse.",
    data: { endpoint: "/api/scenarios/rate-limited", ip, limit, windowSeconds },
  });

  const key = `rate:${ip}`;
  push({
    from: "backend",
    to: "redis",
    action: "RATE_INCR",
    explain:
      "Rate limiting uses a fast shared counter in Redis. We atomically increment a key for this IP.",
    data: { key },
  });

  const count = await redis.incr(key);
  if (count === 1) {
    push({
      from: "backend",
      to: "redis",
      action: "RATE_EXPIRE",
      explain:
        "This is the first request in the window, so we set a TTL. When it expires, the counter resets automatically.",
      data: { key, windowSeconds },
    });
    await redis.expire(key, windowSeconds);
  }

  const ttl = await redis.ttl(key);
  push({
    from: "redis",
    to: "backend",
    action: "RATE_COUNT",
    explain: "Redis returns the current request count in this window.",
    data: { key, count, ttlSecondsRemaining: ttl },
  });

  if (count > limit) {
    push({
      from: "backend",
      to: "client",
      action: "HTTP_429",
      explain:
        "Limit exceeded. Backend blocks the request and tells the client when they can retry.",
      data: { count, limit, retryAfterSeconds: ttl },
    });

    return {
      scenarioId: "rate-limited",
      result: { allowed: false, count, limit, retryAfterSeconds: ttl },
      trace,
      status: 429,
    };
  }

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Request is within the limit, so backend returns a normal success response.",
    data: { allowed: true, count, limit },
  });

  return {
    scenarioId: "rate-limited",
    result: { allowed: true, count, limit, windowSeconds },
    trace,
    status: 200,
  };
}

