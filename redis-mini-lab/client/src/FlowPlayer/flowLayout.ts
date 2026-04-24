import type { TraceNode } from "../types/trace";

export type Point = { x: number; y: number };

export const nodePositions: Record<TraceNode, Point> = {
  client: { x: 80, y: 120 },
  backend: { x: 300, y: 120 },
  redis: { x: 520, y: 80 },
  db: { x: 520, y: 180 },
  worker: { x: 740, y: 120 },
};

export const edges: Array<{ from: TraceNode; to: TraceNode }> = [
  { from: "client", to: "backend" },
  { from: "backend", to: "client" },

  { from: "backend", to: "redis" },
  { from: "redis", to: "backend" },

  { from: "backend", to: "db" },
  { from: "db", to: "backend" },

  { from: "redis", to: "worker" },
  { from: "worker", to: "redis" },
];

