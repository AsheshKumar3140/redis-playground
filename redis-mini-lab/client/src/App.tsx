import { useMemo, useState } from "react";
import { FlowPlayer } from "./FlowPlayer/FlowPlayer";
import { normalizeTrace, scenarios } from "./scenarios";
import type { TraceStep } from "./types/trace";
import "./App.css";

function App() {
  const [selectedId, setSelectedId] = useState(scenarios[0].id);
  const selected = useMemo(
    () => scenarios.find((s) => s.id === selectedId) ?? scenarios[0],
    [selectedId],
  );

  const [inputs, setInputs] = useState<Record<string, string>>(
    selected.defaultInput ?? {},
  );
  const [title, setTitle] = useState("Run a scenario");
  const [trace, setTrace] = useState<TraceStep[]>([]);
  const [resultJson, setResultJson] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // reset inputs when scenario changes
  function selectScenario(id: string) {
    const next = scenarios.find((s) => s.id === id) ?? scenarios[0];
    setSelectedId(next.id);
    setInputs(next.defaultInput ?? {});
    setError("");
  }

  async function runSelected() {
    setLoading(true);
    setError("");
    try {
      const out = await selected.run(inputs);
      setTitle(out.title);
      setTrace(normalizeTrace(out.response.trace ?? []));
      setResultJson(JSON.stringify(out.response.result, null, 2));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setTrace([]);
      setResultJson("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="appShell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandTitle">Redis Flow Animator</div>
          <div className="brandSub">
            Click a use-case. Then step through the trace.
          </div>
        </div>

        <div className="scenarioList">
          {scenarios.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`scenarioBtn ${s.id === selectedId ? "active" : ""}`}
              onClick={() => selectScenario(s.id)}
            >
              <div className="scenarioTitle">{s.title}</div>
              <div className="scenarioDesc">{s.description}</div>
            </button>
          ))}
        </div>

        <div className="panel">
          <div className="panelTitle">Inputs</div>
          {selected.fields?.length ? (
            <div className="fields">
              {selected.fields.map((f) => (
                <label key={f.key} className="field">
                  <div className="fieldLabel">{f.label}</div>
                  <input
                    className="fieldInput"
                    value={inputs[f.key] ?? ""}
                    placeholder={f.placeholder}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="mutedSmall">No inputs for this scenario.</div>
          )}

          <button className="runBtn" type="button" onClick={runSelected} disabled={loading}>
            {loading ? "Running..." : "Run scenario"}
          </button>

          {error && <div className="errorBox">{error}</div>}
        </div>

        <div className="panel">
          <div className="panelTitle">Result (from backend)</div>
          {resultJson ? <pre className="resultPre">{resultJson}</pre> : <div className="mutedSmall">Run a scenario to see the backend result.</div>}
        </div>
      </aside>

      <main className="main">
        <FlowPlayer title={title} trace={trace} />
      </main>
    </div>
  );
}

export default App;
