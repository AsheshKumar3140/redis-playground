import type { TraceStep } from "../types/trace";
import "./flowPlayer.css";

export function StepModal({
  step,
  onContinue,
  onClose,
}: {
  step: TraceStep;
  onContinue: () => void;
  onClose: () => void;
}) {
  return (
    <div className="modalBackdrop" role="dialog" aria-modal="true">
      <div className="modalCard">
        <div className="modalHeader">
          <div className="modalKicker">Step {step.id}</div>
          <div className="modalTitle">{step.action}</div>
        </div>

        <div className="modalBody">
          <p className="modalExplain">{step.explain}</p>

          <div className="modalMeta">
            <div className="chip">
              <span className="chipLabel">from</span> {step.from}
            </div>
            <div className="chip">
              <span className="chipLabel">to</span> {step.to}
            </div>
          </div>

          {step.data && (
            <pre className="modalData">{JSON.stringify(step.data, null, 2)}</pre>
          )}
        </div>

        <div className="modalFooter">
          <button className="btn subtle" onClick={onClose} type="button">
            Close
          </button>
          <button className="btn primary" onClick={onContinue} type="button">
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}

