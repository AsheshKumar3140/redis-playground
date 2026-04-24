export type TraceNode = "client" | "backend" | "redis" | "db" | "worker";

export type TraceStep = {
  id: string;
  from: TraceNode;
  to: TraceNode;
  action: string;
  explain: string;
  data?: Record<string, unknown>;
};

export type ScenarioResponse<T> = {
  scenarioId: string;
  result: T;
  trace: TraceStep[];
  // some scenarios may also include status when they want a non-200 response
  status?: number;
};

