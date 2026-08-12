import { useEffect, useMemo, useState } from "react";
import { api, type Algorithm, type Params, type PythonRunResult } from "./api";

type RunnerSettings = {
  sampleCount: number;
  seed: number;
  noise: number;
  validationRatio: number;
  testRatio: number;
  tuningMax: number;
};

const scriptInfo: Record<
  Algorithm,
  { file: string; title: string; tuning: string; metric: string; tuningLabel: string; tuningHelp: string; min: number; max: number; step: number; defaultValue: number }
> = {
  linear_regression: {
    file: "linear_regression.py",
    title: "线性回归完整实验",
    tuning: "验证集选择 Ridge α",
    metric: "测试集 MSE 与 R²",
    tuningLabel: "Alpha 搜索上限",
    tuningHelp: "上限越大，允许验证更强的正则化。",
    min: 0.1,
    max: 100,
    step: 0.1,
    defaultValue: 10,
  },
  logistic_regression: {
    file: "logistic_regression.py",
    title: "逻辑回归完整实验",
    tuning: "验证集选择正则化 C",
    metric: "测试集 Accuracy、F1 与 AUC",
    tuningLabel: "C 搜索上限",
    tuningHelp: "C 越大正则越弱，模型更贴合训练数据。",
    min: 0.1,
    max: 100,
    step: 0.1,
    defaultValue: 10,
  },
  knn: {
    file: "knn.py",
    title: "K 近邻完整实验",
    tuning: "验证集选择邻居数量 K",
    metric: "测试集 Accuracy 与混淆矩阵",
    tuningLabel: "最大候选 K",
    tuningHelp: "会尝试不超过该值的全部奇数 K。",
    min: 3,
    max: 31,
    step: 2,
    defaultValue: 15,
  },
  kmeans: {
    file: "kmeans.py",
    title: "K-Means 完整实验",
    tuning: "验证集轮廓系数选择 K",
    metric: "测试集 Silhouette、Inertia 与聚类图",
    tuningLabel: "最大候选簇数",
    tuningHelp: "验证集会比较从 2 到该上限的簇数。",
    min: 3,
    max: 10,
    step: 1,
    defaultValue: 6,
  },
  decision_tree: {
    file: "decision_tree.py",
    title: "决策树完整实验",
    tuning: "验证集选择最大深度",
    metric: "测试集 Accuracy 与树结构",
    tuningLabel: "最大候选深度",
    tuningHelp: "越深表达能力越强，也更可能过拟合。",
    min: 2,
    max: 20,
    step: 1,
    defaultValue: 10,
  },
};

function initialSettings(algorithm: Algorithm, params: Params): RunnerSettings {
  return {
    sampleCount: Math.max(100, params.sampleCount),
    seed: params.seed,
    noise: params.noise,
    validationRatio: params.validationRatio,
    testRatio: params.testRatio,
    tuningMax: scriptInfo[algorithm].defaultValue,
  };
}

export function preparePythonScript(source: string, settings: RunnerSettings) {
  return source
    .replace(/RANDOM_STATE = [-\d]+/, `RANDOM_STATE = ${Math.trunc(settings.seed)}`)
    .replace(/N_SAMPLES = \d+/, `N_SAMPLES = ${Math.max(100, Math.trunc(settings.sampleCount))}`)
    .replace(/NOISE = [\d.]+/, `NOISE = ${settings.noise.toFixed(1)}`)
    .replace(/VALIDATION_RATIO = [\d.]+/, `VALIDATION_RATIO = ${settings.validationRatio.toFixed(2)}`)
    .replace(/TEST_RATIO = [\d.]+/, `TEST_RATIO = ${settings.testRatio.toFixed(2)}`)
    .replace(/TUNING_MAX = [\d.]+/, `TUNING_MAX = ${settings.tuningMax}`);
}

export function PythonScriptLab({ algorithm, params }: { algorithm: Algorithm; params: Params }) {
  const info = scriptInfo[algorithm],
    [source, setSource] = useState(""),
    [loadError, setLoadError] = useState(""),
    [copied, setCopied] = useState(false),
    [settings, setSettings] = useState(() => initialSettings(algorithm, params)),
    [running, setRunning] = useState(false),
    [runError, setRunError] = useState(""),
    [result, setResult] = useState<PythonRunResult>();

  useEffect(() => {
    let active = true;
    setSource("");
    setLoadError("");
    setSettings(initialSettings(algorithm, params));
    setResult(undefined);
    fetch(`/python/${info.file}`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.text();
      })
      .then((text) => active && setSource(text))
      .catch(() => active && setLoadError("脚本资源加载失败，请刷新页面后重试。"));
    return () => {
      active = false;
    };
  }, [algorithm, info.file]);

  const prepared = useMemo(() => preparePythonScript(source, settings), [source, settings]);
  const set = <K extends keyof RunnerSettings>(key: K, value: RunnerSettings[K]) => setSettings((current) => ({ ...current, [key]: value }));

  async function run() {
    setRunning(true);
    setRunError("");
    setResult(undefined);
    try {
      setResult(await api.runPython(algorithm, settings));
    } catch (error) {
      setRunError(error instanceof Error ? error.message : "Python 运行失败");
    } finally {
      setRunning(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(prepared);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function download() {
    const url = URL.createObjectURL(new Blob([prepared], { type: "text/x-python;charset=utf-8" })),
      anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = info.file;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="python-lab">
      <div className="section-head">
        <div>
          <small>RUN IT YOURSELF · PYTHON</small>
          <h2>在网页中运行真实 Python</h2>
        </div>
        <span>白名单脚本 · 30 秒资源限制 · 不开放任意代码执行</span>
      </div>
      <div className="python-grid">
        <div className="python-guide">
          <span className="python-badge">CPython · scikit-learn · Matplotlib</span>
          <h3>{info.title}</h3>
          <ol>
            <li>
              <b>训练集</b>
              <span>拟合模型参数，预处理器也只在这里学习。</span>
            </li>
            <li>
              <b>验证集</b>
              <span>{info.tuning}，不读取测试成绩。</span>
            </li>
            <li>
              <b>最终重训</b>
              <span>确定参数后合并训练集和验证集再次拟合。</span>
            </li>
            <li>
              <b>测试集</b>
              <span>最后报告一次：{info.metric}。</span>
            </li>
          </ol>
          <div className="python-commands">
            <code>pip install -r requirements.txt</code>
            <code>python {info.file}</code>
          </div>
          <a className="requirements-link" href="/python/requirements.txt" download>
            ↓ 下载 requirements.txt
          </a>
        </div>
        <div className="python-code">
          <div className="python-toolbar">
            <span>
              <i /> {info.file}
            </span>
            <div>
              <button disabled={!prepared} onClick={copy}>
                {copied ? "已复制 ✓" : "复制代码"}
              </button>
              <button disabled={!prepared} onClick={download}>
                下载 .py
              </button>
            </div>
          </div>
          {loadError ? (
            <div className="python-error">{loadError}</div>
          ) : prepared ? (
            <pre>
              <code>{prepared}</code>
            </pre>
          ) : (
            <div className="python-loading">正在载入脚本…</div>
          )}
        </div>
      </div>

      <div className="python-runner">
        <div className="python-runner-head">
          <div>
            <small>LIVE PYTHON RUNNER</small>
            <h3>调整参数并开始真实训练</h3>
          </div>
          {result && (
            <span>
              {result.runtime} · {result.durationMs} ms
            </span>
          )}
        </div>
        <div className="python-controls">
          <RunnerControl
            label="样本数量"
            help="更多样本通常更稳定，但运行更久。"
            value={settings.sampleCount}
            min={100}
            max={1000}
            step={50}
            onChange={(value) => set("sampleCount", value)}
          />
          <RunnerControl label="随机种子" help="相同参数与种子应得到相同结果。" value={settings.seed} min={0} max={9999} step={1} onChange={(value) => set("seed", value)} />
          <RunnerControl label="噪声强度" help="越高越难拟合，也更接近不完美数据。" value={settings.noise} min={0} max={60} step={5} onChange={(value) => set("noise", value)} />
          <RunnerControl
            label="验证集比例"
            help="只用于选参，不用于最终成绩。"
            value={Math.round(settings.validationRatio * 100)}
            suffix="%"
            min={10}
            max={40}
            step={5}
            onChange={(value) => set("validationRatio", value / 100)}
          />
          <RunnerControl
            label="测试集比例"
            help="隔离到最后一次评估。"
            value={Math.round(settings.testRatio * 100)}
            suffix="%"
            min={10}
            max={40}
            step={5}
            onChange={(value) => set("testRatio", value / 100)}
          />
          <RunnerControl
            label={info.tuningLabel}
            help={info.tuningHelp}
            value={settings.tuningMax}
            min={info.min}
            max={info.max}
            step={info.step}
            onChange={(value) => set("tuningMax", value)}
          />
        </div>
        <button className="run-python" disabled={running || settings.validationRatio + settings.testRatio > 0.7} onClick={run}>
          {running ? "Python 正在训练…" : "▶ 运行 Python 并生成图表"}
        </button>
        {settings.validationRatio + settings.testRatio > 0.7 && <p className="python-warning">验证集与测试集总比例不能超过 70%。</p>}
        {runError && <div className="python-run-error">{runError}</div>}
        {result && (
          <div className="python-result">
            <div>
              <span>训练日志</span>
              <pre>{result.log}</pre>
            </div>
            <figure>
              <img src={result.chart} alt={`${info.title}训练与调参结果图`} />
              <figcaption>左侧展示验证集调参变化，右侧展示独立测试结果。</figcaption>
            </figure>
          </div>
        )}
      </div>
    </section>
  );
}

function RunnerControl({
  label,
  help,
  value,
  suffix = "",
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  help: string;
  value: number;
  suffix?: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="runner-control">
      <span>
        <b>{label}</b>
        <strong>
          {value}
          {suffix}
        </strong>
      </span>
      <input type="range" aria-label={`Python ${label}`} value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} />
      <small>{help}</small>
    </label>
  );
}
