"""真实逻辑回归：验证集选择 C，测试集报告分类指标，并输出调参图。"""
import argparse
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.base import clone
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# 可调参数：噪声会转换为标签翻转比例；C 越大，正则化越弱。
RANDOM_STATE = 42
N_SAMPLES = 600
NOISE = 20.0
VALIDATION_RATIO = 0.2
TEST_RATIO = 0.2
TUNING_MAX = 10.0

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--samples", type=int, default=N_SAMPLES)
    p.add_argument("--seed", type=int, default=RANDOM_STATE)
    p.add_argument("--noise", type=float, default=NOISE)
    p.add_argument("--validation", type=float, default=VALIDATION_RATIO)
    p.add_argument("--test", type=float, default=TEST_RATIO)
    p.add_argument("--tuning-max", type=float, default=TUNING_MAX)
    p.add_argument("--plot", default="logistic_regression.png")
    return p.parse_args()

def main(args):
    flip = min(.25, args.noise / 200)
    X, y = make_classification(n_samples=args.samples, n_features=8, n_informative=5, class_sep=1.1, flip_y=flip, random_state=args.seed)
    X_dev, X_test, y_dev, y_test = train_test_split(X, y, test_size=args.test, stratify=y, random_state=args.seed)
    X_train, X_val, y_train, y_val = train_test_split(X_dev, y_dev, test_size=args.validation / (1 - args.test), stratify=y_dev, random_state=args.seed)
    print(f"数据划分 train={len(X_train)}, validation={len(X_val)}, test={len(X_test)}；标签噪声={flip:.1%}")

    candidates = [c for c in [.01, .1, 1., 10., 100.] if c <= args.tuning_max]
    best_model, best_c, best_score, scores = None, None, -1., []
    for c in candidates:
        model = make_pipeline(StandardScaler(), LogisticRegression(C=c, max_iter=1000, random_state=args.seed)).fit(X_train, y_train)
        score = f1_score(y_val, model.predict(X_val)); scores.append(score)
        print(f"validation C={c:>6}: F1={score:.3f}")
        if score > best_score: best_model, best_c, best_score = model, c, score

    final_model = clone(best_model).fit(np.vstack([X_train, X_val]), np.concatenate([y_train, y_val]))
    test_pred, test_prob = final_model.predict(X_test), final_model.predict_proba(X_test)[:, 1]
    accuracy, f1, auc = accuracy_score(y_test, test_pred), f1_score(y_test, test_pred), roc_auc_score(y_test, test_prob)
    print(f"最佳 C={best_c}, validation F1={best_score:.3f}")
    print(f"最终 test Accuracy={accuracy:.3f}, F1={f1:.3f}, AUC={auc:.3f}")

    fig, axes = plt.subplots(1, 2, figsize=(10, 4))
    axes[0].semilogx(candidates, scores, "o-", color="#e76945")
    axes[0].set(title="Validation selects C", xlabel="Regularization C", ylabel="Validation F1", ylim=(0, 1.02))
    matrix = confusion_matrix(y_test, test_pred)
    axes[1].imshow(matrix, cmap="Greens")
    for i in range(2):
        for j in range(2): axes[1].text(j, i, matrix[i, j], ha="center", va="center", fontsize=14)
    axes[1].set(title=f"Independent test · AUC={auc:.3f}", xlabel="Predicted", ylabel="True", xticks=[0, 1], yticks=[0, 1])
    fig.tight_layout(); fig.savefig(args.plot, dpi=140); plt.close(fig)

if __name__ == "__main__":
    main(parse_args())
