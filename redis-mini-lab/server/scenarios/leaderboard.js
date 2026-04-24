import { createTrace } from "../trace.js";

export const LEADERBOARD_KEY = "leaderboard:global";

/**
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 * @param {string} args.userId
 * @param {number} args.delta
 */
export async function runScoreScenario({ redis, userId, delta }) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain:
      "Client submits a score update. Leaderboards are a classic Redis use-case using Sorted Sets.",
    data: { endpoint: "/api/scenarios/score", body: { userId, delta } },
  });

  push({
    from: "backend",
    to: "redis",
    action: "ZINCRBY",
    explain:
      "Backend updates the sorted set score atomically. Redis keeps members ordered by score automatically.",
    data: { key: LEADERBOARD_KEY, member: userId, delta },
  });

  const newScore = await redis.zIncrBy(LEADERBOARD_KEY, delta, userId);

  push({
    from: "redis",
    to: "backend",
    action: "ZINCRBY_RESULT",
    explain: "Redis returns the member's new score.",
    data: { key: LEADERBOARD_KEY, member: userId, newScore },
  });

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Backend returns the new score.",
    data: { userId, newScore },
  });

  return { scenarioId: "score", result: { userId, newScore }, trace };
}

/**
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 * @param {number} args.topN
 */
export async function runLeaderboardScenario({ redis, topN }) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain: "Client asks for the top players in the leaderboard.",
    data: { endpoint: "/api/scenarios/leaderboard", topN },
  });

  push({
    from: "backend",
    to: "redis",
    action: "ZREVRANGE_WITHSCORES",
    explain:
      "Backend queries Redis for the highest scores. This is fast because Redis stores the data already ordered.",
    data: { key: LEADERBOARD_KEY, topN },
  });

  const entries = await redis.zRangeWithScores(LEADERBOARD_KEY, 0, topN - 1, {
    REV: true,
  });

  push({
    from: "redis",
    to: "backend",
    action: "ZREVRANGE_RESULT",
    explain: "Redis returns the ordered leaderboard entries.",
    data: { entriesCount: entries.length },
  });

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Backend returns the leaderboard to the client.",
  });

  return { scenarioId: "leaderboard", result: { entries }, trace };
}

/**
 * One endpoint that demonstrates both updating score and reading the leaderboard.
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 * @param {string} args.userId
 * @param {number} args.delta
 * @param {number} args.topN
 */
export async function runLeaderboardDemoScenario({ redis, userId, delta, topN }) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain:
      "Client updates a user's score and then asks for the top leaderboard. This demonstrates Redis Sorted Sets end-to-end.",
    data: { endpoint: "/api/scenarios/leaderboard-demo", body: { userId, delta, topN } },
  });

  push({
    from: "backend",
    to: "redis",
    action: "ZINCRBY",
    explain: "Backend increments the user's score in the sorted set.",
    data: { key: LEADERBOARD_KEY, member: userId, delta },
  });
  const newScore = await redis.zIncrBy(LEADERBOARD_KEY, delta, userId);

  push({
    from: "redis",
    to: "backend",
    action: "ZINCRBY_RESULT",
    explain: "Redis returns the new score.",
    data: { member: userId, newScore },
  });

  push({
    from: "backend",
    to: "redis",
    action: "ZREVRANGE_WITHSCORES",
    explain: "Backend reads the top leaderboard entries (highest score first).",
    data: { key: LEADERBOARD_KEY, topN },
  });

  const entries = await redis.zRangeWithScores(LEADERBOARD_KEY, 0, topN - 1, {
    REV: true,
  });

  push({
    from: "redis",
    to: "backend",
    action: "ZREVRANGE_RESULT",
    explain: "Redis returns the ordered leaderboard.",
    data: { entriesCount: entries.length },
  });

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Backend returns the new score and the leaderboard.",
  });

  return {
    scenarioId: "leaderboard-demo",
    result: { userId, newScore, entries },
    trace,
  };
}

