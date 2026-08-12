export type Algorithm = "linear_regression" | "logistic_regression" | "knn" | "kmeans" | "decision_tree";
export type User = {
  id: number;
  username: string;
  nickname: string;
  role: "user" | "admin";
  enabled: boolean;
  createdAt?: string;
};
export type Point = {
  x: number;
  y: number;
  set?: "train" | "validation" | "test" | "query";
  label?: number;
  cluster?: number;
  predicted?: number;
  highlighted?: boolean;
};
export type TreeNode = {
  feature?: string;
  threshold?: number;
  samples: number;
  impurity: number;
  prediction: number;
  leaf: boolean;
  left?: TreeNode;
  right?: TreeNode;
};
export type Iteration = {
  iteration: number;
  centroids: Point[];
  movement: number;
  inertia: number;
  assignments: number[];
};
export type EpochMetric = {
  epoch: number;
  trainLoss: number;
  validationLoss?: number;
  trainScore?: number;
  validationScore?: number;
};
export type TuningPoint = {
  parameter: number;
  trainingScore: number;
  validationScore: number;
};
export type TrainResult = {
  algorithm: Algorithm;
  points: Point[];
  grid?: Point[];
  line?: { slope: number; intercept: number; from: Point; to: Point };
  centroids?: Point[];
  iterations?: Iteration[];
  tree?: TreeNode;
  metrics?: Record<string, number>;
  history?: EpochMetric[];
  tuning?: TuningPoint[];
  splits: { train: number; validation: number; test: number };
  details?: Record<string, unknown>;
  experimentId?: number;
};
export type Params = {
  sampleCount: number;
  noise: number;
  validationRatio: number;
  testRatio: number;
  seed: number;
  k?: number;
  distance?: string;
  c?: number;
  maxIterations?: number;
  centers?: number;
  spread?: number;
  maxDepth?: number;
  criterion?: string;
  minSamplesSplit?: number;
  queryPoint?: Point;
  name?: string;
  remark?: string;
};
export type Experiment = {
  id: number;
  name: string;
  algorithm: Algorithm;
  algorithmName: string;
  sampleCount: number;
  parameters: Params;
  metrics: Record<string, number>;
  result?: TrainResult;
  remark: string;
  createdAt: string;
};
export type PythonRunResult = {
  log: string;
  chart: string;
  durationMs: number;
  runtime: string;
};
type Envelope<T> = { code: number; message: string; data: T };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  let body: Envelope<T>;
  try {
    body = (await response.json()) as Envelope<T>;
  } catch {
    throw new Error("服务响应格式异常");
  }
  if (!response.ok || body.code !== 0) throw new Error(body.message || "请求失败");
  return body.data;
}
const slug = (algorithm: Algorithm) => algorithm.replaceAll("_", "-");
export const api = {
  me: () => request<User>("/api/me"),
  register: (input: { username: string; nickname: string; password: string }) =>
    request<User>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  login: (input: { username: string; password: string; remember: boolean }) =>
    request<User>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  logout: () => request<null>("/api/v1/auth/logout", { method: "POST" }),
  updateProfile: (input: { nickname: string; currentPassword?: string; newPassword?: string }) =>
    request<User>("/api/v1/users/profile", {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  generate: (algorithm: Algorithm, input: Params) =>
    request<TrainResult>(`/api/v1/ml/${slug(algorithm)}/generate`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  train: (algorithm: Algorithm, input: Params) =>
    request<TrainResult>(`/api/v1/ml/${slug(algorithm)}/train`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  runPython: (algorithm: Algorithm, input: { sampleCount: number; seed: number; noise: number; validationRatio: number; testRatio: number; tuningMax: number }) =>
    request<PythonRunResult>(`/api/v1/python/${slug(algorithm)}/run`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  dashboard: () =>
    request<{
      totalExperiments: number;
      algorithmsUsed: number;
      weekExperiments: number;
      progress: Record<string, number>;
    }>("/api/v1/dashboard"),
  experiments: () => request<Experiment[]>("/api/v1/experiments"),
  experiment: (id: number) => request<Experiment>(`/api/v1/experiments/${id}`),
  deleteExperiment: (id: number) =>
    request<{ deleted: boolean }>(`/api/v1/experiments/${id}`, {
      method: "DELETE",
    }),
  adminUsers: () => request<(User & { experimentCount: number })[]>("/api/v1/admin/users"),
  updateUser: (id: number, input: { enabled?: boolean; role?: string }) =>
    request<{ updated: boolean }>(`/api/v1/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  adminStats: () =>
    request<{
      users: number;
      experiments: number;
      activeUsers: number;
      distribution: Record<string, number>;
    }>("/api/v1/admin/stats"),
};
