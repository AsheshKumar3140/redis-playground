export const TraceNodes = /** @type {const} */ ({
  client: "client",
  backend: "backend",
  redis: "redis",
  db: "db",
  worker: "worker",
});

/**
 * @typedef {"client"|"backend"|"redis"|"db"|"worker"} TraceNode
 */

/**
 * @typedef {Object} TraceStep
 * @property {string} id
 * @property {TraceNode} from
 * @property {TraceNode} to
 * @property {string} action
 * @property {string} explain
 * @property {Record<string, any>=} data
 */

export function createTrace() {
  let n = 0;
  /** @type {TraceStep[]} */
  const trace = [];

  /**
   * @param {Omit<TraceStep, "id">} s
   */
  function push(s) {
    trace.push({ id: String(++n), ...s });
  }

  return { trace, push };
}

