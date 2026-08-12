import type { Algorithm } from "./api";

type Guide = {
  question: string;
  intuition: string;
  formula: string;
  formulaNote: string;
  steps: [string, string][];
  read: string[];
  pitfalls: string[];
  glossary: [string, string][];
};

const guides: Record<Algorithm, Guide> = {
  linear_regression: {
    question: "当输入 x 改变时，连续数值 y 大约会怎样变化？",
    intuition: "想象在散点之间放一把可以旋转和平移的直尺。训练就是不断调整斜率 w 和截距 b，让所有点到直线的预测误差尽量小。",
    formula: "ŷ = wx + b　　MSE = (1/n) Σ(yᵢ − ŷᵢ)²",
    formulaNote: "ŷ 是预测值。平方会让正负误差无法互相抵消，并更重地惩罚大误差。梯度下降沿着 MSE 下降最快的反方向调整 w、b。",
    steps: [
      ["1. 前向预测", "把训练集 x 代入当前直线得到 ŷ。"],
      ["2. 计算损失", "用训练集真实 y 与 ŷ 计算 MSE。"],
      ["3. 更新参数", "根据损失对 w、b 的梯度移动一小步。"],
      ["4. 独立评估", "用从未参与更新的测试集计算 MSE、RMSE 与 R²。"],
    ],
    read: ["训练损失下降说明参数正在找到更合适的方向。", "验证损失与训练损失接近，通常表示能泛化到新数据。", "R² 接近 1 表示直线解释了大部分变化；负数表示还不如直接预测均值。"],
    pitfalls: ["相关性不代表因果关系。", "离群点会因平方误差产生很大影响。", "只看训练误差无法判断对新数据的效果。"],
    glossary: [
      ["斜率 w", "x 每增加 1，预测 y 平均改变多少。"],
      ["截距 b", "x=0 时模型给出的预测起点。"],
      ["残差", "真实值 y 与预测值 ŷ 的差。"],
      ["学习率", "每次梯度更新走多大一步。"],
    ],
  },
  logistic_regression: {
    question: "一个样本属于类别 1 的概率是多少？",
    intuition: "先计算特征的加权分数，再用 Sigmoid 把任意实数压缩到 0～1。概率达到 0.5 就判为类别 1，等于 0.5 的位置形成决策边界。",
    formula: "p(y=1|x) = 1 / (1 + e⁻ᶻ)　　BCE = −[y log p + (1−y) log(1−p)]",
    formulaNote: "BCE 是二元交叉熵。模型若对错误答案非常自信，损失会很大；C 控制正则化强弱，C 越小，对大权重的惩罚越强。",
    steps: [
      ["1. 线性打分", "计算 z=w₁x₁+w₂x₂+b。"],
      ["2. 转为概率", "Sigmoid 将 z 映射到类别 1 的概率。"],
      ["3. 最小化 BCE", "梯度下降反复更新权重，降低训练与验证损失。"],
      ["4. 阈值分类", "以 0.5 为默认阈值，在测试集生成混淆矩阵。"],
    ],
    read: ["背景色代表模型预测区域，分界处约为 p=0.5。", "验证 BCE 先降后升通常表示开始过拟合。", "类别不平衡时不要只看准确率，还要结合精确率、召回率和 F1。"],
    pitfalls: ["“逻辑回归”解决的是分类问题。", "概率不是确定性保证。", "在测试集上反复调 C 会造成测试集泄漏。"],
    glossary: [
      ["Sigmoid", "把分数转换为 0～1 概率的 S 形函数。"],
      ["决策边界", "模型从预测类别 0 切换到类别 1 的位置。"],
      ["正则化", "限制模型权重，降低过拟合风险。"],
      ["阈值", "把概率转换成类别的分界值。"],
    ],
  },
  knn: {
    question: "与新样本最相似的 K 个已知样本，大多数属于哪一类？",
    intuition: "KNN 不学习权重，而是保存训练数据。预测时才计算新点到所有训练样本的距离，让最近的 K 个邻居投票，因此它是“惰性学习”。",
    formula: "欧氏距离 d = √Σ(xᵢ−zᵢ)²　　预测 = K 个邻居的多数类别",
    formulaNote: "不同量纲会支配距离，所以真实任务通常必须标准化特征。当前二维教学数据的两个坐标使用相同尺度。",
    steps: [
      ["1. 保存训练集", "KNN 没有梯度训练阶段。"],
      ["2. 选择 K", "比较 K=1～15 的验证得分，而不是查看测试集。"],
      ["3. 计算距离", "用欧氏或曼哈顿距离寻找最近邻。"],
      ["4. 多数投票", "用邻居类别产生预测，最后只评估一次测试集。"],
    ],
    read: ["点击图表后的粗边点是查询样本，高亮点是参与投票的邻居。", "K 小时边界曲折、训练得分高；K 大时边界平滑。", "验证曲线最高点是当前数据上的推荐 K，不保证适合所有数据。"],
    pitfalls: ["KNN 的“训练”主要是存储数据，不应伪造损失函数。", "特征尺度不同会让距离失真。", "数据量很大时预测会变慢。"],
    glossary: [
      ["邻居", "特征空间中距离查询点最近的训练样本。"],
      ["欧氏距离", "空间中的直线距离。"],
      ["曼哈顿距离", "各维绝对差之和。"],
      ["惰性学习", "训练期少计算、预测期执行主要计算。"],
    ],
  },
  kmeans: {
    question: "在没有类别标签时，数据能自然分成哪些簇？",
    intuition: "先放置 K 个质心，每个样本归到最近质心，再把质心移动到所属样本的平均位置；重复直到几乎不再移动。",
    formula: "WCSS = Σₖ Σx∈Cₖ ||x − μₖ||²",
    formulaNote: "WCSS 也叫 inertia 或簇内平方和，是 K-Means 实际最小化的目标。它会随 K 增大而降低，因此不能只凭它选择 K，还应结合轮廓系数和业务解释。",
    steps: [
      ["1. 初始化质心", "使用随机种子从数据中选择初始位置。"],
      ["2. 分配样本", "每个样本归入最近质心的簇。"],
      ["3. 更新质心", "计算每个簇样本坐标的平均值。"],
      ["4. 检查收敛", "质心移动足够小或达到最大迭代次数时停止。"],
    ],
    read: ["拖动迭代滑块可以看到样本归属和质心逐轮变化。", "inertia 应逐轮下降并最终变平。", "轮廓系数接近 1 表示簇内紧密且簇间分离，接近 0 表示边界重叠。"],
    pitfalls: ["聚类编号 0、1、2 没有大小或语义顺序。", "不同初始化可能收敛到不同局部最优。", "K-Means 偏好近似球形、尺度相近的簇。"],
    glossary: [
      ["无监督学习", "训练数据没有人工提供的目标标签。"],
      ["质心", "一个簇内所有样本坐标的平均位置。"],
      ["收敛", "继续迭代时结果几乎不再变化。"],
      ["轮廓系数", "综合衡量簇内紧密与簇间分离。"],
    ],
  },
  decision_tree: {
    question: "怎样用一系列“如果……那么……”规则完成分类？",
    intuition: "决策树不断寻找能让子节点类别更纯的特征与阈值。每次分裂都缩小问题，直到达到深度、样本数限制或节点已经纯净。",
    formula: "Gini = 1 − Σpₖ²　　Information Gain = I(parent) − 加权 I(children)",
    formulaNote: "Gini 或信息熵衡量类别混杂程度。寻找分裂时比较所有候选阈值，选择加权不纯度下降最多的一个。",
    steps: [
      ["1. 枚举切分", "尝试 x₁、x₂ 上相邻值之间的阈值。"],
      ["2. 比较不纯度", "计算左右子节点的加权 Gini 或熵。"],
      ["3. 递归生长", "在子节点重复切分，构成规则树。"],
      ["4. 控制复杂度", "用验证曲线选择深度，最后在测试集评估。"],
    ],
    read: ["树节点展示规则、样本数和不纯度，叶节点展示最终类别。", "训练得分提高而验证得分下降说明树过深。", "背景决策区域越碎，模型复杂度通常越高。"],
    pitfalls: ["深树很容易记住噪声。", "一次小的数据变化可能生成不同的树。", "纯训练准确率不能证明模型优秀。"],
    glossary: [
      ["节点", "一个判断规则或最终预测。"],
      ["叶节点", "不再继续切分、直接输出类别的节点。"],
      ["不纯度", "节点内类别混杂的程度。"],
      ["最大深度", "限制树最多连续切分多少层。"],
    ],
  },
};

export function AlgorithmGuide({ algorithm }: { algorithm: Algorithm }) {
  const guide = guides[algorithm];
  return (
    <section className="algorithm-guide">
      <div className="section-head">
        <div>
          <small>CONCEPT GUIDE</small>
          <h2>从直觉到公式</h2>
        </div>
        <span>先理解每一步为什么存在</span>
      </div>
      <div className="guide-lead">
        <div>
          <small>它解决什么问题？</small>
          <h3>{guide.question}</h3>
          <p>{guide.intuition}</p>
        </div>
        <div className="formula-card">
          <code>{guide.formula}</code>
          <p>{guide.formulaNote}</p>
        </div>
      </div>
      <div className="guide-grid">
        <article>
          <h3>训练过程</h3>
          {guide.steps.map(([name, text]) => (
            <div key={name}>
              <b>{name}</b>
              <p>{text}</p>
            </div>
          ))}
        </article>
        <article>
          <h3>如何阅读本页结果</h3>
          <ul>
            {guide.read.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <h3>常见误区</h3>
          <ul className="warnings">
            {guide.pitfalls.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </div>
      <div className="glossary">
        <h3>初学者术语卡</h3>
        <div>
          {guide.glossary.map(([term, text]) => (
            <article key={term}>
              <b>{term}</b>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
