import { useEffect, useRef } from "react";
import type { Point, TrainResult } from "./api";

const palette = ["#0d7c66", "#ee6842", "#5b5bd6", "#c28a20", "#a0448b", "#2a79a8"];

export function AlgorithmChart({ result, iteration, onPick }: { result?: TrainResult; iteration?: number; onPick?: (point: Point) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1,
      rect = canvas.getBoundingClientRect(),
      w = rect.width,
      h = rect.height,
      pad = 38;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.scale(ratio, ratio);
    ctx.fillStyle = "#f8faf7";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e1e7df";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const x = pad + ((w - pad * 2) * i) / 6,
        y = pad + ((h - pad * 2) * i) / 6;
      ctx.beginPath();
      ctx.moveTo(x, pad);
      ctx.lineTo(x, h - pad);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
    }
    if (!result?.points.length) {
      ctx.fillStyle = "#66736e";
      ctx.font = "14px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("生成数据或开始训练，结果会在这里出现", w / 2, h / 2);
      return;
    }
    const state = result.iterations?.[iteration ?? result.iterations.length - 1];
    const points = result.points.map((p, i) => (state ? { ...p, cluster: state.assignments[i] } : p));
    const all = [...points, ...(state?.centroids ?? result.centroids ?? []), result.line?.from, result.line?.to].filter(Boolean) as Point[];
    let minX = Math.min(...all.map((p) => p.x)),
      maxX = Math.max(...all.map((p) => p.x)),
      minY = Math.min(...all.map((p) => p.y)),
      maxY = Math.max(...all.map((p) => p.y));
    const dx = Math.max(1, maxX - minX) * 0.08,
      dy = Math.max(1, maxY - minY) * 0.08;
    minX -= dx;
    maxX += dx;
    minY -= dy;
    maxY += dy;
    const sx = (x: number) => pad + ((x - minX) / (maxX - minX)) * (w - pad * 2),
      sy = (y: number) => h - pad - ((y - minY) / (maxY - minY)) * (h - pad * 2);
    if (result.grid?.length)
      result.grid.forEach((p) => {
        ctx.fillStyle = p.predicted ? "rgba(238,104,66,.10)" : "rgba(13,124,102,.10)";
        ctx.fillRect(sx(p.x) - 8, sy(p.y) - 8, 16, 16);
      });
    points.forEach((p) => {
      const color =
        p.cluster !== undefined
          ? palette[p.cluster % palette.length]
          : p.label !== undefined
            ? palette[p.label]
            : p.set === "test"
              ? palette[1]
              : p.set === "validation"
                ? palette[2]
                : palette[0];
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), p.highlighted ? 6 : p.set === "query" ? 8 : p.set === "test" ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = p.set === "validation" ? 0.45 : p.highlighted ? 1 : 0.72;
      ctx.fill();
      if (p.set === "test" || p.set === "query") {
        ctx.strokeStyle = p.set === "query" ? "#111" : "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;
    const centroids = state?.centroids ?? result.centroids;
    centroids?.forEach((p, i) => {
      ctx.fillStyle = palette[i];
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(sx(p.x) - 8, sy(p.y) - 8, 16, 16);
      ctx.fill();
      ctx.stroke();
    });
    if (result.line) {
      ctx.strokeStyle = "#ee6842";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx(result.line.from.x), sy(result.line.from.y));
      ctx.lineTo(sx(result.line.to.x), sy(result.line.to.y));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.font = "11px system-ui";
    ctx.textAlign = "left";
    [
      ["训练集", palette[0]],
      ["验证集", palette[2]],
      ["测试集", palette[1]],
    ].forEach(([label, color], i) => {
      ctx.fillStyle = color;
      ctx.fillRect(pad + i * 72, 12, 9, 9);
      ctx.fillStyle = "#52615c";
      ctx.fillText(label, pad + 13 + i * 72, 21);
    });
    canvas.dataset.minX = String(minX);
    canvas.dataset.maxX = String(maxX);
    canvas.dataset.minY = String(minY);
    canvas.dataset.maxY = String(maxY);
  }, [result, iteration]);
  function pick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!onPick) return;
    const c = ref.current!;
    const r = c.getBoundingClientRect(),
      pad = 38,
      minX = Number(c.dataset.minX),
      maxX = Number(c.dataset.maxX),
      minY = Number(c.dataset.minY),
      maxY = Number(c.dataset.maxY);
    if (![minX, maxX, minY, maxY].every(Number.isFinite)) return;
    onPick({
      x: minX + ((e.clientX - r.left - pad) / (r.width - pad * 2)) * (maxX - minX),
      y: maxY - ((e.clientY - r.top - pad) / (r.height - pad * 2)) * (maxY - minY),
    });
  }
  return <canvas ref={ref} className="chart" onClick={pick} role="img" aria-label="机器学习算法交互式可视化图表" />;
}

export const RegressionChart = AlgorithmChart;
