import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import type { Algorithm } from "./api";

type Point = { x: number; y: number; label?: 0 | 1 };
type Centroid = { x: number; y: number };

const W = 620,
  H = 330,
  L = 42,
  R = 22,
  T = 28,
  B = 38;
const sx = (x: number) => L + (x / 10) * (W - L - R);
const sy = (y: number) => T + ((10 - y) / 10) * (H - T - B);

function Frame({ eyebrow, title, status, theory, children }: { eyebrow: string; title: string; status: string; theory: ReactNode; children: ReactNode }) {
  return (
    <section className="interactive-lesson concept-lesson">
      <div className="section-head">
        <div>
          <small>{eyebrow}</small>
          <h2>{title}</h2>
        </div>
        <span>{status}</span>
      </div>
      <div className="concept-console">
        <div className="concept-theory">{theory}</div>
        <div className="concept-plot">{children}</div>
      </div>
    </section>
  );
}

const logisticData: Point[] = [
  { x: 0.8, y: 0, label: 0 },
  { x: 1.8, y: 0, label: 0 },
  { x: 2.8, y: 0, label: 0 },
  { x: 3.6, y: 1, label: 1 },
  { x: 4.1, y: 0, label: 0 },
  { x: 5, y: 0, label: 0 },
  { x: 5.7, y: 1, label: 1 },
  { x: 6.3, y: 1, label: 1 },
  { x: 7.2, y: 1, label: 1 },
  { x: 8.4, y: 1, label: 1 },
  { x: 9.2, y: 1, label: 1 },
];

export function logisticThresholdSummary(threshold: number) {
  const slope = 1.15,
    center = 5.2,
    probability = (x: number) => 1 / (1 + Math.exp(-slope * (x - center))),
    predicted = logisticData.map((point) => (probability(point.x) >= threshold ? 1 : 0)),
    correct = predicted.filter((value, index) => value === logisticData[index].label).length,
    cutoff = center + Math.log(threshold / (1 - threshold)) / slope;
  return { probability, predicted, accuracy: correct / logisticData.length, cutoff };
}

function LogisticLesson() {
  const [threshold, setThreshold] = useState(0.5),
    model = useMemo(() => logisticThresholdSummary(threshold), [threshold]),
    curve = Array.from({ length: 81 }, (_, index) => {
      const x = (index / 80) * 10;
      return `${sx(x)},${sy(model.probability(x) * 10)}`;
    }).join(" ");
  return (
    <Frame
      eyebrow="INTERACTIVE CORE LESSON · PROBABILITY"
      title="拖动阈值，观察概率怎样变成类别"
      status="概率与分类结果实时重算"
      theory={
        <>
          <div className="concept-formula">
            <span>p(y=1|x) = σ(wx+b)</span>
            <strong>决策阈值 = {threshold.toFixed(2)}</strong>
            <p>当前分界 x = {model.cutoff.toFixed(2)}</p>
          </div>
          <div className="concept-metric">
            <b>{Math.round(model.accuracy * 100)}%</b>
            <span>当前样本分类正确率</span>
          </div>
          <label className="lesson-range">
            阈值越高，模型越谨慎地预测为 1
            <input aria-label="逻辑回归决策阈值" type="range" min="0.1" max="0.9" step="0.05" value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} />
          </label>
          <div className="threshold-presets">
            {[
              [0.3, "宽松"],
              [0.5, "平衡"],
              [0.7, "谨慎"],
            ].map(([value, label]) => (
              <button key={value} className={threshold === value ? "active" : ""} onClick={() => setThreshold(Number(value))}>
                {label} {Number(value).toFixed(2)}
              </button>
            ))}
          </div>
          <p className="concept-note">曲线给出概率，不直接给出类别。水平阈值与曲线的交点才形成决策边界。</p>
        </>
      }
    >
      <p>蓝点是真实类别 0，橙点是真实类别 1；点外圈表示当前预测。</p>
      <svg viewBox={`0 0 ${W} ${H}`} aria-label="逻辑回归概率与阈值图表">
        <Grid probability />
        <line className="threshold-line" x1={L} x2={W - R} y1={sy(threshold * 10)} y2={sy(threshold * 10)} />
        <line className="boundary-line" x1={sx(model.cutoff)} x2={sx(model.cutoff)} y1={T} y2={H - B} />
        <polyline className="probability-curve" points={curve} />
        {logisticData.map((point, index) => (
          <g key={point.x}>
            <line className="probability-guide" x1={sx(point.x)} x2={sx(point.x)} y1={sy(point.y ? 9.5 : 0.5)} y2={sy(model.probability(point.x) * 10)} />
            <circle className={`class-point c${point.label} ${model.predicted[index] === point.label ? "correct" : "wrong"}`} cx={sx(point.x)} cy={sy(point.y ? 9.5 : 0.5)} r="7" />
          </g>
        ))}
      </svg>
      <div className="concept-legend">
        <span>
          <i className="blue" />
          真实类别 0
        </span>
        <span>
          <i className="orange" />
          真实类别 1
        </span>
        <span>
          <i className="red" />
          预测错误
        </span>
      </div>
    </Frame>
  );
}

const knnData: Point[] = [
  { x: 1.1, y: 2.2, label: 0 },
  { x: 2, y: 1.4, label: 0 },
  { x: 2.4, y: 3.3, label: 0 },
  { x: 3.2, y: 2.1, label: 0 },
  { x: 3.8, y: 4.1, label: 0 },
  { x: 4.6, y: 2.8, label: 0 },
  { x: 5.7, y: 6.1, label: 1 },
  { x: 6.3, y: 7.5, label: 1 },
  { x: 7.1, y: 5.5, label: 1 },
  { x: 7.7, y: 7.2, label: 1 },
  { x: 8.4, y: 6.2, label: 1 },
  { x: 8.9, y: 8.4, label: 1 },
];

export function classifyKnn(query: Point, k: number) {
  const ranked = knnData.map((point, index) => ({ ...point, index, distance: Math.hypot(point.x - query.x, point.y - query.y) })).sort((a, b) => a.distance - b.distance),
    neighbors = ranked.slice(0, k),
    classOne = neighbors.filter((point) => point.label === 1).length;
  return { neighbors, prediction: classOne > k / 2 ? 1 : 0, votes: [k - classOne, classOne] as const };
}

function KnnLesson() {
  const [query, setQuery] = useState<Point>({ x: 5.1, y: 4.7 }),
    [k, setK] = useState(5),
    [dragging, setDragging] = useState(false),
    svg = useRef<SVGSVGElement>(null),
    result = useMemo(() => classifyKnn(query, k), [query, k]);
  function move(event: PointerEvent<SVGSVGElement>, force = false) {
    if ((!dragging && !force) || !svg.current) return;
    const rect = svg.current.getBoundingClientRect(),
      x = ((event.clientX - rect.left) / rect.width) * W,
      y = ((event.clientY - rect.top) / rect.height) * H;
    setQuery({ x: Math.max(0, Math.min(10, ((x - L) / (W - L - R)) * 10)), y: Math.max(0, Math.min(10, 10 - ((y - T) / (H - T - B)) * 10)) });
  }
  function keyMove(event: KeyboardEvent<SVGCircleElement>) {
    const delta = event.shiftKey ? 0.5 : 0.2;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    setQuery((point) => ({
      x: Math.max(0, Math.min(10, point.x + (event.key === "ArrowLeft" ? -delta : event.key === "ArrowRight" ? delta : 0))),
      y: Math.max(0, Math.min(10, point.y + (event.key === "ArrowDown" ? -delta : event.key === "ArrowUp" ? delta : 0))),
    }));
  }
  const radius = result.neighbors.at(-1)?.distance ?? 0;
  return (
    <Frame
      eyebrow="INTERACTIVE CORE LESSON · NEIGHBORS"
      title="移动问号，让最近的邻居现场投票"
      status="距离与投票实时重算"
      theory={
        <>
          <div className="concept-formula">
            <span>ŷ = majority(Nₖ(x))</span>
            <strong>预测：类别 {result.prediction}</strong>
            <p>
              投票 {result.votes[0]} : {result.votes[1]}
            </p>
          </div>
          <div className="k-options" aria-label="邻居数量">
            {[1, 3, 5, 7].map((value) => (
              <button key={value} className={k === value ? "active" : ""} onClick={() => setK(value)}>
                K={value}
              </button>
            ))}
          </div>
          <p className="concept-note">拖动图中的问号。圆圈恰好包住第 K 个邻居；K 太小容易受噪声影响，太大可能抹平局部结构。</p>
        </>
      }
    >
      <p>高亮连线只连接参与本次投票的 K 个样本。</p>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        aria-label="K近邻交互图表"
        onPointerDown={(event) => {
          setDragging(true);
          move(event, true);
        }}
        onPointerMove={move}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
      >
        <Grid />
        <circle className="neighbor-radius" cx={sx(query.x)} cy={sy(query.y)} r={(radius / 10) * (W - L - R)} />
        {result.neighbors.map((point) => (
          <line key={`n-${point.index}`} className={`neighbor-line c${point.label}`} x1={sx(query.x)} y1={sy(query.y)} x2={sx(point.x)} y2={sy(point.y)} />
        ))}
        {knnData.map((point, index) => (
          <circle
            key={index}
            className={`class-point c${point.label} ${result.neighbors.some((item) => item.index === index) ? "neighbor" : ""}`}
            cx={sx(point.x)}
            cy={sy(point.y)}
            r="7"
          />
        ))}
        <circle
          className={`query-point c${result.prediction}`}
          cx={sx(query.x)}
          cy={sy(query.y)}
          r="12"
          role="slider"
          tabIndex={0}
          aria-label={`待预测点，x ${query.x.toFixed(1)}，y ${query.y.toFixed(1)}`}
          aria-valuetext={`x ${query.x.toFixed(1)}，y ${query.y.toFixed(1)}`}
          onKeyDown={keyMove}
        />
        <text className="query-mark" x={sx(query.x)} y={sy(query.y) + 4} textAnchor="middle">
          ?
        </text>
      </svg>
      <div className="concept-legend">
        <span>
          <i className="blue" />
          类别 0
        </span>
        <span>
          <i className="orange" />
          类别 1
        </span>
        <span>问号可拖动或用方向键移动</span>
      </div>
    </Frame>
  );
}

const clusterPoints: Point[] = [
  { x: 1.1, y: 7.8 },
  { x: 1.8, y: 8.7 },
  { x: 2.4, y: 7.1 },
  { x: 2.8, y: 8.1 },
  { x: 3.1, y: 6.7 },
  { x: 4.1, y: 2.1 },
  { x: 4.8, y: 3.2 },
  { x: 5.4, y: 1.8 },
  { x: 5.8, y: 3.5 },
  { x: 6.2, y: 2.4 },
  { x: 7.2, y: 6.4 },
  { x: 7.8, y: 7.3 },
  { x: 8.4, y: 5.9 },
  { x: 8.8, y: 7.8 },
  { x: 9.2, y: 6.8 },
];
const initialCentroids: Centroid[] = [
  { x: 2.8, y: 5.1 },
  { x: 5.8, y: 6.5 },
  { x: 7.2, y: 3.1 },
];

export function assignClusters(centroids: Centroid[]) {
  const assignments = clusterPoints.map((point) =>
      centroids.reduce(
        (best, center, index) =>
          Math.hypot(point.x - center.x, point.y - center.y) < best.distance ? { index, distance: Math.hypot(point.x - center.x, point.y - center.y) } : best,
        { index: 0, distance: Infinity },
      ),
    ),
    inertia = assignments.reduce((sum, item) => sum + item.distance ** 2, 0);
  return { assignments, inertia };
}

function KmeansLesson() {
  const [centroids, setCentroids] = useState(initialCentroids),
    [iteration, setIteration] = useState(0),
    [dragging, setDragging] = useState<number>(),
    svg = useRef<SVGSVGElement>(null),
    result = useMemo(() => assignClusters(centroids), [centroids]);
  function next() {
    setCentroids((current) =>
      current.map((center, index) => {
        const members = clusterPoints.filter((_, pointIndex) => assignClusters(current).assignments[pointIndex].index === index);
        return members.length
          ? { x: members.reduce((sum, point) => sum + point.x, 0) / members.length, y: members.reduce((sum, point) => sum + point.y, 0) / members.length }
          : center;
      }),
    );
    setIteration((value) => value + 1);
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (dragging === undefined || !svg.current) return;
    const rect = svg.current.getBoundingClientRect(),
      visualX = ((event.clientX - rect.left) / rect.width) * W,
      visualY = ((event.clientY - rect.top) / rect.height) * H,
      point = {
        x: Math.max(0, Math.min(10, ((visualX - L) / (W - L - R)) * 10)),
        y: Math.max(0, Math.min(10, 10 - ((visualY - T) / (H - T - B)) * 10)),
      };
    setCentroids((items) => items.map((center, index) => (index === dragging ? point : center)));
  }
  function keyMove(index: number, event: KeyboardEvent<SVGRectElement>) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    setCentroids((items) =>
      items.map((center, itemIndex) =>
        itemIndex === index
          ? {
              x: Math.max(0, Math.min(10, center.x + (event.key === "ArrowLeft" ? -0.2 : event.key === "ArrowRight" ? 0.2 : 0))),
              y: Math.max(0, Math.min(10, center.y + (event.key === "ArrowDown" ? -0.2 : event.key === "ArrowUp" ? 0.2 : 0))),
            }
          : center,
      ),
    );
  }
  return (
    <Frame
      eyebrow="INTERACTIVE CORE LESSON · CLUSTERING"
      title="执行一步，观察质心怎样追赶自己的样本"
      status="分配与均值更新真实计算"
      theory={
        <>
          <div className="concept-formula">
            <span>μₖ = mean(Cₖ)</span>
            <strong>第 {iteration} 轮</strong>
            <p>簇内平方和 = {result.inertia.toFixed(2)}</p>
          </div>
          <div className="lesson-actions">
            <button onClick={next}>执行一次“分配 → 移动”</button>
            <button
              onClick={() => {
                setCentroids(initialCentroids);
                setIteration(0);
              }}
            >
              重置质心
            </button>
          </div>
          <p className="concept-note">可先拖动菱形质心观察归属变化。点击执行后，每个点先归给最近质心，再把质心移动到所属点的平均位置。</p>
        </>
      }
    >
      <p>细线表示当前归属，菱形质心可拖动；观察簇内平方和怎样变化。</p>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        aria-label="K-Means单步迭代图表"
        onPointerMove={move}
        onPointerUp={() => setDragging(undefined)}
        onPointerCancel={() => setDragging(undefined)}
      >
        <Grid />
        {clusterPoints.map((point, index) => {
          const cluster = result.assignments[index].index;
          return (
            <g key={index}>
              <line className={`cluster-link k${cluster}`} x1={sx(point.x)} y1={sy(point.y)} x2={sx(centroids[cluster].x)} y2={sy(centroids[cluster].y)} />
              <circle className={`cluster-point k${cluster}`} cx={sx(point.x)} cy={sy(point.y)} r="6" />
            </g>
          );
        })}
        {centroids.map((center, index) => (
          <rect
            key={index}
            className={`centroid k${index}`}
            x={sx(center.x) - 8}
            y={sy(center.y) - 8}
            width="16"
            height="16"
            transform={`rotate(45 ${sx(center.x)} ${sy(center.y)})`}
            role="slider"
            tabIndex={0}
            aria-label={`质心 ${index + 1}，x ${center.x.toFixed(1)}，y ${center.y.toFixed(1)}`}
            aria-valuetext={`x ${center.x.toFixed(1)}，y ${center.y.toFixed(1)}`}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(index);
            }}
            onKeyDown={(event) => keyMove(index, event)}
          />
        ))}
      </svg>
      <div className="concept-legend">
        <span>
          <i className="blue" />簇 A
        </span>
        <span>
          <i className="green" />簇 B
        </span>
        <span>
          <i className="orange" />簇 C
        </span>
      </div>
    </Frame>
  );
}

const treeData: Point[] = [
  { x: 0.8, y: 0, label: 0 },
  { x: 1.6, y: 0, label: 0 },
  { x: 2.5, y: 0, label: 0 },
  { x: 3.3, y: 1, label: 1 },
  { x: 4.1, y: 0, label: 0 },
  { x: 4.8, y: 0, label: 0 },
  { x: 5.5, y: 1, label: 1 },
  { x: 6.1, y: 1, label: 1 },
  { x: 7, y: 1, label: 1 },
  { x: 7.8, y: 0, label: 0 },
  { x: 8.5, y: 1, label: 1 },
  { x: 9.3, y: 1, label: 1 },
];

export function treeSplitSummary(threshold: number) {
  const groups = [treeData.filter((point) => point.x < threshold), treeData.filter((point) => point.x >= threshold)];
  const majority = groups.map((group) => (group.filter((point) => point.label === 1).length > group.length / 2 ? 1 : 0)),
    gini = groups.reduce((total, group) => {
      if (!group.length) return total;
      const p = group.filter((point) => point.label === 1).length / group.length;
      return total + (group.length / treeData.length) * (1 - p ** 2 - (1 - p) ** 2);
    }, 0),
    correct = treeData.filter((point) => majority[point.x < threshold ? 0 : 1] === point.label).length;
  return { groups, majority, gini, accuracy: correct / treeData.length };
}

function DecisionTreeLesson() {
  const [threshold, setThreshold] = useState(6.5),
    summary = useMemo(() => treeSplitSummary(threshold), [threshold]);
  const best = useMemo(
    () =>
      Array.from({ length: 89 }, (_, index) => 0.6 + index * 0.1).reduce((choice, value) => (treeSplitSummary(value).gini < treeSplitSummary(choice).gini ? value : choice), 0.6),
    [],
  );
  return (
    <Frame
      eyebrow="INTERACTIVE CORE LESSON · SPLIT"
      title="拖动切分线，看一刀如何降低混杂度"
      status="Gini 与叶节点预测实时重算"
      theory={
        <>
          <div className="concept-formula">
            <span>x &lt; {threshold.toFixed(1)} ?</span>
            <strong>加权 Gini = {summary.gini.toFixed(3)}</strong>
            <p>当前正确率 = {Math.round(summary.accuracy * 100)}%</p>
          </div>
          <label className="lesson-range">
            拖动候选切分位置
            <input aria-label="决策树切分位置" type="range" min="0.6" max="9.4" step="0.1" value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} />
          </label>
          <button className="best-split" onClick={() => setThreshold(best)}>
            寻找本层最佳切分：x = {best.toFixed(1)}
          </button>
          <p className="concept-note">好的切分会让左右两边各自更“纯”。真实决策树会对每个特征和候选阈值重复这次比较。</p>
        </>
      }
    >
      <p>
        左叶预测类别 {summary.majority[0]}，右叶预测类别 {summary.majority[1]}。
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} aria-label="决策树切分交互图表">
        <Grid />
        <rect className="tree-region left" x={L} y={T} width={Math.max(0, sx(threshold) - L)} height={H - T - B} />
        <rect className="tree-region right" x={sx(threshold)} y={T} width={Math.max(0, W - R - sx(threshold))} height={H - T - B} />
        <line className="split-line" x1={sx(threshold)} x2={sx(threshold)} y1={T} y2={H - B} />
        <text className="split-label" x={sx(threshold) + 7} y={T + 16}>
          x = {threshold.toFixed(1)}
        </text>
        {treeData.map((point, index) => (
          <circle key={index} className={`class-point c${point.label}`} cx={sx(point.x)} cy={sy(point.label ? 7 : 3)} r="9" />
        ))}
      </svg>
      <div className="concept-legend">
        <span>
          <i className="blue" />
          类别 0
        </span>
        <span>
          <i className="orange" />
          类别 1
        </span>
        <span>目标：让两侧尽量单一</span>
      </div>
    </Frame>
  );
}

function Grid({ probability = false }: { probability?: boolean }) {
  return (
    <>
      {[0, 2, 4, 6, 8, 10].map((tick) => (
        <g key={`x-${tick}`}>
          <line className="chart-grid" x1={sx(tick)} x2={sx(tick)} y1={T} y2={H - B} />
          <text x={sx(tick)} y={H - B + 20} textAnchor="middle">
            {tick}
          </text>
        </g>
      ))}
      {[0, 2, 4, 6, 8, 10].map((tick) => (
        <g key={`y-${tick}`}>
          <line className="chart-grid" x1={L} x2={W - R} y1={sy(tick)} y2={sy(tick)} />
          <text x={L - 9} y={sy(tick) + 4} textAnchor="end">
            {probability ? (tick / 10).toFixed(1) : tick}
          </text>
        </g>
      ))}
    </>
  );
}

export function InteractiveAlgorithmLesson({ algorithm }: { algorithm: Algorithm }) {
  if (algorithm === "logistic_regression") return <LogisticLesson />;
  if (algorithm === "knn") return <KnnLesson />;
  if (algorithm === "kmeans") return <KmeansLesson />;
  if (algorithm === "decision_tree") return <DecisionTreeLesson />;
  return null;
}
