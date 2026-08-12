"""真实决策树：验证集选择最大深度，测试集最终评估，并输出树结构图。"""
import argparse
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.base import clone
from sklearn.datasets import make_classification
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier, plot_tree

# 可调参数：深度上限越大模型越复杂，也越容易过拟合。
RANDOM_STATE = 42
N_SAMPLES = 600
NOISE = 20.0
VALIDATION_RATIO = 0.2
TEST_RATIO = 0.2
TUNING_MAX = 10

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--samples", type=int, default=N_SAMPLES)
    p.add_argument("--seed", type=int, default=RANDOM_STATE)
    p.add_argument("--noise", type=float, default=NOISE)
    p.add_argument("--validation", type=float, default=VALIDATION_RATIO)
    p.add_argument("--test", type=float, default=TEST_RATIO)
    p.add_argument("--tuning-max", type=float, default=TUNING_MAX)
    p.add_argument("--plot", default="decision_tree.png")
    return p.parse_args()

def main(args):
    flip = min(.25, args.noise / 200)
    X, y = make_classification(n_samples=args.samples, n_features=6, n_informative=4, class_sep=1., flip_y=flip, random_state=args.seed)
    X_dev, X_test, y_dev, y_test = train_test_split(X, y, test_size=args.test, stratify=y, random_state=args.seed)
    X_train, X_val, y_train, y_val = train_test_split(X_dev, y_dev, test_size=args.validation / (1 - args.test), stratify=y_dev, random_state=args.seed)
    print(f"数据划分 train={len(X_train)}, validation={len(X_val)}, test={len(X_test)}；标签噪声={flip:.1%}")

    candidates = list(range(1, int(args.tuning_max) + 1)); scores = []
    best_model, best_depth, best_score = None, None, -1.
    for depth in candidates:
        model = DecisionTreeClassifier(max_depth=depth, min_samples_leaf=3, random_state=args.seed).fit(X_train, y_train)
        score = accuracy_score(y_val, model.predict(X_val)); scores.append(score)
        print(f"validation depth={depth:>2}: Accuracy={score:.3f}")
        if score > best_score: best_model, best_depth, best_score = model, depth, score

    final_model = clone(best_model).fit(np.vstack([X_train, X_val]), np.concatenate([y_train, y_val]))
    accuracy = accuracy_score(y_test, final_model.predict(X_test))
    print(f"最佳 depth={best_depth}, validation Accuracy={best_score:.3f}")
    print(f"最终 test Accuracy={accuracy:.3f}")

    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
    axes[0].plot(candidates, scores, "o-", color="#e76945")
    axes[0].set(title="Validation selects depth", xlabel="Maximum depth", ylabel="Validation accuracy", ylim=(0, 1.02), xticks=candidates)
    plot_tree(final_model, max_depth=2, filled=True, rounded=True, fontsize=7, ax=axes[1])
    axes[1].set_title(f"Final tree (first 3 levels) · Test={accuracy:.3f}")
    fig.tight_layout(); fig.savefig(args.plot, dpi=140); plt.close(fig)

if __name__ == "__main__":
    main(parse_args())
