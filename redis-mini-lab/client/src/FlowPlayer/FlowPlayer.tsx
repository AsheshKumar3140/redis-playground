import { useEffect, useMemo, useRef, useState } from "react";
import type { TraceNode, TraceStep } from "../types/trace";
import { FlowDiagram } from "./FlowDiagram";
import { nodePositions } from "./flowLayout";
import { StepModal } from "./StepModal";
import "./flowPlayer.css";

type Phase = "idle" | "animating" | "paused" | "done";

export function FlowPlayer({
  title,
  trace,
}: {
  title: string;
  trace: TraceStep[];
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [idx, setIdx] = useState(0);
  const [tokenPos, setTokenPos] = useState(() => nodePositions.client);
  const [tokenVisible, setTokenVisible] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const timerRef = useRef<number | null>(null);

  const step = trace[idx];

  const activeNodes = useMemo(() => {
    if (!step) return {};
    return { [step.from]: true, [step.to]: true } as Partial<Record<TraceNode, boolean>>;
  }, [step]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function reset() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    setPhase("idle");
    setIdx(0);
    setModalOpen(false);
    setAutoRun(false);
    setTokenVisible(false);
    setTokenPos(nodePositions.client);
  }

  function runNext() {
    if (!step) return;
    setModalOpen(false);
    setPhase("animating");
    setTokenVisible(true);

    const from = nodePositions[step.from];
    const to = nodePositions[step.to];

    // jump token to start
    setTokenPos(from);

    // then animate to end on next tick
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setTokenPos(to));
    });

    const durationMs = 650;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setPhase(idx === trace.length - 1 ? "done" : "paused");
      setModalOpen(true);
    }, durationMs);
  }

  function continueFromModal() {
    setModalOpen(false);
    if (idx >= trace.length - 1) {
      setPhase("done");
      setAutoRun(false);
      return;
    }
    setIdx((v) => v + 1);
  }

  useEffect(() => {
    if (!trace.length) {
      reset();
      return;
    }
    // when idx changes, animate the step automatically in autoRun mode
    if (autoRun) runNext();
    else if (phase === "idle") setPhase("paused");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, trace.length]);

  // when modal opens during auto-run, auto-continue after a short pause
  useEffect(() => {
    if (!autoRun) return;
    if (!modalOpen) return;
    const t = window.setTimeout(() => {
      continueFromModal();
    }, 900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, autoRun]);

  const canNext = trace.length > 0 && phase !== "animating";
  const atEnd = idx >= trace.length - 1;

  return (
    <div className="flowPlayer">
      <div className="flowHeader">
        <div>
          <div className="flowTitle">{title}</div>
          <div className="flowSubtitle">
            {trace.length ? `Step ${idx + 1} of ${trace.length}` : "Run a scenario to see the trace"}
          </div>
        </div>
        <div className="flowControls">
          <button className="btn subtle" type="button" onClick={reset}>
            Reset
          </button>
          <button
            className="btn subtle"
            type="button"
            onClick={() => {
              if (!trace.length) return;
              setAutoRun((v) => !v);
              if (!autoRun) {
                // start auto-run immediately
                if (phase === "idle") setPhase("paused");
                runNext();
              }
            }}
            disabled={!trace.length}
          >
            {autoRun ? "Stop" : "Run full"}
          </button>
          <button
            className="btn primary"
            type="button"
            onClick={() => {
              if (!trace.length) return;
              if (phase === "idle") setPhase("paused");
              runNext();
            }}
            disabled={!canNext}
          >
            Next step
          </button>
        </div>
      </div>

      <FlowDiagram
        activeNodes={activeNodes}
        tokenPos={tokenPos}
        tokenVisible={tokenVisible}
      />

      {step && modalOpen && (
        <StepModal
          step={step}
          onClose={() => {
            setModalOpen(false);
            setAutoRun(false);
          }}
          onContinue={() => {
            if (autoRun) return; // auto-run uses the effect to continue
            continueFromModal();
          }}
        />
      )}

      {trace.length > 0 && phase === "done" && (
        <div className="flowDone">
          Done. {atEnd ? "This is the end of the trace." : ""}
        </div>
      )}
    </div>
  );
}

