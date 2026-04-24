import express from "express";
import { createClient } from "redis";
import cors from "cors";

import { runCacheUsersScenario } from "./scenarios/cacheUsers.js";
import { runCreateUserScenario } from "./scenarios/createUser.js";
import { runRateLimitScenario } from "./scenarios/rateLimited.js";
import {
  LAST_MESSAGE_KEY,
  PUBSUB_CHANNEL,
  runLastMessageScenario,
  runPublishScenario,
} from "./scenarios/pubsub.js";
import {
  runLeaderboardDemoScenario,
  runLeaderboardScenario,
  runScoreScenario,
} from "./scenarios/leaderboard.js";

const app = express();
app.use(cors());
app.use(express.json());

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let USERS_DB = [
    { id: 1, name: "John Doe" },
    { id: 2, name: "Jane Doe" },
    { id: 3, name: "John Smith" },
    { id: 4, name: "Jane Smith" },
];

async function fetchUsersFakeFromDB() {
    await sleep(2000);
    return USERS_DB;
}

let total = 0, hits = 0, misses = 0;

const redis = createClient({ url: "redis://localhost:6379" });
redis.on("error", (err) => {
    console.error("Redis error:", err?.message ?? err);
});
await redis.connect();

// A dedicated Pub/Sub subscriber client (pub/sub blocks normal commands on a connection)
const sub = redis.duplicate();
sub.on("error", (err) => console.error("Redis subscriber error:", err?.message ?? err));
await sub.connect();
await sub.subscribe(PUBSUB_CHANNEL, async (message) => {
  // Store last message as shared state for the UI to fetch.
  await redis.set(LAST_MESSAGE_KEY, message);
});


async function rateLimit(request, response, next) {
    const ip = request.ip;
    const key = `rate-limit:${ip}`;
    const maxRequests = 5;
    const expireSeconds = 10;

    const count = await redis.incr(key);
    if (count === 1) {
        await redis.expire(key, expireSeconds);
    }
    if (count > maxRequests) {
        return response.status(429).json({
            error: "Too many requests",
            retryAfter: expireSeconds,
        });
    }
    next();

}
const ttlSeconds = 100;
app.get("/users", rateLimit, async (req, res) => {

    const qRaw = req.query.q ?? "";
    const q = String(qRaw).trim().toLowerCase();


    total++;
    const start = Date.now();
    const cacheKey = q ? `users:search:${q}` : "users:all";
    

    const cachedData = await redis.get(cacheKey);
    if (cachedData) {
        hits++;
        return res.json({
            source: "redis_cache",
            took: Date.now() - start,
            users: JSON.parse(cachedData),
            ttlSeconds,
        });
    }

    let users = await fetchUsersFakeFromDB();
    users = q ? users.filter(user => user.name.toLowerCase().includes(q)) : users;
    await redis.set(cacheKey, JSON.stringify(users), { EX: ttlSeconds });
    misses++;
    return res.json({
        source: "database",
        took: Date.now() - start,
        users,
        ttlSeconds,
    });
});

app.post("/users", async (req, res) => {
    const  nameRaw  = req.body?.name;
    const name = String(nameRaw ?? "").trim();

    if (!name) {
        return res.status(400).json({ error: "name is required" });
    }

    const maxID = USERS_DB.reduce((max, user) => {
        return Math.max(max, user.id);
    }, 0);
    const newUser = { id: maxID + 1, name };
    USERS_DB = [...USERS_DB, newUser];

    // await redis.del("users:all");

    const allKey = "users:all";
    const cacheAll = await redis.get(allKey);
    if(cacheAll){
        const users = JSON.parse(cacheAll);
        users.push(newUser);
        await redis.set(allKey, JSON.stringify(users), { EX: ttlSeconds });
    }else{
        await redis.set(allKey, JSON.stringify([newUser]), { EX: ttlSeconds });
    }

    const keys = await redis.keys("users:search:*");
    if(keys.length){await redis.del(keys);}

    

    return res.status(201).json(newUser);
});


app.get("/stats", (req, res) => {
    return res.json({
        total,
        hits,
        misses,
        hitRate: hits / total,
        missRate: misses / total,
        hitRatePercentage: ((hits / total) * 100).toFixed(2) + "%",
        missRatePercentage: ((misses / total) * 100).toFixed(2) + "%",
    });
});

// --------------------------
// Scenario endpoints (trace)
// --------------------------

app.get("/api/scenarios/cache-users", async (req, res) => {
  const qRaw = req.query.q ?? "";
  const q = String(qRaw).trim().toLowerCase();
  const ttlSecondsScenario = 15;

  const payload = await runCacheUsersScenario({
    redis,
    q,
    ttlSeconds: ttlSecondsScenario,
    usersDb: USERS_DB,
  });

  return res.json(payload);
});

app.post("/api/scenarios/create-user", async (req, res) => {
  const nameRaw = req.body?.name;
  const name = String(nameRaw ?? "").trim();
  if (!name) return res.status(400).json({ error: "name is required" });

  const ttlSecondsScenario = 15;
  const payload = await runCreateUserScenario({
    redis,
    name,
    ttlSeconds: ttlSecondsScenario,
    usersDb: USERS_DB,
    setUsersDb: (next) => {
      USERS_DB = next;
    },
  });

  return res.status(201).json(payload);
});

app.get("/api/scenarios/rate-limited", async (req, res) => {
  const ip = req.ip ?? "unknown";
  const limit = 5;
  const windowSeconds = 10;

  const payload = await runRateLimitScenario({
    redis,
    ip,
    limit,
    windowSeconds,
  });

  return res.status(payload.status).json(payload);
});

app.post("/api/scenarios/publish", async (req, res) => {
  const messageRaw = req.body?.message;
  const message = String(messageRaw ?? "").trim();
  if (!message) return res.status(400).json({ error: "message is required" });

  const payload = await runPublishScenario({ redis, message });
  return res.status(201).json(payload);
});

app.get("/api/scenarios/last-message", async (req, res) => {
  const payload = await runLastMessageScenario({ redis });
  return res.json(payload);
});

app.post("/api/scenarios/score", async (req, res) => {
  const userIdRaw = req.body?.userId;
  const userId = String(userIdRaw ?? "").trim();
  const deltaRaw = req.body?.delta;
  const delta = Number(deltaRaw);

  if (!userId) return res.status(400).json({ error: "userId is required" });
  if (!Number.isFinite(delta)) return res.status(400).json({ error: "delta must be a number" });

  const payload = await runScoreScenario({ redis, userId, delta });
  return res.status(201).json(payload);
});

app.get("/api/scenarios/leaderboard", async (req, res) => {
  const topNRaw = req.query.topN ?? "5";
  const topN = Math.max(1, Math.min(50, Number(topNRaw) || 5));

  const payload = await runLeaderboardScenario({ redis, topN });
  return res.json(payload);
});

app.post("/api/scenarios/leaderboard-demo", async (req, res) => {
  const userIdRaw = req.body?.userId;
  const userId = String(userIdRaw ?? "").trim();
  const deltaRaw = req.body?.delta;
  const delta = Number(deltaRaw);
  const topNRaw = req.body?.topN ?? 5;
  const topN = Math.max(1, Math.min(50, Number(topNRaw) || 5));

  if (!userId) return res.status(400).json({ error: "userId is required" });
  if (!Number.isFinite(delta)) return res.status(400).json({ error: "delta must be a number" });

  const payload = await runLeaderboardDemoScenario({ redis, userId, delta, topN });
  return res.status(201).json(payload);
});

app.listen(3000, () => {
  console.log("API running on http://localhost:3000");
});