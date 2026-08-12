package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	_ "github.com/jackc/pgx/v5/stdlib"
	"golang.org/x/crypto/bcrypt"
)

const schema = `
CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY, username VARCHAR(40) NOT NULL UNIQUE,
 nickname VARCHAR(60) NOT NULL, password_hash TEXT NOT NULL,
 role VARCHAR(16) NOT NULL DEFAULT 'user', enabled BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS experiments (
 id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 algorithm VARCHAR(32) NOT NULL, experiment_name VARCHAR(100) NOT NULL DEFAULT '',
 sample_count INTEGER, parameters JSONB NOT NULL DEFAULT '{}', metrics JSONB NOT NULL DEFAULT '{}',
 result_data JSONB NOT NULL DEFAULT '{}', remark VARCHAR(500) NOT NULL DEFAULT '',
 noise DOUBLE PRECISION, test_ratio DOUBLE PRECISION, seed BIGINT,
 slope DOUBLE PRECISION, intercept DOUBLE PRECISION, mse DOUBLE PRECISION, rmse DOUBLE PRECISION, r2 DOUBLE PRECISION,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS experiment_name VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS parameters JSONB NOT NULL DEFAULT '{}';
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS metrics JSONB NOT NULL DEFAULT '{}';
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS result_data JSONB NOT NULL DEFAULT '{}';
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS remark VARCHAR(500) NOT NULL DEFAULT '';
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS noise DOUBLE PRECISION;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS test_ratio DOUBLE PRECISION;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS seed BIGINT;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS slope DOUBLE PRECISION;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS intercept DOUBLE PRECISION;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS mse DOUBLE PRECISION;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS rmse DOUBLE PRECISION;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS r2 DOUBLE PRECISION;
ALTER TABLE experiments ALTER COLUMN sample_count DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN noise DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN test_ratio DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN seed DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN slope DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN intercept DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN mse DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN rmse DROP NOT NULL;
ALTER TABLE experiments ALTER COLUMN r2 DROP NOT NULL;
CREATE INDEX IF NOT EXISTS experiments_user_created_idx ON experiments(user_id, created_at DESC);`

type App struct {
	DB            *sql.DB
	Secret        []byte
	SecureCookie  bool
	Logger        *slog.Logger
	PythonBin     string
	PythonScripts string
}
type envelope struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data"`
}
type user struct {
	ID        int64     `json:"id"`
	Username  string    `json:"username"`
	Nickname  string    `json:"nickname"`
	Role      string    `json:"role"`
	Enabled   bool      `json:"enabled"`
	CreatedAt time.Time `json:"createdAt,omitempty"`
}
type claims struct {
	UserID int64 `json:"uid"`
	jwt.RegisteredClaims
}
type experiment struct {
	ID            int64              `json:"id"`
	Name          string             `json:"name"`
	Algorithm     string             `json:"algorithm"`
	AlgorithmName string             `json:"algorithmName"`
	SampleCount   int                `json:"sampleCount"`
	Parameters    map[string]any     `json:"parameters"`
	Metrics       map[string]float64 `json:"metrics"`
	Result        *TrainResult       `json:"result,omitempty"`
	Remark        string             `json:"remark"`
	CreatedAt     time.Time          `json:"createdAt"`
}

func Open(databaseURL string) (*sql.DB, error) {
	db, err := sql.Open("pgx", databaseURL)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err = db.PingContext(ctx); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}
func Migrate(db *sql.DB) error { _, err := db.Exec(schema); return err }
func BootstrapAdmin(db *sql.DB, username, password string) error {
	username = strings.ToLower(strings.TrimSpace(username))
	if username == "" && password == "" {
		return nil
	}
	if len(username) < 3 || len(password) < 8 {
		return errors.New("ADMIN_USERNAME 至少 3 位且 ADMIN_PASSWORD 至少 8 位")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	_, err = db.Exec(`INSERT INTO users(username,nickname,password_hash,role) VALUES($1,'系统管理员',$2,'admin') ON CONFLICT(username) DO UPDATE SET role='admin',enabled=TRUE,password_hash=EXCLUDED.password_hash`, username, string(hash))
	return err
}

func (a *App) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, _ *http.Request) { a.ok(w, map[string]string{"status": "ok"}) })
	for _, prefix := range []string{"/api/auth", "/api/v1/auth"} {
		mux.HandleFunc("POST "+prefix+"/register", a.register)
		mux.HandleFunc("POST "+prefix+"/login", a.login)
		mux.HandleFunc("POST "+prefix+"/logout", a.logout)
	}
	mux.HandleFunc("GET /api/me", a.requireUser(a.me))
	mux.HandleFunc("GET /api/v1/users/profile", a.requireUser(a.me))
	mux.HandleFunc("PUT /api/v1/users/profile", a.requireUser(a.updateProfile))
	mux.HandleFunc("GET /api/v1/dashboard", a.requireUser(a.dashboard))
	mux.HandleFunc("POST /api/regression/train", a.requireUser(a.legacyTrain))
	mux.HandleFunc("POST /api/v1/ml/{algorithm}/generate", a.requireUser(a.generate))
	mux.HandleFunc("POST /api/v1/ml/{algorithm}/train", a.requireUser(a.train))
	mux.HandleFunc("POST /api/v1/python/{algorithm}/run", a.requireUser(a.runPython))
	mux.HandleFunc("GET /api/experiments", a.requireUser(a.experiments))
	mux.HandleFunc("GET /api/v1/experiments", a.requireUser(a.experiments))
	mux.HandleFunc("GET /api/v1/experiments/{id}", a.requireUser(a.experimentDetail))
	mux.HandleFunc("DELETE /api/v1/experiments/{id}", a.requireUser(a.deleteExperiment))
	mux.HandleFunc("GET /api/v1/admin/users", a.requireAdmin(a.adminUsers))
	mux.HandleFunc("PATCH /api/v1/admin/users/{id}", a.requireAdmin(a.adminUpdateUser))
	mux.HandleFunc("GET /api/v1/admin/stats", a.requireAdmin(a.adminStats))
	return a.recoverAndLog(mux)
}

func (a *App) register(w http.ResponseWriter, r *http.Request) {
	var in struct{ Username, Nickname, Password string }
	if !a.decode(w, r, &in) {
		return
	}
	in.Username = strings.ToLower(strings.TrimSpace(in.Username))
	in.Nickname = strings.TrimSpace(in.Nickname)
	if len(in.Username) < 3 || len(in.Username) > 40 || len(in.Nickname) < 1 || len(in.Nickname) > 60 || len(in.Password) < 6 || len(in.Password) > 72 {
		a.fail(w, 400, 40001, "用户名 3-40 位、昵称必填、密码 6-72 位")
		return
	}
	for _, c := range in.Username {
		if !(c == '_' || c == '-' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9') {
			a.fail(w, 400, 40001, "用户名只能包含小写字母、数字、下划线或连字符")
			return
		}
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		a.internal(w, err)
		return
	}
	u := user{Username: in.Username, Nickname: in.Nickname, Role: "user", Enabled: true}
	err = a.DB.QueryRowContext(r.Context(), `INSERT INTO users(username,nickname,password_hash) VALUES($1,$2,$3) RETURNING id,created_at`, in.Username, in.Nickname, string(hash)).Scan(&u.ID, &u.CreatedAt)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unique") {
			a.fail(w, 409, 40901, "用户名已存在")
			return
		}
		a.internal(w, err)
		return
	}
	a.setSession(w, u.ID, true)
	a.ok(w, u)
}

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username, Password string
		Remember           bool
	}
	if !a.decode(w, r, &in) {
		return
	}
	var u user
	var hash string
	err := a.DB.QueryRowContext(r.Context(), `SELECT id,username,nickname,password_hash,role,enabled,created_at FROM users WHERE username=$1`, strings.ToLower(strings.TrimSpace(in.Username))).Scan(&u.ID, &u.Username, &u.Nickname, &hash, &u.Role, &u.Enabled, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) || err == nil && bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password)) != nil {
		a.fail(w, 401, 40102, "用户名或密码错误")
		return
	}
	if err != nil {
		a.internal(w, err)
		return
	}
	if !u.Enabled {
		a.fail(w, 403, 40301, "账户已被停用")
		return
	}
	a.setSession(w, u.ID, in.Remember)
	a.ok(w, u)
}
func (a *App) logout(w http.ResponseWriter, _ *http.Request) {
	http.SetCookie(w, &http.Cookie{Name: "ml_session", Value: "", Path: "/", MaxAge: -1, HttpOnly: true, Secure: a.SecureCookie, SameSite: http.SameSiteStrictMode})
	a.ok(w, nil)
}
func (a *App) me(w http.ResponseWriter, r *http.Request, uid int64) {
	u, err := a.getUser(r.Context(), uid)
	if err != nil {
		a.fail(w, 401, 40101, "登录已失效")
		return
	}
	a.ok(w, u)
}
func (a *App) getUser(ctx context.Context, uid int64) (user, error) {
	var u user
	err := a.DB.QueryRowContext(ctx, `SELECT id,username,nickname,role,enabled,created_at FROM users WHERE id=$1 AND enabled`, uid).Scan(&u.ID, &u.Username, &u.Nickname, &u.Role, &u.Enabled, &u.CreatedAt)
	return u, err
}
func (a *App) updateProfile(w http.ResponseWriter, r *http.Request, uid int64) {
	var in struct{ Nickname, CurrentPassword, NewPassword string }
	if !a.decode(w, r, &in) {
		return
	}
	in.Nickname = strings.TrimSpace(in.Nickname)
	if len(in.Nickname) < 1 || len(in.Nickname) > 60 {
		a.fail(w, 400, 40001, "昵称须为 1-60 位")
		return
	}
	if in.NewPassword != "" {
		if len(in.NewPassword) < 6 || len(in.NewPassword) > 72 {
			a.fail(w, 400, 40001, "新密码须为 6-72 位")
			return
		}
		var hash string
		if err := a.DB.QueryRowContext(r.Context(), `SELECT password_hash FROM users WHERE id=$1`, uid).Scan(&hash); err != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.CurrentPassword)) != nil {
			a.fail(w, 400, 40002, "当前密码错误")
			return
		}
		next, _ := bcrypt.GenerateFromPassword([]byte(in.NewPassword), bcrypt.DefaultCost)
		if _, err := a.DB.ExecContext(r.Context(), `UPDATE users SET nickname=$1,password_hash=$2 WHERE id=$3`, in.Nickname, string(next), uid); err != nil {
			a.internal(w, err)
			return
		}
	} else if _, err := a.DB.ExecContext(r.Context(), `UPDATE users SET nickname=$1 WHERE id=$2`, in.Nickname, uid); err != nil {
		a.internal(w, err)
		return
	}
	a.me(w, r, uid)
}

func normalizeAlgorithm(value string) string { return strings.ReplaceAll(value, "-", "_") }
func (a *App) generate(w http.ResponseWriter, r *http.Request, _ int64) {
	var in TrainInput
	if !a.decode(w, r, &in) {
		return
	}
	in.Preview = true
	result, err := TrainAlgorithm(normalizeAlgorithm(r.PathValue("algorithm")), in)
	if err != nil {
		a.fail(w, 400, 40001, err.Error())
		return
	}
	a.ok(w, result)
}
func (a *App) legacyTrain(w http.ResponseWriter, r *http.Request, uid int64) {
	a.trainAlgorithm(w, r, uid, LinearRegression)
}
func (a *App) train(w http.ResponseWriter, r *http.Request, uid int64) {
	a.trainAlgorithm(w, r, uid, normalizeAlgorithm(r.PathValue("algorithm")))
}
func (a *App) trainAlgorithm(w http.ResponseWriter, r *http.Request, uid int64, algorithm string) {
	var raw struct {
		TrainInput
		Name   string `json:"name"`
		Remark string `json:"remark"`
	}
	if !a.decode(w, r, &raw) {
		return
	}
	result, err := TrainAlgorithm(algorithm, raw.TrainInput)
	if err != nil {
		a.fail(w, 400, 40001, err.Error())
		return
	}
	if len(raw.Name) > 100 || len(raw.Remark) > 500 {
		a.fail(w, 400, 40001, "实验名称或备注过长")
		return
	}
	if strings.TrimSpace(raw.Name) == "" {
		raw.Name = algorithmNames[algorithm] + "实验"
	}
	params, _ := json.Marshal(raw.TrainInput)
	metrics, _ := json.Marshal(result.Metrics)
	data, _ := json.Marshal(result)
	err = a.DB.QueryRowContext(r.Context(), `INSERT INTO experiments(user_id,algorithm,experiment_name,sample_count,parameters,metrics,result_data,remark) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, uid, algorithm, raw.Name, raw.SampleCount, params, metrics, data, raw.Remark).Scan(&result.ExperimentID)
	if err != nil {
		a.internal(w, err)
		return
	}
	a.ok(w, result)
}

func (a *App) experiments(w http.ResponseWriter, r *http.Request, uid int64) {
	rows, err := a.DB.QueryContext(r.Context(), `SELECT id,experiment_name,algorithm,COALESCE(sample_count,0),parameters,metrics,remark,created_at FROM experiments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`, uid)
	if err != nil {
		a.internal(w, err)
		return
	}
	defer rows.Close()
	items := make([]experiment, 0)
	for rows.Next() {
		var e experiment
		var p, m []byte
		if err := rows.Scan(&e.ID, &e.Name, &e.Algorithm, &e.SampleCount, &p, &m, &e.Remark, &e.CreatedAt); err != nil {
			a.internal(w, err)
			return
		}
		e.AlgorithmName = algorithmNames[e.Algorithm]
		_ = json.Unmarshal(p, &e.Parameters)
		_ = json.Unmarshal(m, &e.Metrics)
		items = append(items, e)
	}
	a.ok(w, items)
}
func (a *App) experimentDetail(w http.ResponseWriter, r *http.Request, uid int64) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var e experiment
	var p, m, data []byte
	err := a.DB.QueryRowContext(r.Context(), `SELECT id,experiment_name,algorithm,COALESCE(sample_count,0),parameters,metrics,result_data,remark,created_at FROM experiments WHERE id=$1 AND user_id=$2`, id, uid).Scan(&e.ID, &e.Name, &e.Algorithm, &e.SampleCount, &p, &m, &data, &e.Remark, &e.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		a.fail(w, 404, 40401, "实验不存在")
		return
	}
	if err != nil {
		a.internal(w, err)
		return
	}
	e.AlgorithmName = algorithmNames[e.Algorithm]
	_ = json.Unmarshal(p, &e.Parameters)
	_ = json.Unmarshal(m, &e.Metrics)
	_ = json.Unmarshal(data, &e.Result)
	a.ok(w, e)
}
func (a *App) deleteExperiment(w http.ResponseWriter, r *http.Request, uid int64) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	result, err := a.DB.ExecContext(r.Context(), `DELETE FROM experiments WHERE id=$1 AND user_id=$2`, id, uid)
	if err != nil {
		a.internal(w, err)
		return
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		a.fail(w, 404, 40401, "实验不存在")
		return
	}
	a.ok(w, map[string]bool{"deleted": true})
}
func pathID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id < 1 {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(400)
		_ = json.NewEncoder(w).Encode(envelope{40001, "无效的 ID", nil})
		return 0, false
	}
	return id, true
}

func (a *App) dashboard(w http.ResponseWriter, r *http.Request, uid int64) {
	var total, algorithms, week int
	err := a.DB.QueryRowContext(r.Context(), `SELECT COUNT(*),COUNT(DISTINCT algorithm),COUNT(*) FILTER(WHERE created_at>=NOW()-INTERVAL '7 days') FROM experiments WHERE user_id=$1`, uid).Scan(&total, &algorithms, &week)
	if err != nil {
		a.internal(w, err)
		return
	}
	rows, err := a.DB.QueryContext(r.Context(), `SELECT algorithm,COUNT(*) FROM experiments WHERE user_id=$1 GROUP BY algorithm`, uid)
	if err != nil {
		a.internal(w, err)
		return
	}
	defer rows.Close()
	progress := map[string]int{}
	for rows.Next() {
		var key string
		var count int
		_ = rows.Scan(&key, &count)
		progress[key] = min(100, 20+count*20)
	}
	a.ok(w, map[string]any{"totalExperiments": total, "algorithmsUsed": algorithms, "weekExperiments": week, "progress": progress})
}

func (a *App) adminUsers(w http.ResponseWriter, r *http.Request, _ int64) {
	rows, err := a.DB.QueryContext(r.Context(), `SELECT u.id,u.username,u.nickname,u.role,u.enabled,u.created_at,COUNT(e.id) FROM users u LEFT JOIN experiments e ON e.user_id=u.id GROUP BY u.id ORDER BY u.created_at DESC`)
	if err != nil {
		a.internal(w, err)
		return
	}
	defer rows.Close()
	items := make([]map[string]any, 0)
	for rows.Next() {
		var u user
		var count int
		if err := rows.Scan(&u.ID, &u.Username, &u.Nickname, &u.Role, &u.Enabled, &u.CreatedAt, &count); err != nil {
			a.internal(w, err)
			return
		}
		items = append(items, map[string]any{"id": u.ID, "username": u.Username, "nickname": u.Nickname, "role": u.Role, "enabled": u.Enabled, "createdAt": u.CreatedAt, "experimentCount": count})
	}
	a.ok(w, items)
}
func (a *App) adminUpdateUser(w http.ResponseWriter, r *http.Request, adminID int64) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in struct {
		Enabled *bool  `json:"enabled"`
		Role    string `json:"role"`
	}
	if !a.decode(w, r, &in) {
		return
	}
	if id == adminID && in.Enabled != nil && !*in.Enabled {
		a.fail(w, 400, 40003, "不能停用当前管理员")
		return
	}
	if in.Role != "" && in.Role != "user" && in.Role != "admin" {
		a.fail(w, 400, 40001, "角色无效")
		return
	}
	result, err := a.DB.ExecContext(r.Context(), `UPDATE users SET enabled=COALESCE($1,enabled),role=COALESCE(NULLIF($2,''),role) WHERE id=$3`, in.Enabled, in.Role, id)
	if err != nil {
		a.internal(w, err)
		return
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		a.fail(w, 404, 40402, "用户不存在")
		return
	}
	a.ok(w, map[string]bool{"updated": true})
}
func (a *App) adminStats(w http.ResponseWriter, r *http.Request, _ int64) {
	var users, experiments, active int
	err := a.DB.QueryRowContext(r.Context(), `SELECT (SELECT COUNT(*) FROM users),(SELECT COUNT(*) FROM experiments),(SELECT COUNT(DISTINCT user_id) FROM experiments WHERE created_at>=NOW()-INTERVAL '7 days')`).Scan(&users, &experiments, &active)
	if err != nil {
		a.internal(w, err)
		return
	}
	rows, err := a.DB.QueryContext(r.Context(), `SELECT algorithm,COUNT(*) FROM experiments GROUP BY algorithm ORDER BY COUNT(*) DESC`)
	if err != nil {
		a.internal(w, err)
		return
	}
	defer rows.Close()
	distribution := map[string]int{}
	for rows.Next() {
		var key string
		var count int
		_ = rows.Scan(&key, &count)
		distribution[key] = count
	}
	a.ok(w, map[string]any{"users": users, "experiments": experiments, "activeUsers": active, "distribution": distribution})
}

func (a *App) requireUser(next func(http.ResponseWriter, *http.Request, int64)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie("ml_session")
		if err != nil {
			a.fail(w, 401, 40101, "请先登录")
			return
		}
		parsed, err := jwt.ParseWithClaims(cookie.Value, &claims{}, func(t *jwt.Token) (any, error) {
			if t.Method.Alg() != jwt.SigningMethodHS256.Alg() {
				return nil, fmt.Errorf("unexpected algorithm")
			}
			return a.Secret, nil
		})
		if err != nil || !parsed.Valid {
			a.fail(w, 401, 40101, "登录已失效")
			return
		}
		c, ok := parsed.Claims.(*claims)
		if !ok {
			a.fail(w, 401, 40101, "登录已失效")
			return
		}
		if _, err := a.getUser(r.Context(), c.UserID); err != nil {
			a.fail(w, 401, 40101, "登录已失效")
			return
		}
		next(w, r, c.UserID)
	}
}
func (a *App) requireAdmin(next func(http.ResponseWriter, *http.Request, int64)) http.HandlerFunc {
	return a.requireUser(func(w http.ResponseWriter, r *http.Request, uid int64) {
		u, err := a.getUser(r.Context(), uid)
		if err != nil || u.Role != "admin" {
			a.fail(w, 403, 40302, "需要管理员权限")
			return
		}
		next(w, r, uid)
	})
}
func (a *App) setSession(w http.ResponseWriter, uid int64, remember bool) {
	duration := 12 * time.Hour
	maxAge := 0
	if remember {
		duration = 30 * 24 * time.Hour
		maxAge = int(duration.Seconds())
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims{UserID: uid, RegisteredClaims: jwt.RegisteredClaims{ExpiresAt: jwt.NewNumericDate(time.Now().Add(duration)), IssuedAt: jwt.NewNumericDate(time.Now())}})
	value, _ := token.SignedString(a.Secret)
	http.SetCookie(w, &http.Cookie{Name: "ml_session", Value: value, Path: "/", MaxAge: maxAge, HttpOnly: true, Secure: a.SecureCookie, SameSite: http.SameSiteStrictMode})
}
func (a *App) decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		a.fail(w, 400, 40001, "请求参数格式错误")
		return false
	}
	return true
}
func (a *App) ok(w http.ResponseWriter, data any) { a.write(w, 200, envelope{0, "success", data}) }
func (a *App) fail(w http.ResponseWriter, status, code int, message string) {
	a.write(w, status, envelope{code, message, nil})
}
func (a *App) internal(w http.ResponseWriter, err error) {
	a.Logger.Error("request failed", "error", err)
	a.fail(w, 500, 50001, "服务器内部错误")
}
func (a *App) write(w http.ResponseWriter, status int, data envelope) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}
func (a *App) recoverAndLog(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		defer func() {
			if v := recover(); v != nil {
				a.internal(w, fmt.Errorf("panic: %v", v))
			}
			a.Logger.Info("request", "method", r.Method, "path", r.URL.Path, "duration", time.Since(start))
		}()
		next.ServeHTTP(w, r)
	})
}
