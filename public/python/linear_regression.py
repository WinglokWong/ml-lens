"""真实线性回归：训练/验证选 alpha，测试集只做最终评估，并输出调参图。"""
import argparse
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.base import clone
from sklearn.datasets import make_regression
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# 可调参数：网页运行时会通过命令行覆盖这些默认值。
RANDOM_STATE = 42       # 随机种子：相同参数可复现实验
N_SAMPLES = 600         # 样本数：越大越稳定，但训练稍慢
NOISE = 25.0            # 噪声：越大，数据越偏离理想直线
VALIDATION_RATIO = 0.2  # 验证集：只用于选择 alpha
TEST_RATIO = 0.2        # 测试集：只用于最终评估
TUNING_MAX = 10.0       # Ridge alpha 搜索上限：越大正则越强

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--samples", type=int, default=N_SAMPLES)
    p.add_argument("--seed", type=int, default=RANDOM_STATE)
    p.add_argument("--noise", type=float, default=NOISE)
    p.add_argument("--validation", type=float, default=VALIDATION_RATIO)
    p.add_argument("--test", type=float, default=TEST_RATIO)
    p.add_argument("--tuning-max", type=float, default=TUNING_MAX)
    p.add_argument("--plot", default="linear_regression.png")
    return p.parse_args()

def main(args):
    X, y = make_regression(n_samples=args.samples, n_features=5, noise=args.noise, random_state=args.seed)
    X_dev, X_test, y_dev, y_test = train_test_split(X, y, test_size=args.test, random_state=args.seed)
    val_share = args.validation / (1 - args.test)
    X_train, X_val, y_train, y_val = train_test_split(X_dev, y_dev, test_size=val_share, random_state=args.seed)
    print(f"数据划分 train={len(X_train)}, validation={len(X_val)}, test={len(X_test)}")

    candidates = [a for a in [0.0, 0.01, 0.1, 1.0, 10.0, 100.0] if a <= args.tuning_max]
    best_model, best_alpha, best_val_mse, scores = None, None, float("inf"), []
    for alpha in candidates:
        estimator = LinearRegression() if alpha == 0 else Ridge(alpha=alpha)
        model = make_pipeline(StandardScaler(), estimator).fit(X_train, y_train)
        val_mse = mean_squared_error(y_val, model.predict(X_val))
        scores.append(val_mse)
        print(f"validation alpha={alpha:>6}: MSE={val_mse:.3f}")
        if val_mse < best_val_mse:
            best_model, best_alpha, best_val_mse = model, alpha, val_mse

    # 选参完成后合并 train+validation 重训；此前从未读取 test 指标。
    final_model = clone(best_model).fit(np.vstack([X_train, X_val]), np.concatenate([y_train, y_val]))
    test_pred = final_model.predict(X_test)
    test_mse, test_r2 = mean_squared_error(y_test, test_pred), r2_score(y_test, test_pred)
    print(f"最佳 alpha={best_alpha}, validation MSE={best_val_mse:.3f}")
    print(f"最终 test MSE={test_mse:.3f}, R²={test_r2:.3f}")

    fig, axes = plt.subplots(1, 2, figsize=(10, 4))
    axes[0].plot(range(len(candidates)), scores, "o-", color="#e76945")
    axes[0].set_xticks(range(len(candidates)), [str(v) for v in candidates])
    axes[0].set(title="Validation selects alpha", xlabel="Ridge alpha", ylabel="Validation MSE")
    axes[1].scatter(y_test, test_pred, s=18, alpha=.65, color="#167a65")
    low, high = min(y_test.min(), test_pred.min()), max(y_test.max(), test_pred.max())
    axes[1].plot([low, high], [low, high], "--", color="#e76945")
    axes[1].set(title=f"Independent test · R²={test_r2:.3f}", xlabel="True y", ylabel="Predicted y")
    fig.tight_layout(); fig.savefig(args.plot, dpi=140); plt.close(fig)

if __name__ == "__main__":
    main(parse_args())
