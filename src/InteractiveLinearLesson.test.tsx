import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fitInteractiveLine, InteractiveLinearLesson } from "./InteractiveLinearLesson";

describe("InteractiveLinearLesson", () => {
  it("recomputes the exact least-squares model", () => {
    const result = fitInteractiveLine([
      { x: 1, y: 3 },
      { x: 2, y: 5 },
      { x: 3, y: 7 },
    ]);
    expect(result.slope).toBeCloseTo(2);
    expect(result.intercept).toBeCloseTo(1);
    expect(result.r2).toBeCloseTo(1);
    expect(result.mse).toBeCloseTo(0);
  });

  it("switches conceptual layers", () => {
    render(<InteractiveLinearLesson />);
    fireEvent.click(screen.getByRole("tab", { name: "数据" }));
    expect(screen.getAllByText(/这里只有观测数据/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: "残差" }));
    expect(screen.getAllByText(/竖线连接真实值与预测值/).length).toBeGreaterThan(0);
  });
});
