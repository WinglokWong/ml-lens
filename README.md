# ML Lens · 机器学习算法交互式可视化学习系统

可上线的 V1.0 教学平台：React + TypeScript 前端、Go API、PostgreSQL 数据库与 Nginx 网关。包含注册登录、学习仪表盘、线性回归、逻辑回归、K 近邻、K-Means、决策树、实验记录、学习中心、个人资料和管理员后台。

监督学习实验使用独立训练集、验证集和测试集；线性回归与逻辑回归展示逐轮训练/验证损失，KNN 展示 K 值验证曲线，决策树展示深度验证曲线，K-Means 展示真实簇内平方和收敛过程。五种算法均包含浏览器实时计算的核心交互课堂：拖动线性回归数据点、调整逻辑回归阈值、移动 KNN 查询点、拖动或迭代 K-Means 质心，以及调整决策树切分线。每页同时提供带参数注释的 scikit-learn Python 脚本，可直接在网页调整样本、种子、噪声、数据比例与算法参数，后端受控执行后返回训练日志和 Matplotlib 调参/测试图；源码和依赖也可复制或下载。每个算法页面还包含直觉、公式、训练步骤、读图方法、常见误区和术语解释。

## 一键部署

需要 Docker Desktop（含 Docker Compose）。

```bash
cp .env.example .env
# 修改 .env 中的数据库、JWT 与管理员密码
docker compose up --build -d
docker compose ps
```

打开 `http://localhost:8088`，健康检查为 `http://localhost:8088/api/health`。使用 `.env` 的 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 登录管理后台。

```bash
docker compose down       # 停止，保留数据库
docker compose down -v    # 删除服务和全部业务数据（不可恢复）
```

数据库仅使用 `users` 和 `experiments` 两张业务表。后端启动时执行幂等结构升级，因此首装和从首期版本升级均可直接启动。

## 本地开发

```bash
npm install
npm run dev
```

后端连接 PostgreSQL 后运行：

```bash
# 首次准备Python运行环境
/usr/bin/python3 -m venv .venv
source .venv/bin/activate
pip install -r public/python/requirements.txt

cd backend
go mod download
JWT_SECRET='development-secret-must-have-32-characters' \
DATABASE_URL='postgres://mluser:mlpassword@localhost:5432/mlvisual?sslmode=disable' \
ADMIN_USERNAME='admin' ADMIN_PASSWORD='change-this-admin-password' \
PYTHON_BIN='../.venv/bin/python' PYTHON_SCRIPT_DIR='../public/python' \
go run ./cmd/server
```

Vite 默认把 `/api` 代理到 `http://localhost:8080`。

## 验证

```bash
npm test
npm run build
cd backend
go test ./...
go vet ./...
```

上线前还应：

- 将 `APP_ENV=production`，只通过 HTTPS 访问（生产 Cookie 启用 Secure）。
- 用秘密管理服务注入密码和至少 32 字符的随机 `JWT_SECRET`，不要提交 `.env`。
- 在外部网关对登录与注册接口限流，并配置 PostgreSQL 定时备份。
- 将 Nginx 的 80 端口置于 TLS 负载均衡器之后，保留当前安全响应头。

## API 概览

所有响应统一为 `{ "code": 0, "message": "success", "data": ... }`：

- `/api/v1/auth/*`：注册、登录、退出
- `/api/v1/users/profile`：读取与更新资料
- `/api/v1/dashboard`：个人学习统计
- `/api/v1/ml/{algorithm}/generate|train`：五种算法的数据预览与训练
- `/api/v1/python/{algorithm}/run`：受控执行白名单 Python 脚本并返回日志与图表
- `/api/v1/experiments`：列表、详情、删除
- `/api/v1/admin/users`、`/api/v1/admin/stats`：管理员功能
