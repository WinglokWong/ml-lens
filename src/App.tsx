import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { api, type Algorithm, type Experiment, type Params, type TrainResult, type TreeNode, type User } from "./api";
import { AlgorithmChart } from "./RegressionChart";
import { TrainingAnalysis } from "./TrainingAnalysis";
import { AlgorithmGuide } from "./AlgorithmGuide";
import { InteractiveLinearLesson } from "./InteractiveLinearLesson";
import { InteractiveAlgorithmLesson } from "./InteractiveAlgorithmLessons";
import { PythonScriptLab } from "./PythonScriptLab";

type View = "dashboard" | Algorithm | "experiments" | "learning" | "metrics" | "profile" | "admin-users" | "admin-stats";
const algorithms: {
  key: Algorithm;
  name: string;
  short: string;
  chapter: string;
  kind: string;
  description: string;
}[] = [
  {
    key: "linear_regression",
    name: "线性回归",
    short: "LR",
    chapter: "01",
    kind: "回归",
    description: "寻找一条最贴近数据点的直线，理解连续变量之间的关系。",
  },
  {
    key: "logistic_regression",
    name: "逻辑回归",
    short: "LOG",
    chapter: "02",
    kind: "分类",
    description: "用概率和决策边界完成二分类，观察正则化对模型的影响。",
  },
  {
    key: "knn",
    name: "K 近邻",
    short: "KNN",
    chapter: "03",
    kind: "分类",
    description: "让距离最近的邻居共同投票，点击图表可预测一个新样本。",
  },
  {
    key: "kmeans",
    name: "K-Means 聚类",
    short: "KM",
    chapter: "04",
    kind: "聚类",
    description: "反复分配样本并移动质心，直观看见无监督聚类的收敛。",
  },
  {
    key: "decision_tree",
    name: "决策树",
    short: "DT",
    chapter: "05",
    kind: "分类",
    description: "按特征阈值递归划分数据，理解树深与过拟合的关系。",
  },
];
const names = Object.fromEntries(algorithms.map((a) => [a.key, a.name])) as Record<Algorithm, string>;
const metricInfo: Record<string, [string, string]> = {
  mse: ["MSE", "预测误差平方的平均值，越小越好"],
  rmse: ["RMSE", "与目标值同量纲的平均误差"],
  r2: ["R²", "模型解释目标变化的比例"],
  accuracy: ["准确率", "预测正确样本占全部样本的比例"],
  precision: ["精确率", "预测为正类时实际为正类的比例"],
  recall: ["召回率", "实际正类中被正确找到的比例"],
  f1: ["F1", "精确率和召回率的调和平均"],
  inertia: ["簇内平方和", "样本到所属质心的距离平方和"],
  silhouette: ["轮廓系数", "聚类紧密度与分离度，越接近 1 越好"],
  iterations: ["迭代次数", "质心达到稳定状态所需轮数"],
  treeDepth: ["树深", "根节点到最深叶节点的层数"],
  leafCount: ["叶节点", "模型最终分类规则的数量"],
};

function Auth({ onDone }: { onDone: (u: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login"),
    [username, setUsername] = useState(""),
    [nickname, setNickname] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [remember, setRemember] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === "register" && password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setBusy(true);
    setError("");
    try {
      onDone(mode === "login" ? await api.login({ username, password, remember }) : await api.register({ username, nickname, password }));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-shell">
      <section className="auth-story">
        <span className="eyebrow">ML LENS · VISUAL LAB</span>
        <h1>
          把算法，变成
          <br />
          <em>看得见的直觉。</em>
        </h1>
        <p>调节参数、训练模型、比较指标，在交互实验中掌握机器学习核心算法。</p>
        <div className="mini-plot">
          <i />
          <i />
          <i />
          <i />
          <i />
          <b />
        </div>
      </section>
      <section className="auth-card">
        <div className="brand">
          ML<span>LENS</span>
        </div>
        <h2>{mode === "login" ? "欢迎回来" : "创建学习账户"}</h2>
        <p>{mode === "login" ? "继续你的可视化学习旅程" : "几秒钟后，开始第一个实验"}</p>
        <form onSubmit={submit}>
          <label>
            用户名
            <input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} autoComplete="username" />
          </label>
          {mode === "register" && (
            <label>
              昵称
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} required />
            </label>
          )}
          <label>
            密码
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
          </label>
          {mode === "register" && (
            <label>
              确认密码
              <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </label>
          )}
          {mode === "login" && (
            <label className="check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> 记住登录状态
            </label>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "请稍候…" : mode === "login" ? "进入实验室 →" : "注册并进入 →"}
          </button>
        </form>
        <button
          className="switch"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login" ? "还没有账户？立即注册" : "已有账户？返回登录"}
        </button>
      </section>
    </main>
  );
}

function Shell({ user, setUser, onLogout }: { user: User; setUser: (u: User) => void; onLogout: () => void }) {
  const [view, setView] = useState<View>("dashboard");
  const title =
    view in names
      ? names[view as Algorithm]
      : (
          {
            dashboard: "学习仪表盘",
            experiments: "实验记录",
            learning: "学习中心",
            metrics: "评估指标",
            profile: "个人资料",
            "admin-users": "用户管理",
            "admin-stats": "平台统计",
          } as Record<string, string>
        )[view];
  const nav = (to: View, icon: string, label: string) => (
    <button className={view === to ? "active" : ""} onClick={() => setView(to)}>
      <b>{icon}</b>
      <span>{label}</span>
    </button>
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          ML<span>LENS</span>
        </div>
        <small>学习空间</small>
        {nav("dashboard", "⌂", "仪表盘")}
        <small>算法实验室</small>
        {algorithms.map((a) => (
          <button key={a.key} className={view === a.key ? "active" : ""} onClick={() => setView(a.key)}>
            <b>{a.short}</b>
            <span>{a.name}</span>
          </button>
        ))}
        <small>知识与记录</small>
        {nav("experiments", "◴", "实验记录")}
        {nav("learning", "▤", "学习中心")}
        {nav("metrics", "∿", "评估指标")}
        {user.role === "admin" && (
          <>
            <small>系统管理</small>
            {nav("admin-users", "◎", "用户管理")}
            {nav("admin-stats", "▥", "平台统计")}
          </>
        )}
        <div className="sidebar-foot">
          <button onClick={() => setView("profile")}>
            <span className="avatar">{user.nickname.slice(0, 1)}</span>
            <span>
              <strong>{user.nickname}</strong>
              <i>{user.role === "admin" ? "管理员" : "学习者"}</i>
            </span>
          </button>
          <button aria-label="退出登录" onClick={onLogout}>
            ↗
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <small>ML LENS / {title}</small>
            <strong>{title}</strong>
          </div>
          <span className="online">
            <i /> 服务正常
          </span>
        </header>
        {view === "dashboard" ? (
          <Dashboard go={setView} />
        ) : view in names ? (
          <AlgorithmLab algorithm={view as Algorithm} />
        ) : view === "experiments" ? (
          <Experiments />
        ) : view === "learning" ? (
          <Learning go={setView} />
        ) : view === "metrics" ? (
          <MetricsGuide />
        ) : view === "profile" ? (
          <Profile user={user} onUpdated={setUser} />
        ) : view === "admin-users" ? (
          <AdminUsers />
        ) : (
          <AdminStats />
        )}
      </main>
    </div>
  );
}

function Dashboard({ go }: { go: (v: View) => void }) {
  const [data, setData] = useState<{
    totalExperiments: number;
    algorithmsUsed: number;
    weekExperiments: number;
    progress: Record<string, number>;
  }>();
  useEffect(() => {
    api
      .dashboard()
      .then(setData)
      .catch(() => {});
  }, []);
  return (
    <div className="page dashboard">
      <section className="hero">
        <div>
          <span className="eyebrow">INTERACTIVE MACHINE LEARNING</span>
          <h1>
            今天，理解一个
            <br />
            <em>新的算法。</em>
          </h1>
          <p>每次实验都在训练你的直觉。调整一个参数，观察结果为何改变。</p>
          <button className="primary" onClick={() => go("linear_regression")}>
            继续学习线性回归 →
          </button>
        </div>
        <div className="orb">
          <span>ŷ</span>
          <i>x</i>
          <b>+</b>
        </div>
      </section>
      <section className="stats">
        <Card label="累计实验" value={data?.totalExperiments ?? 0} hint="自动保存每次训练" />
        <Card label="已探索算法" value={`${data?.algorithmsUsed ?? 0} / 5`} hint="覆盖回归、分类与聚类" />
        <Card label="本周训练" value={data?.weekExperiments ?? 0} hint="保持探索节奏" />
      </section>
      <section>
        <div className="section-head">
          <div>
            <small>LEARNING PATH</small>
            <h2>算法学习路径</h2>
          </div>
          <span>按自己的节奏探索</span>
        </div>
        <div className="algorithm-grid">
          {algorithms.map((a) => (
            <button key={a.key} onClick={() => go(a.key)}>
              <span>{a.chapter}</span>
              <i>{a.kind}</i>
              <h3>{a.name}</h3>
              <p>{a.description}</p>
              <div className="progress">
                <b style={{ width: `${data?.progress[a.key] ?? 0}%` }} />
              </div>
              <small>{data?.progress[a.key] ? `${data.progress[a.key]}% 学习进度` : "尚未开始"} · 开始实验 →</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function AlgorithmLab({ algorithm }: { algorithm: Algorithm }) {
  const config = algorithms.find((a) => a.key === algorithm)!,
    defaults = useMemo<Params>(
      () => ({
        sampleCount: 150,
        noise: 20,
        validationRatio: 0.2,
        testRatio: 0.2,
        seed: 42,
        k: algorithm === "kmeans" ? 3 : 5,
        distance: "euclidean",
        c: 1,
        maxIterations: algorithm === "kmeans" ? 100 : algorithm === "linear_regression" ? 300 : 200,
        centers: 3,
        spread: 1.2,
        maxDepth: 3,
        criterion: "gini",
        minSamplesSplit: 2,
      }),
      [algorithm],
    );
  const [params, setParams] = useState<Params>(defaults),
    [result, setResult] = useState<TrainResult>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(""),
    [step, setStep] = useState(0);
  useEffect(() => {
    setParams(defaults);
    setResult(undefined);
    setError("");
    setStep(0);
  }, [defaults]);
  const set = <K extends keyof Params>(key: K, value: Params[K]) => setParams((p) => ({ ...p, [key]: value }));
  async function run(train: boolean) {
    setBusy(train ? "训练中…" : "生成中…");
    setError("");
    try {
      const next = train ? await api.train(algorithm, { ...params, name: `${config.name}实验` }) : await api.generate(algorithm, params);
      setResult(next);
      setStep(Math.max(0, (next.iterations?.length ?? 1) - 1));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  }
  const metrics = Object.entries(result?.metrics ?? {}).filter(([key]) => metricInfo[key]);
  return (
    <div className="page lab">
      <section className="algo-intro">
        <div>
          <span className="eyebrow">ALGORITHM · {config.chapter}</span>
          <h1>{config.name}</h1>
          <p>{config.description}</p>
        </div>
        <span className="kind">{config.kind}</span>
      </section>
      {algorithm === "linear_regression" && <InteractiveLinearLesson />}
      {algorithm !== "linear_regression" && <InteractiveAlgorithmLesson algorithm={algorithm} />}
      <section className="workspace">
        <div className="viz">
          <div className="section-title">
            <div>
              <small>VISUALIZATION</small>
              <h2>{algorithm === "decision_tree" && result?.tree ? "决策边界与树结构" : "算法过程"}</h2>
            </div>
            <span className="status">
              <i /> {result?.metrics ? "训练完成" : result ? "数据已生成" : "等待操作"}
            </span>
          </div>
          <AlgorithmChart
            result={result}
            iteration={step}
            onPick={
              algorithm === "knn"
                ? (point) => {
                    set("queryPoint", point);
                    setParams((p) => ({ ...p, queryPoint: point }));
                  }
                : undefined
            }
          />
          {algorithm === "knn" && (
            <p className="chart-hint">
              点击图中任意位置设置预测点
              {params.queryPoint ? `：(${params.queryPoint.x.toFixed(2)}, ${params.queryPoint.y.toFixed(2)})` : ""}
            </p>
          )}
          {result?.iterations && (
            <label className="iteration">
              聚类迭代{" "}
              <b>
                {step + 1} / {result.iterations.length}
              </b>
              <input type="range" min={0} max={result.iterations.length - 1} value={step} onChange={(e) => setStep(Number(e.target.value))} />
            </label>
          )}
          {algorithm === "decision_tree" && result?.tree && <Tree node={result.tree} />}
        </div>
        <aside className="panel">
          <small>EXPERIMENT SETUP</small>
          <h2>实验参数</h2>
          <Control label="样本数量" value={params.sampleCount} min={algorithm === "linear_regression" ? 20 : 50} max={500} step={10} onChange={(v) => set("sampleCount", v)} />
          {algorithm !== "kmeans" && (
            <>
              <Control label="噪声强度" value={params.noise} min={0} max={100} step={1} onChange={(v) => set("noise", v)} />
              <Control
                label="验证集比例"
                value={Math.round(params.validationRatio * 100)}
                suffix="%"
                min={10}
                max={40}
                step={5}
                onChange={(v) => set("validationRatio", v / 100)}
              />
              <Control label="测试集比例" value={Math.round(params.testRatio * 100)} suffix="%" min={10} max={40} step={5} onChange={(v) => set("testRatio", v / 100)} />
            </>
          )}
          {algorithm === "linear_regression" && <Control label="训练迭代" value={params.maxIterations!} min={50} max={1000} step={50} onChange={(v) => set("maxIterations", v)} />}
          {algorithm === "logistic_regression" && (
            <>
              <Control label="正则化 C" value={params.c!} min={0.1} max={10} step={0.1} onChange={(v) => set("c", v)} />
              <Control label="最大迭代" value={params.maxIterations!} min={50} max={500} step={50} onChange={(v) => set("maxIterations", v)} />
            </>
          )}
          {algorithm === "knn" && (
            <>
              <Control label="邻居数量 K" value={params.k!} min={1} max={15} step={1} onChange={(v) => set("k", v)} />
              <Select
                label="距离度量"
                value={params.distance!}
                onChange={(v) => set("distance", v)}
                options={[
                  ["euclidean", "欧氏距离"],
                  ["manhattan", "曼哈顿距离"],
                ]}
              />
            </>
          )}
          {algorithm === "kmeans" && (
            <>
              <Control label="真实中心数" value={params.centers!} min={2} max={6} step={1} onChange={(v) => set("centers", v)} />
              <Control label="聚类 K" value={params.k!} min={2} max={6} step={1} onChange={(v) => set("k", v)} />
              <Control label="离散程度" value={params.spread!} min={0.2} max={4} step={0.1} onChange={(v) => set("spread", v)} />
            </>
          )}
          {algorithm === "decision_tree" && (
            <>
              <Control label="最大深度" value={params.maxDepth!} min={1} max={10} step={1} onChange={(v) => set("maxDepth", v)} />
              <Control label="最小分裂样本" value={params.minSamplesSplit!} min={2} max={20} step={1} onChange={(v) => set("minSamplesSplit", v)} />
              <Select
                label="划分标准"
                value={params.criterion!}
                onChange={(v) => set("criterion", v)}
                options={[
                  ["gini", "Gini 系数"],
                  ["entropy", "信息熵"],
                ]}
              />
            </>
          )}
          <label className="seed">
            随机种子
            <input type="number" value={params.seed} onChange={(e) => set("seed", Number(e.target.value))} />
          </label>
          {error && <div className="error">{error}</div>}
          <div className="actions">
            <button onClick={() => run(false)} disabled={!!busy}>
              生成数据
            </button>
            <button className="primary" onClick={() => run(true)} disabled={!!busy}>
              {busy || "训练并保存 →"}
            </button>
          </div>
          <button
            className="reset"
            onClick={() => {
              setParams(defaults);
              setResult(undefined);
            }}
          >
            重置参数
          </button>
        </aside>
      </section>
      {metrics.length > 0 && (
        <section className="metrics">
          {metrics.slice(0, 5).map(([key, value]) => (
            <Metric key={key} name={metricInfo[key][0]} value={value} hint={metricInfo[key][1]} />
          ))}
        </section>
      )}
      {result?.metrics && <TrainingAnalysis result={result} />}
      <AlgorithmGuide algorithm={algorithm} />
      <PythonScriptLab algorithm={algorithm} params={params} />
    </div>
  );
}

function Experiments() {
  const [items, setItems] = useState<Experiment[]>([]),
    [detail, setDetail] = useState<Experiment>(),
    [error, setError] = useState("");
  const load = () =>
    api
      .experiments()
      .then(setItems)
      .catch((e) => setError(message(e)));
  useEffect(() => {
    void load();
  }, []);
  async function open(id: number) {
    try {
      setDetail(await api.experiment(id));
    } catch (e) {
      setError(message(e));
    }
  }
  async function remove(id: number) {
    if (!window.confirm("确认删除这条实验记录？")) return;
    try {
      await api.deleteExperiment(id);
      setDetail(undefined);
      load();
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <div className="page">
      <div className="page-title">
        <span className="eyebrow">EXPERIMENT HISTORY</span>
        <h1>实验记录</h1>
        <p>回顾参数和结果，建立属于自己的算法直觉。</p>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="table-card">
        {items.length ? (
          <table>
            <thead>
              <tr>
                <th>实验</th>
                <th>算法</th>
                <th>样本</th>
                <th>关键指标</th>
                <th>时间</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id}>
                  <td>
                    <button className="text" onClick={() => open(e.id)}>
                      {e.name}
                    </button>
                  </td>
                  <td>
                    <span className="tag">{e.algorithmName}</span>
                  </td>
                  <td>{e.sampleCount}</td>
                  <td>{metricSummary(e.metrics)}</td>
                  <td>{new Date(e.createdAt).toLocaleString("zh-CN")}</td>
                  <td>
                    <button className="danger" onClick={() => remove(e.id)}>
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty title="还没有实验记录" text="完成一次算法训练后，参数和结果会自动保存在这里。" />
        )}
      </div>
      {detail && (
        <div className="modal" onClick={() => setDetail(undefined)}>
          <article onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setDetail(undefined)}>
              ×
            </button>
            <small>EXPERIMENT #{detail.id}</small>
            <h2>{detail.name}</h2>
            <p>
              {detail.algorithmName} · {new Date(detail.createdAt).toLocaleString("zh-CN")}
            </p>
            {detail.result && <AlgorithmChart result={detail.result} />}
            <div className="detail-grid">
              <div>
                <h3>参数</h3>
                <pre>{JSON.stringify(detail.parameters, null, 2)}</pre>
              </div>
              <div>
                <h3>指标</h3>
                <pre>{JSON.stringify(detail.metrics, null, 2)}</pre>
              </div>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}

function Learning({ go }: { go: (v: View) => void }) {
  return (
    <div className="page">
      <div className="page-title">
        <span className="eyebrow">LEARNING CENTER</span>
        <h1>学习中心</h1>
        <p>先理解直觉，再进入实验验证你的判断。</p>
      </div>
      <div className="lesson-grid">
        {algorithms.map((a, i) => (
          <article key={a.key}>
            <span>{a.chapter}</span>
            <i>{a.kind}</i>
            <h2>{a.name}</h2>
            <p>{a.description}</p>
            <ul>
              <li>{i === 0 ? "最小二乘与残差" : i === 1 ? "Sigmoid 与概率" : i === 2 ? "距离与多数投票" : i === 3 ? "质心与收敛" : "不纯度与递归划分"}</li>
              <li>参数对结果的影响</li>
              <li>指标的正确解读</li>
            </ul>
            <button onClick={() => go(a.key)}>进入互动实验 →</button>
          </article>
        ))}
      </div>
    </div>
  );
}
function MetricsGuide() {
  return (
    <div className="page">
      <div className="page-title">
        <span className="eyebrow">MODEL EVALUATION</span>
        <h1>评估指标</h1>
        <p>指标不是分数，而是从不同角度描述模型行为的语言。</p>
      </div>
      <div className="metric-guide">
        {Object.entries(metricInfo).map(([key, [name, text]]) => (
          <article key={key}>
            <span>{key.toUpperCase()}</span>
            <h2>{name}</h2>
            <p>{text}</p>
            <small>{["mse", "rmse"].includes(key) ? "越低越好" : key === "iterations" || key === "treeDepth" || key === "leafCount" ? "结合复杂度判断" : "通常越高越好"}</small>
          </article>
        ))}
      </div>
    </div>
  );
}

function Profile({ user, onUpdated }: { user: User; onUpdated: (u: User) => void }) {
  const [nickname, setNickname] = useState(user.nickname),
    [currentPassword, setCurrent] = useState(""),
    [newPassword, setNext] = useState(""),
    [status, setStatus] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setStatus("");
    try {
      const next = await api.updateProfile({
        nickname,
        currentPassword,
        newPassword,
      });
      onUpdated(next);
      setCurrent("");
      setNext("");
      setStatus("资料已更新");
    } catch (err) {
      setStatus(message(err));
    }
  }
  return (
    <div className="page narrow">
      <div className="page-title">
        <span className="eyebrow">ACCOUNT</span>
        <h1>个人资料</h1>
      </div>
      <form className="profile-card" onSubmit={save}>
        <div className="big-avatar">{nickname.slice(0, 1)}</div>
        <label>
          用户名
          <input value={user.username} disabled />
        </label>
        <label>
          昵称
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} required />
        </label>
        <hr />
        <h3>修改密码（可选）</h3>
        <label>
          当前密码
          <input type="password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label>
          新密码
          <input type="password" minLength={6} value={newPassword} onChange={(e) => setNext(e.target.value)} />
        </label>
        {status && <div className={status === "资料已更新" ? "success" : "error"}>{status}</div>}
        <button className="primary">保存修改</button>
      </form>
    </div>
  );
}

function AdminUsers() {
  const [users, setUsers] = useState<(User & { experimentCount: number })[]>([]),
    [error, setError] = useState("");
  const load = () =>
    api
      .adminUsers()
      .then(setUsers)
      .catch((e) => setError(message(e)));
  useEffect(() => {
    void load();
  }, []);
  async function update(u: User, input: { enabled?: boolean; role?: string }) {
    try {
      await api.updateUser(u.id, input);
      load();
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <div className="page">
      <div className="page-title">
        <span className="eyebrow">ADMINISTRATION</span>
        <h1>用户管理</h1>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th>用户</th>
              <th>角色</th>
              <th>实验数</th>
              <th>注册时间</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <b>{u.nickname}</b>
                  <small>@{u.username}</small>
                </td>
                <td>
                  <select value={u.role} onChange={(e) => update(u, { role: e.target.value })}>
                    <option value="user">学习者</option>
                    <option value="admin">管理员</option>
                  </select>
                </td>
                <td>{u.experimentCount}</td>
                <td>{u.createdAt && new Date(u.createdAt).toLocaleDateString("zh-CN")}</td>
                <td>
                  <button className={u.enabled ? "pill on" : "pill"} onClick={() => update(u, { enabled: !u.enabled })}>
                    {u.enabled ? "已启用" : "已停用"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
function AdminStats() {
  const [data, setData] = useState<{
    users: number;
    experiments: number;
    activeUsers: number;
    distribution: Record<string, number>;
  }>();
  useEffect(() => {
    api
      .adminStats()
      .then(setData)
      .catch(() => {});
  }, []);
  const max = Math.max(1, ...Object.values(data?.distribution ?? {}));
  return (
    <div className="page">
      <div className="page-title">
        <span className="eyebrow">PLATFORM OVERVIEW</span>
        <h1>平台统计</h1>
      </div>
      <section className="stats">
        <Card label="注册用户" value={data?.users ?? 0} hint="当前平台账户总量" />
        <Card label="累计实验" value={data?.experiments ?? 0} hint="全部用户训练次数" />
        <Card label="近 7 日活跃" value={data?.activeUsers ?? 0} hint="完成过实验的用户" />
      </section>
      <section className="distribution">
        <h2>算法使用分布</h2>
        {Object.entries(data?.distribution ?? {}).map(([key, value]) => (
          <div key={key}>
            <span>{names[key as Algorithm] ?? key}</span>
            <i>
              <b style={{ width: `${(value / max) * 100}%` }} />
            </i>
            <strong>{value}</strong>
          </div>
        ))}
        {!Object.keys(data?.distribution ?? {}).length && <Empty title="暂无平台实验" text="用户完成训练后，这里会显示算法分布。" />}
      </section>
    </div>
  );
}

function Tree({ node }: { node: TreeNode }) {
  return (
    <div className="tree">
      <div>
        <b>{node.leaf ? `类别 ${node.prediction}` : `${node.feature} ≤ ${node.threshold?.toFixed(2)}`}</b>
        <small>
          {node.samples} 样本 · impurity {node.impurity.toFixed(3)}
        </small>
      </div>
      {!node.leaf && (
        <section>
          {node.left && <Tree node={node.left} />}
          {node.right && <Tree node={node.right} />}
        </section>
      )}
    </div>
  );
}
function Control({
  label,
  value,
  suffix = "",
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  suffix?: string;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="control">
      <span>
        {label}
        <b>
          {Number(value.toFixed(2))}
          {suffix}
        </b>
      </span>
      <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[][] }) {
  return (
    <label className="select">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}
function Metric({ name, value, hint }: { name: string; value: number; hint: string }) {
  return (
    <article>
      <span>{name}</span>
      <strong>{Number.isInteger(value) ? value : value.toFixed(4)}</strong>
      <p>{hint}</p>
    </article>
  );
}
function Card({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <article>
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{hint}</p>
    </article>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <b>∿</b>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
function metricSummary(metrics: Record<string, number>) {
  const entry = Object.entries(metrics).find(([k]) => metricInfo[k]);
  return entry ? `${metricInfo[entry[0]][0]} ${Number(entry[1]).toFixed(3)}` : "—";
}
function message(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请稍后重试";
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    api
      .me()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);
  if (user === undefined)
    return (
      <div className="loading">
        ML<span>LENS</span>
      </div>
    );
  if (!user) return <Auth onDone={setUser} />;
  return <Shell user={user} setUser={setUser} onLogout={() => api.logout().finally(() => setUser(null))} />;
}
