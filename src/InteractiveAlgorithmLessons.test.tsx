import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { assignClusters, classifyKnn, InteractiveAlgorithmLesson, logisticThresholdSummary, treeSplitSummary } from "./InteractiveAlgorithmLessons";

describe("InteractiveAlgorithmLessons calculations", () => {
  it("changes logistic classification when the probability threshold changes", () => {
    const permissive = logisticThresholdSummary(0.2);
    const strict = logisticThresholdSummary(0.8);
    expect(permissive.cutoff).toBeLessThan(strict.cutoff);
    expect(permissive.predicted.filter(Boolean).length).toBeGreaterThan(strict.predicted.filter(Boolean).length);
  });

  it("performs real KNN voting", () => {
    const left = classifyKnn({ x: 2, y: 2 }, 3);
    const right = classifyKnn({ x: 8, y: 7 }, 3);
    expect(left.prediction).toBe(0);
    expect(right.prediction).toBe(1);
    expect(left.neighbors).toHaveLength(3);
  });

  it("assigns every K-Means sample and computes positive inertia", () => {
    const result = assignClusters([
      { x: 2, y: 8 },
      { x: 5, y: 2 },
      { x: 8, y: 7 },
    ]);
    expect(result.assignments).toHaveLength(15);
    expect(result.inertia).toBeGreaterThan(0);
  });

  it("recomputes decision-tree impurity for a moved split", () => {
    expect(treeSplitSummary(5).gini).not.toBeCloseTo(treeSplitSummary(8).gini);
  });
});

describe("InteractiveAlgorithmLesson UI", () => {
  it("updates the displayed logistic threshold", () => {
    render(<InteractiveAlgorithmLesson algorithm="logistic_regression" />);
    fireEvent.change(screen.getByRole("slider", { name: "逻辑回归决策阈值" }), { target: { value: "0.8" } });
    expect(screen.getByText("决策阈值 = 0.80")).toBeInTheDocument();
  });

  it("lets a learner change K before voting", () => {
    render(<InteractiveAlgorithmLesson algorithm="knn" />);
    fireEvent.click(screen.getByRole("button", { name: "K=3" }));
    expect(screen.getByRole("button", { name: "K=3" })).toHaveClass("active");
  });
});
