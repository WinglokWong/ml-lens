"""真实 K-Means：验证轮廓系数选择 K，测试集评估聚类质量，并输出调参图。"""
import argparse
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.cluster import KMeans
from sklearn.datasets import make_blobs
from sklearn.metrics import silhouette_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

# 可调参数：噪声会映射为簇的离散程度；验证集在 2..TUNING_MAX 中选择 K。
RANDOM_STATE = 42
N_SAMPLES = 600
NOISE = 20.0
VALIDATION_RATIO = 0.2
TEST_RATIO = 0.2
TUNING_MAX = 6

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--samples", type=int, default=N_SAMPLES)
    p.add_argument("--seed", type=int, default=RANDOM_STATE)
    p.add_argument("--noise", type=float, default=NOISE)
    p.add_argument("--validation", type=float, default=VALIDATION_RATIO)
    p.add_argument("--test", type=float, default=TEST_RATIO)
    p.add_argument("--tuning-max", type=float, default=TUNING_MAX)
    p.add_argument("--plot", default="kmeans.png")
    return p.parse_args()

def main(args):
    spread = .45 + args.noise / 25
    X, _ = make_blobs(n_samples=args.samples, centers=4, cluster_std=spread, random_state=args.seed)
    X_dev, X_test = train_test_split(X, test_size=args.test, random_state=args.seed)
    X_train, X_val = train_test_split(X_dev, test_size=args.validation / (1 - args.test), random_state=args.seed)
    scaler = StandardScaler().fit(X_train)  # 防止验证/测试数据泄漏到标准化参数
    train, val, test = scaler.transform(X_train), scaler.transform(X_val), scaler.transform(X_test)
    print(f"数据划分 train={len(train)}, validation={len(val)}, test={len(test)}；簇离散度={spread:.2f}")

    candidates = list(range(2, int(args.tuning_max) + 1)); scores = []
    best_k, best_score = None, -1.
    for k in candidates:
        model = KMeans(n_clusters=k, n_init=20, random_state=args.seed).fit(train)
        score = silhouette_score(val, model.predict(val)); scores.append(score)
        print(f"validation K={k}: Silhouette={score:.3f}")
        if score > best_score: best_k, best_score = k, score

    final_model = KMeans(n_clusters=best_k, n_init=20, random_state=args.seed).fit(np.vstack([train, val]))
    test_labels = final_model.predict(test)
    test_silhouette = silhouette_score(test, test_labels)
    test_inertia = np.square(final_model.transform(test).min(axis=1)).sum()
    print(f"最佳 K={best_k}, validation Silhouette={best_score:.3f}")
    print(f"最终 test Silhouette={test_silhouette:.3f}, Inertia={test_inertia:.3f}")

    fig, axes = plt.subplots(1, 2, figsize=(10, 4))
    axes[0].plot(candidates, scores, "o-", color="#e76945")
    axes[0].set(title="Validation selects K", xlabel="Clusters K", ylabel="Silhouette", xticks=candidates)
    axes[1].scatter(test[:, 0], test[:, 1], c=test_labels, cmap="viridis", s=18, alpha=.7)
    axes[1].scatter(final_model.cluster_centers_[:, 0], final_model.cluster_centers_[:, 1], c="#e76945", marker="X", s=120, edgecolor="white")
    axes[1].set(title=f"Independent test · Silhouette={test_silhouette:.3f}", xlabel="Scaled feature 1", ylabel="Scaled feature 2")
    fig.tight_layout(); fig.savefig(args.plot, dpi=140); plt.close(fig)

if __name__ == "__main__":
    main(parse_args())
