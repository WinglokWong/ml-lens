import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { preparePythonScript, PythonScriptLab } from "./PythonScriptLab";

describe("PythonScriptLab", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("injects the current experiment seed and sample count", () => {
    const source = "RANDOM_STATE = 42\nN_SAMPLES = 600\nNOISE = 20.0\nVALIDATION_RATIO = 0.2\nTEST_RATIO = 0.2\nTUNING_MAX = 10\n";
    const prepared = preparePythonScript(source, { sampleCount: 250, seed: 17, noise: 30, validationRatio: 0.25, testRatio: 0.15, tuningMax: 7 });
    expect(prepared).toContain("RANDOM_STATE = 17\nN_SAMPLES = 250");
    expect(prepared).toContain("NOISE = 30.0");
    expect(prepared).toContain("TUNING_MAX = 7");
  });

  it("loads the matching runnable script", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, text: async () => "RANDOM_STATE = 42\nN_SAMPLES = 600\nprint('trained')" }));
    render(<PythonScriptLab algorithm="knn" params={{ sampleCount: 180, seed: 9, noise: 20, validationRatio: 0.2, testRatio: 0.2 }} />);
    expect(await screen.findByText(/RANDOM_STATE = 9/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "下载 .py" })).toBeEnabled();
    expect(fetch).toHaveBeenCalledWith("/python/knn.py");
  });

  it("runs the whitelisted backend script with adjusted parameters and renders its chart", async () => {
    const fetchMock = vi.fn().mockImplementation((path: string) => {
      if (path === "/python/linear_regression.py")
        return Promise.resolve({ ok: true, text: async () => "RANDOM_STATE = 42\nN_SAMPLES = 600\nNOISE = 20.0\nVALIDATION_RATIO = 0.2\nTEST_RATIO = 0.2\nTUNING_MAX = 10" });
      return Promise.resolve({
        ok: true,
        json: async () => ({ code: 0, message: "success", data: { log: "最终 test R²=0.9", chart: "data:image/png;base64,AA==", durationMs: 80, runtime: "CPython" } }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<PythonScriptLab algorithm="linear_regression" params={{ sampleCount: 150, seed: 42, noise: 20, validationRatio: 0.2, testRatio: 0.2 }} />);
    await screen.findByText(/RANDOM_STATE = 42/);
    fireEvent.change(screen.getByRole("slider", { name: "Python 噪声强度" }), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: /运行 Python/ }));
    await screen.findByRole("img", { name: /训练与调参结果图/ });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/v1/python/linear-regression/run", expect.objectContaining({ body: expect.stringContaining('"noise":30') })));
  });
});
