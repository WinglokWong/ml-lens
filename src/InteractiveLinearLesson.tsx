import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

type LessonPoint = { x: number; y: number };
type Mode = "focus" | "data" | "line" | "prediction" | "residual";

const initialPoints: LessonPoint[] = [
  { x: 1, y: 8.2 },
  { x: 2, y: 7.8 },
  { x: 3, y: 6.8 },
  { x: 4, y: 6.1 },
  { x: 5, y: 6.2 },
  { x: 6, y: 4.4 },
  { x: 7, y: 5.6 },
  { x: 8, y: 3.3 },
  { x: 9, y: 4.1 },
  { x: 10, y: 3.8 },
];

export function fitInteractiveLine(points: LessonPoint[]) {
  const meanX = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  const numerator = points.reduce((sum, p) => sum + (p.x - meanX) * (p.y - meanY), 0);
  const denominator = points.reduce((sum, p) => sum + (p.x - meanX) ** 2, 0);
  const slope = denominator ? numerator / denominator : 0;
  const intercept = meanY - slope * meanX;
  const predictions = points.map((p) => slope * p.x + intercept);
  const residuals = points.map((p, index) => p.y - predictions[index]);
  const residualSum = residuals.reduce((sum, value) => sum + value ** 2, 0);
  const totalSum = points.reduce((sum, p) => sum + (p.y - meanY) ** 2, 0);
  return { slope, intercept, predictions, residuals, r2: totalSum ? 1 - residualSum / totalSum : 1, mse: residualSum / points.length };
}

const modes: { key: Mode; label: string; hint: string }[] = [
  { key: "focus", label: "聚焦", hint: "拖动任意蓝点，观察一个样本如何牵动整条拟合线。" },
  { key: "data", label: "数据", hint: "这里只有观测数据；每个点代表一对输入 x 与真实值 y。" },
  { key: "line", label: "拟合线", hint: "橙色直线是使全部残差平方和最小的最小二乘解。" },
  { key: "prediction", label: "预测值", hint: "绿色点是模型在每个 x 上给出的预测值 ŷ。" },
  { key: "residual", label: "残差", hint: "竖线连接真实值与预测值，长度就是残差 |y−ŷ|。" },
];

export function InteractiveLinearLesson() {
  const [points, setPoints] = useState(initialPoints),
    [mode, setMode] = useState<Mode>("residual"),
    [dragging, setDragging] = useState<number>(),
    [selected, setSelected] = useState(0),
    [undo, setUndo] = useState<LessonPoint[][]>([]),
    [copied, setCopied] = useState(false);
  const svg = useRef<SVGSVGElement>(null),
    model = useMemo(() => fitInteractiveLine(points), [points]);
  const width = 620,
    height = 330,
    left = 48,
    right = 22,
    top = 34,
    bottom = 38,
    minY = 0,
    maxY = 10;
  const sx = (x: number) => left + ((x - 1) / 9) * (width - left - right),
    sy = (y: number) => top + ((maxY - y) / (maxY - minY)) * (height - top - bottom);
  const currentMode = modes.find((item) => item.key === mode)!;
  const showLine = mode !== "data",
    showPredictions = mode === "prediction" || mode === "residual" || mode === "focus",
    showResiduals = mode === "residual" || mode === "focus";

  function beginDrag(index: number, event: PointerEvent<SVGCircleElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setUndo((items) => [...items.slice(-19), points.map((p) => ({ ...p }))]);
    setDragging(index);
    setSelected(index);
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (dragging === undefined || !svg.current) return;
    const rect = svg.current.getBoundingClientRect(),
      visualY = ((event.clientY - rect.top) / rect.height) * height;
    const value = Math.max(minY, Math.min(maxY, maxY - ((visualY - top) / (height - top - bottom)) * (maxY - minY)));
    setPoints((items) => items.map((point, index) => (index === dragging ? { ...point, y: Number(value.toFixed(2)) } : point)));
  }
  function keyboardMove(index: number, event: KeyboardEvent<SVGCircleElement>) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    setUndo((items) => [...items.slice(-19), points.map((p) => ({ ...p }))]);
    setSelected(index);
    const delta = event.key === "ArrowUp" ? 0.2 : -0.2;
    setPoints((items) => items.map((point, i) => (i === index ? { ...point, y: Math.max(0, Math.min(10, Number((point.y + delta).toFixed(2)))) } : point)));
  }
  function generate() {
    setUndo((items) => [...items.slice(-19), points.map((p) => ({ ...p }))]);
    const baseSlope = -0.35 - Math.random() * 0.45,
      baseIntercept = 8 + Math.random() * 1.5;
    setPoints(Array.from({ length: 10 }, (_, index) => ({ x: index + 1, y: Math.max(0.4, Math.min(9.6, baseIntercept + baseSlope * (index + 1) + (Math.random() - 0.5) * 2.4)) })));
  }
  async function copyResult() {
    const sign = model.slope >= 0 ? "+" : "−";
    await navigator.clipboard.writeText(
      `线性回归：ŷ = ${model.intercept.toFixed(3)} ${sign} ${Math.abs(model.slope).toFixed(3)}x，R² = ${model.r2.toFixed(3)}，MSE = ${model.mse.toFixed(3)}`,
    );
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }
  const sign = model.slope >= 0 ? "+" : "−",
    selectedResidual = model.residuals[selected];

  return (
    <section className="interactive-lesson">
      <div className="section-head">
        <div>
          <small>INTERACTIVE CORE LESSON</small>
          <h2>拖动一个点，重新认识最小二乘</h2>
        </div>
        <span>所有结果都在浏览器中实时重算</span>
      </div>
      <div className="lesson-console">
        <div className="lesson-theory">
          <div className="lesson-tools">
            <button
              disabled={!undo.length}
              onClick={() => {
                const previous = undo.at(-1);
                if (previous) {
                  setPoints(previous);
                  setUndo((items) => items.slice(0, -1));
                }
              }}
              aria-label="撤销"
            >
              ↶
            </button>
            <button onClick={copyResult} aria-label="复制计算结果">
              {copied ? "✓" : "▣"}
            </button>
          </div>
          <div className="lesson-formula">
            <span>ŷ = b₀ + b₁x</span>
            <strong>
              ŷ = {model.intercept.toFixed(2)} {sign} {Math.abs(model.slope).toFixed(2)}x
            </strong>
            <p>
              R² = {model.r2.toFixed(3)} · MSE = {model.mse.toFixed(3)}
            </p>
            <small>b₀ 是截距 · b₁ 是斜率 · 最小二乘让残差平方和最小</small>
          </div>
          <div className="mode-tabs" role="tablist">
            {modes.map((item) => (
              <button role="tab" aria-selected={mode === item.key} className={mode === item.key ? "active" : ""} key={item.key} onClick={() => setMode(item.key)}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="mode-explain">
            <b>{currentMode.hint}</b>
            {(mode === "focus" || mode === "residual") && (
              <p>
                当前点：x={points[selected].x.toFixed(1)}，y={points[selected].y.toFixed(2)}，ŷ={model.predictions[selected].toFixed(2)}，残差={selectedResidual.toFixed(2)}
              </p>
            )}
          </div>
          <button className="new-data" onClick={generate}>
            生成新数据集
          </button>
        </div>
        <div className="lesson-plot">
          <p>{currentMode.hint}</p>
          <svg
            ref={svg}
            viewBox={`0 0 ${width} ${height}`}
            onPointerMove={move}
            onPointerUp={() => setDragging(undefined)}
            onPointerCancel={() => setDragging(undefined)}
            aria-label="可拖拽线性回归图表"
          >
            {[0, 2, 4, 6, 8, 10].map((tick) => (
              <g key={`y-${tick}`}>
                <line x1={left} x2={width - right} y1={sy(tick)} y2={sy(tick)} />
                <text x={left - 10} y={sy(tick) + 4} textAnchor="end">
                  {tick}
                </text>
              </g>
            ))}
            {[1, 2, 4, 6, 8, 10].map((tick) => (
              <g key={`x-${tick}`}>
                <line x1={sx(tick)} x2={sx(tick)} y1={top} y2={height - bottom} />
                <text x={sx(tick)} y={height - bottom + 20} textAnchor="middle">
                  {tick}
                </text>
              </g>
            ))}
            {showLine && <line className="fit-line" x1={sx(1)} y1={sy(model.intercept + model.slope)} x2={sx(10)} y2={sy(model.intercept + model.slope * 10)} />}
            {showResiduals &&
              points.map((point, index) => (
                <line
                  key={`r-${point.x}`}
                  className={index === selected ? "residual selected" : "residual"}
                  x1={sx(point.x)}
                  x2={sx(point.x)}
                  y1={sy(point.y)}
                  y2={sy(model.predictions[index])}
                />
              ))}
            {showPredictions &&
              points.map((point, index) => <circle key={`p-${point.x}`} className="prediction-point" cx={sx(point.x)} cy={sy(model.predictions[index])} r={4.5} />)}
            {points.map((point, index) => (
              <circle
                key={point.x}
                className={index === selected ? "data-point selected" : "data-point"}
                cx={sx(point.x)}
                cy={sy(point.y)}
                r={index === selected ? 8 : 6}
                tabIndex={0}
                role="slider"
                aria-label={`数据点 ${index + 1}，x ${point.x}，y ${point.y.toFixed(2)}`}
                aria-valuemin={0}
                aria-valuemax={10}
                aria-valuenow={point.y}
                onPointerDown={(event) => beginDrag(index, event)}
                onKeyDown={(event) => keyboardMove(index, event)}
                onFocus={() => setSelected(index)}
              />
            ))}
          </svg>
          <div className="plot-legend">
            <span>
              <i className="blue" />
              真实值 y
            </span>
            {showPredictions && (
              <span>
                <i className="green" />
                预测值 ŷ
              </span>
            )}
            {showResiduals && (
              <span>
                <i className="orange" />
                残差
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
