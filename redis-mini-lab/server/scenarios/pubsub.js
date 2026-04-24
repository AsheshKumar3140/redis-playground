import { createTrace } from "../trace.js";

export const PUBSUB_CHANNEL = "demo:events";
export const LAST_MESSAGE_KEY = "pubsub:lastMessage";

/**
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 * @param {string} args.message
 */
export async function runPublishScenario({ redis, message }) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain:
      "Client asks the backend to publish a real-time event. Pub/Sub is used for broadcasting messages to subscribers.",
    data: { endpoint: "/api/scenarios/publish", body: { message } },
  });

  push({
    from: "backend",
    to: "redis",
    action: "PUB_PUBLISH",
    explain:
      "Backend publishes the message to a Redis Pub/Sub channel. Redis will fan it out to all subscribers.",
    data: { channel: PUBSUB_CHANNEL, message },
  });

  const receivers = await redis.publish(PUBSUB_CHANNEL, message);

  push({
    from: "redis",
    to: "backend",
    action: "PUB_PUBLISHED",
    explain:
      "Redis accepted the publish. The return value is the number of subscribers that received it (best-effort).",
    data: { channel: PUBSUB_CHANNEL, receivers },
  });

  // For the animation we also show the idea of a worker receiving it and writing state.
  push({
    from: "redis",
    to: "worker",
    action: "PUB_FANOUT",
    explain:
      "Subscribers (like a worker or websocket server) receive the message. We'll store the latest message in Redis so the UI can fetch it.",
    data: { channel: PUBSUB_CHANNEL },
  });

  push({
    from: "worker",
    to: "redis",
    action: "STATE_SET",
    explain:
      "A subscriber updates shared state (`lastMessage`). This is not automatic—it's subscriber code deciding what to do with the event.",
    data: { key: LAST_MESSAGE_KEY },
  });

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Backend responds that the message was published.",
    data: { receivers },
  });

  return { scenarioId: "publish", result: { receivers }, trace };
}

/**
 * @param {Object} args
 * @param {import("redis").RedisClientType} args.redis
 */
export async function runLastMessageScenario({ redis }) {
  const { trace, push } = createTrace();

  push({
    from: "client",
    to: "backend",
    action: "HTTP_REQUEST",
    explain: "Client asks for the latest published message (stored as shared state).",
    data: { endpoint: "/api/scenarios/last-message" },
  });

  push({
    from: "backend",
    to: "redis",
    action: "GET",
    explain: "Backend reads the latest message from Redis.",
    data: { key: LAST_MESSAGE_KEY },
  });

  const value = await redis.get(LAST_MESSAGE_KEY);

  push({
    from: "redis",
    to: "backend",
    action: "GET_RESULT",
    explain: "Redis returns the stored value (or null if none).",
    data: { key: LAST_MESSAGE_KEY, hasValue: Boolean(value) },
  });

  push({
    from: "backend",
    to: "client",
    action: "HTTP_RESPONSE",
    explain: "Backend returns the latest message to the client.",
    data: { value },
  });

  return { scenarioId: "last-message", result: { value }, trace };
}

