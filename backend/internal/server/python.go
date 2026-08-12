package server

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type PythonRunInput struct {
	SampleCount     int     `json:"sampleCount"`
	Seed            int     `json:"seed"`
	Noise           float64 `json:"noise"`
	ValidationRatio float64 `json:"validationRatio"`
	TestRatio       float64 `json:"testRatio"`
	TuningMax       float64 `json:"tuningMax"`
}

type PythonRunResult struct {
	Log        string `json:"log"`
	Chart      string `json:"chart"`
	DurationMS int64  `json:"durationMs"`
	Runtime    string `json:"runtime"`
}

var pythonScripts = map[string]string{
	LinearRegression:   "linear_regression.py",
	LogisticRegression: "logistic_regression.py",
	KNN:                "knn.py",
	KMeans:             "kmeans.py",
	DecisionTree:       "decision_tree.py",
}

var pythonSlots = make(chan struct{}, 2)

func validatePythonInput(algorithm string, in PythonRunInput) error {
	if _, ok := pythonScripts[algorithm]; !ok {
		return errors.New("不支持的 Python 算法脚本")
	}
	if in.SampleCount < 100 || in.SampleCount > 1000 {
		return errors.New("样本数量须为 100-1000")
	}
	if in.Seed < -1000000 || in.Seed > 1000000 {
		return errors.New("随机种子超出允许范围")
	}
	if in.Noise < 0 || in.Noise > 100 {
		return errors.New("噪声强度须为 0-100")
	}
	if in.ValidationRatio < .1 || in.ValidationRatio > .4 || in.TestRatio < .1 || in.TestRatio > .4 || in.ValidationRatio+in.TestRatio > .7 {
		return errors.New("验证集和测试集比例须各为 10%-40%，总和不超过 70%")
	}
	limits := map[string][2]float64{
		LinearRegression: {0.1, 100}, LogisticRegression: {0.1, 100}, KNN: {3, 31}, KMeans: {3, 10}, DecisionTree: {2, 20},
	}
	limit := limits[algorithm]
	if in.TuningMax < limit[0] || in.TuningMax > limit[1] {
		return fmt.Errorf("调参上限须在 %.1f-%.1f 之间", limit[0], limit[1])
	}
	return nil
}

func (a *App) runPython(w http.ResponseWriter, r *http.Request, _ int64) {
	algorithm := normalizeAlgorithm(r.PathValue("algorithm"))
	var in PythonRunInput
	if !a.decode(w, r, &in) {
		return
	}
	if err := validatePythonInput(algorithm, in); err != nil {
		a.fail(w, http.StatusBadRequest, 40001, err.Error())
		return
	}
	select {
	case pythonSlots <- struct{}{}:
		defer func() { <-pythonSlots }()
	default:
		a.fail(w, http.StatusTooManyRequests, 42901, "Python 运行队列已满，请稍后重试")
		return
	}

	chart, err := os.CreateTemp("", "mlvisual-python-*.png")
	if err != nil {
		a.internal(w, err)
		return
	}
	chartPath := chart.Name()
	_ = chart.Close()
	defer os.Remove(chartPath)

	pythonBin := a.PythonBin
	if pythonBin == "" {
		pythonBin = "python3"
	}
	scriptDir := a.PythonScripts
	if scriptDir == "" {
		scriptDir = "../public/python"
	}
	scriptPath := filepath.Join(scriptDir, pythonScripts[algorithm])
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	args := []string{
		scriptPath,
		"--samples", strconv.Itoa(in.SampleCount),
		"--seed", strconv.Itoa(in.Seed),
		"--noise", strconv.FormatFloat(in.Noise, 'f', 3, 64),
		"--validation", strconv.FormatFloat(in.ValidationRatio, 'f', 3, 64),
		"--test", strconv.FormatFloat(in.TestRatio, 'f', 3, 64),
		"--tuning-max", strconv.FormatFloat(in.TuningMax, 'f', 3, 64),
		"--plot", chartPath,
	}
	cmd := exec.CommandContext(ctx, pythonBin, args...)
	cmd.Env = append(os.Environ(), "MPLBACKEND=Agg", "MPLCONFIGDIR=/tmp/mlvisual-matplotlib", "PYTHONDONTWRITEBYTECODE=1", "OMP_NUM_THREADS=1", "OPENBLAS_NUM_THREADS=1", "MKL_NUM_THREADS=1", "LOKY_MAX_CPU_COUNT=1")
	started := time.Now()
	output, runErr := cmd.CombinedOutput()
	duration := time.Since(started).Milliseconds()
	if ctx.Err() == context.DeadlineExceeded {
		a.fail(w, http.StatusRequestTimeout, 40801, "Python 运行超过 30 秒，已终止")
		return
	}
	if len(output) > 256*1024 {
		output = append(output[:256*1024], []byte("\n…输出已截断")...)
	}
	if runErr != nil {
		a.fail(w, http.StatusUnprocessableEntity, 42201, "Python 执行失败："+strings.TrimSpace(string(output)))
		return
	}
	image, err := os.ReadFile(chartPath)
	if err != nil || len(image) == 0 || len(image) > 2*1024*1024 {
		a.fail(w, http.StatusUnprocessableEntity, 42202, "Python 已运行，但图表输出无效")
		return
	}
	a.ok(w, PythonRunResult{
		Log:        strings.TrimSpace(string(output)),
		Chart:      "data:image/png;base64," + base64.StdEncoding.EncodeToString(image),
		DurationMS: duration,
		Runtime:    "CPython + scikit-learn + Matplotlib",
	})
}
