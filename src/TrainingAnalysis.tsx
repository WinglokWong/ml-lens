import type { Algorithm, EpochMetric, TrainResult, TuningPoint } from "./api";

type Series = { name: string; color: string; values: number[] };

function Curve({ labels, series, percent = false }: { labels: number[]; series: Series[]; percent?: boolean }) {
  const width = 760,
    height = 240,
    left = 54,
    right = 18,
    top = 18,
    bottom = 38;
  const values = series.flatMap((item) => item.values).filter(Number.isFinite);
  const min = percent ? 0 : Math.min(...values),
    max = percent ? 1 : Math.max(...values);
  const span = Math.max(max - min, 0.000001),
    x = (index: number) => left + (index / Math.max(labels.length - 1, 1)) * (width - left - right),
    y = (value: number) => top + ((max - value) / span) * (height - top - bottom);
  return (
    <div className="curve">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="训练过程曲线">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={top + t * (height - top - bottom)} y2={top + t * (height - top - bottom)} />
            <text x={left - 8} y={top + t * (height - top - bottom) + 4}>
              {(max - t * span).toFixed(percent ? 1 : 3)}
            </text>
          </g>
        ))}
        {series.map((item) => (
          <polyline key={item.name} points={item.values.map((value, index) => `${x(index)},${y(value)}`).join(" ")} style={{ stroke: item.color }} />
        ))}
        <text x={left} y={height - 10}>
          {labels[0]}
        </text>
        <text x={width - right} y={height - 10} textAnchor="end">
          {labels.at(-1)}
        </text>
      </svg>
      <div className="curve-legend">
        {series.map((item) => (
          <span key={item.name}>
            <i style={{ background: item.color }} />
            {item.name}
          </span>
        ))}
      </div>
    </div>
  );
}

function LossCurve({ history }: { history: EpochMetric[] }) {
  const stride = Math.max(1, Math.floor(history.length / 120)),
    sampled = history.filter((_, i) => i % stride === 0 || i === history.length - 1);
  const hasValidation = sampled.some((item) => item.validationLoss !== undefined);
  return (
    <Curve
      labels={sampled.map((item) => item.epoch)}
      series={[
        {
          name: "训练损失",
          color: "#0d7c66",
          values: sampled.map((item) => item.trainLoss),
        },
        ...(hasValidation
          ? [
              {
                name: "验证损失",
                color: "#5b5bd6",
                values: sampled.map((item) => item.validationLoss ?? 0),
              },
            ]
          : []),
      ]}
    />
  );
}

function TuningCurve({ tuning }: { tuning: TuningPoint[] }) {
  return (
    <Curve
      percent
      labels={tuning.map((item) => item.parameter)}
      series={[
        {
          name: "训练得分",
          color: "#0d7c66",
          values: tuning.map((item) => item.trainingScore),
        },
        {
          name: "验证得分",
          color: "#ee6842",
          values: tuning.map((item) => item.validationScore),
        },
      ]}
    />
  );
}

function objectMetrics(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
}

export function TrainingAnalysis({ result }: { result: TrainResult }) {
  const train = objectMetrics(result.details?.trainMetrics),
    validation = objectMetrics(result.details?.validationMetrics),
    test = objectMetrics(result.details?.testMetrics);
  const metric = result.algorithm === "linear_regression" ? "mse" : "accuracy";
  return (
    <section className="training-analysis">
      <div className="section-head">
        <div>
          <small>TRAINING DIAGNOSTICS</small>
          <h2>训练、验证与测试</h2>
        </div>
        <span>测试集只在最终评估时使用</span>
      </div>
      {result.algorithm === "kmeans" ? (
        <div className="unsupervised-note">
          <b>{result.splits.train} 个无标签样本</b>
          <p>K-Means 是无监督学习，没有目标标签可用于普通训练/验证/测试划分；这里用 inertia 监控优化过程，用轮廓系数评估聚类结构。</p>
        </div>
      ) : (
        <div className="split-cards">
          <article>
            <b>{result.splits.train}</b>
            <span>训练集</span>
            <p>用于拟合参数或保存邻居</p>
          </article>
          <article>
            <b>{result.splits.validation}</b>
            <span>验证集</span>
            <p>用于观察泛化与选择超参数</p>
          </article>
          <article>
            <b>{result.splits.test}</b>
            <span>测试集</span>
            <p>训练结束后的独立最终考试</p>
          </article>
        </div>
      )}
      {result.history?.length ? (
        <div className="analysis-card">
          <div>
            <small>LOSS CURVE</small>
            <h3>{result.algorithm === "kmeans" ? "簇内平方和收敛曲线" : "损失函数变化"}</h3>
            <p>{result.algorithm === "kmeans" ? "曲线下降并趋于平稳，说明质心逐步收敛。" : "训练与验证损失一起下降通常是健康训练；训练继续下降而验证上升，往往意味着过拟合。"}</p>
          </div>
          <LossCurve history={result.history} />
        </div>
      ) : null}
      {result.tuning?.length ? (
        <div className="analysis-card">
          <div>
            <small>VALIDATION CURVE</small>
            <h3>{result.algorithm === "knn" ? "不同 K 的验证曲线" : "不同树深的验证曲线"}</h3>
            <p>{result.algorithm === "knn" ? "K 太小容易记住噪声，K 太大会抹平边界；优先关注验证集最高点。" : "训练得分持续升高而验证得分回落，是树变得过深的典型信号。"}</p>
          </div>
          <TuningCurve tuning={result.tuning} />
        </div>
      ) : null}
      {train && validation && test && (
        <div className="set-metrics">
          <h3>三组数据对照</h3>
          <table>
            <thead>
              <tr>
                <th>数据集</th>
                <th>{metric === "mse" ? "MSE（越低越好）" : "准确率（越高越好）"}</th>
                <th>用途</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>训练集</td>
                <td>{format(train[metric])}</td>
                <td>模型见过</td>
              </tr>
              <tr>
                <td>验证集</td>
                <td>{format(validation[metric])}</td>
                <td>调参依据</td>
              </tr>
              <tr>
                <td>测试集</td>
                <td>{format(test[metric])}</td>
                <td>最终泛化能力</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {result.metrics?.tp !== undefined && (
        <div className="confusion">
          <h3>测试集混淆矩阵</h3>
          <div className="matrix">
            <span />
            <b>预测 0</b>
            <b>预测 1</b>
            <b>真实 0</b>
            <i>{result.metrics.tn}</i>
            <i>{result.metrics.fp}</i>
            <b>真实 1</b>
            <i>{result.metrics.fn}</i>
            <i>{result.metrics.tp}</i>
          </div>
          <p>主对角线是正确预测；FP 是误报，FN 是漏报。</p>
        </div>
      )}
    </section>
  );
}

function format(value?: number) {
  return value === undefined ? "—" : value.toFixed(4);
}
