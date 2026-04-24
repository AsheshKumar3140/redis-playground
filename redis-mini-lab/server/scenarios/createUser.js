import { createTrace } from "../trace.js";

/**
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 * @param {string} args.name
 * @param {number} args.ttlSeconds
 * @param {{id:number,name:string}[]} args.usersDb
 * @param {(next: {id:number,name:string}[]) => void} args.setUsersDb
 */
export async function runCreateUserScenario({
  redis,
  name,
  ttlSeconds,
  usersDb,
  setUsersDb,
}) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain:
      "Client sends a create-user request. This changes data, so caches that depend on that data may become stale.",
    data: { endpoint: "/api/scenarios/create-user", body: { name } },
  });

  push({
    from: "backend",
    to: "db",
    action: "DB_WRITE",
    explain:
      "Backend writes to the database. This is the source of truth. After this, any cached user lists might be outdated.",
  });

  const maxId = usersDb.reduce((m, u) => Math.max(m, u.id), 0);
  const newUser = { id: maxId + 1, name };
  setUsersDb([...usersDb, newUser]);

  push({
    from: "db",
    to: "backend",
    action: "DB_WRITE_OK",
    explain: "Database confirms the write succeeded and returns the created user.",
    data: { created: newUser },
  });

  // Update users:all if present; otherwise do nothing (next GET will create it).
  const allKey = "users:all";
  push({
    from: "backend",
    to: "redis",
    action: "CACHE_UPDATE_ATTEMPT",
    explain:
      "Instead of deleting everything, we try to update caches. Updating `users:all` is safe because it definitely should include every user.",
    data: { key: allKey },
  });

  const cachedAll = await redis.get(allKey);
  if (cachedAll) {
    const arr = JSON.parse(cachedAll);
    if (!arr.some((u) => u.id === newUser.id)) arr.push(newUser);
    await redis.set(allKey, JSON.stringify(arr), { EX: ttlSeconds });
    push({
      from: "redis",
      to: "backend",
      action: "CACHE_UPDATED",
      explain: "The `users:all` cache existed, so we appended the new user and wrote it back.",
      data: { key: allKey, newLength: arr.length, ttlSeconds },
    });
  } else {
    push({
      from: "redis",
      to: "backend",
      action: "CACHE_NOT_PRESENT",
      explain:
        "`users:all` was not cached right now, so there's nothing to update. Next read will cache it.",
      data: { key: allKey },
    });
  }

  // Update only matching search caches that already exist.
  const newNameLower = newUser.name.toLowerCase();
  push({
    from: "backend",
    to: "redis",
    action: "SEARCH_CACHE_SCAN",
    explain:
      "Search caches are tricky. We only update search cache keys that already exist and that the new user would match.",
    data: { pattern: "users:search:*" },
  });

  const searchKeys = await redis.keys("users:search:*");
  let updatedSearchKeys = 0;

  for (const key of searchKeys) {
    const q = key.slice("users:search:".length);
    if (!q) continue;
    if (!newNameLower.includes(q)) continue;

    const cached = await redis.get(key);
    if (!cached) continue;

    const arr = JSON.parse(cached);
    if (!arr.some((u) => u.id === newUser.id)) {
      arr.push(newUser);
      await redis.set(key, JSON.stringify(arr), { EX: ttlSeconds });
      updatedSearchKeys++;
    }
  }

  push({
    from: "redis",
    to: "backend",
    action: "SEARCH_CACHE_UPDATED",
    explain:
      "We updated only the search caches where the new user's name matches that query. Other searches stay correct and unchanged.",
    data: { scannedKeys: searchKeys.length, updatedKeys: updatedSearchKeys },
  });

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Backend returns the created user to the client.",
    data: { created: newUser },
  });

  return { scenarioId: "create-user", result: newUser, trace };
}

