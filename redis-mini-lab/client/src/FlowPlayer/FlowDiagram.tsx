import type { TraceNode } from "../types/trace";
import { edges, nodePositions } from "./flowLayout";
import "./flowPlayer.css";

export type FlowDiagramProps = {
  activeNodes?: Partial<Record<TraceNode, boolean>>;
  tokenPos: { x: number; y: number };
  tokenVisible: boolean;
};

export function FlowDiagram({ activeNodes, tokenPos, tokenVisible }: FlowDiagramProps) {
  return (
    <div className="flowCanvas" role="img" aria-label="Request flow diagram">
      <svg viewBox="0 0 820 260" className="flowSvg">
        <defs>
          <marker
            id="arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" />
          </marker>
        </defs>

        {edges.map((e) => {
          const a = nodePositions[e.from];
          const b = nodePositions[e.to];
          const key = `${e.from}->${e.to}`;
          return (
            <line
              key={key}
              className="flowEdge"
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              markerEnd="url(#arrow)"
            />
          );
        })}

        {(Object.keys(nodePositions) as TraceNode[]).map((n) => {
          const p = nodePositions[n];
          const isActive = activeNodes?.[n];
          return (
            <g key={n} className={`flowNode ${isActive ? "active" : ""}`}>
              <circle cx={p.x} cy={p.y} r={28} className="flowNodeCircle" />
              <text x={p.x} y={p.y + 5} textAnchor="middle" className="flowNodeText">
                {n.toUpperCase()}
              </text>
            </g>
          );
        })}

        <g
          className={`flowToken ${tokenVisible ? "visible" : ""}`}
          style={{ transform: `translate(${tokenPos.x}px, ${tokenPos.y}px)` }}
        >
          <circle cx={0} cy={0} r={8} />
        </g>
      </svg>
    </div>
  );
}

