package server

import (
	"errors"
	"math"
	"math/rand"
	"sort"
)

const (
	LinearRegression   = "linear_regression"
	LogisticRegression = "logistic_regression"
	KNN                = "knn"
	KMeans             = "kmeans"
	DecisionTree       = "decision_tree"
)

var algorithmNames = map[string]string{
	LinearRegression: "线性回归", LogisticRegression: "逻辑回归", KNN: "K近邻",
	KMeans: "K-Means 聚类", DecisionTree: "决策树",
}

type Point struct {
	X           float64 `json:"x"`
	Y           float64 `json:"y"`
	Set         string  `json:"set,omitempty"`
	Label       *int    `json:"label,omitempty"`
	Cluster     *int    `json:"cluster,omitempty"`
	Predicted   *int    `json:"predicted,omitempty"`
	Highlighted bool    `json:"highlighted,omitempty"`
}

type TrainInput struct {
	SampleCount     int     `json:"sampleCount"`
	Noise           float64 `json:"noise"`
	TestRatio       float64 `json:"testRatio"`
	ValidationRatio float64 `json:"validationRatio"`
	Seed            int64   `json:"seed"`
	K               int     `json:"k,omitempty"`
	Distance        string  `json:"distance,omitempty"`
	C               float64 `json:"c,omitempty"`
	MaxIterations   int     `json:"maxIterations,omitempty"`
	Centers         int     `json:"centers,omitempty"`
	Spread          float64 `json:"spread,omitempty"`
	MaxDepth        int     `json:"maxDepth,omitempty"`
	Criterion       string  `json:"criterion,omitempty"`
	MinSamplesSplit int     `json:"minSamplesSplit,omitempty"`
	QueryPoint      *Point  `json:"queryPoint,omitempty"`
	Preview         bool    `json:"-"`
}

type Line struct {
	Slope     float64 `json:"slope"`
	Intercept float64 `json:"intercept"`
	From      Point   `json:"from"`
	To        Point   `json:"to"`
}

type KMeansIteration struct {
	Iteration   int     `json:"iteration"`
	Centroids   []Point `json:"centroids"`
	Movement    float64 `json:"movement"`
	Inertia     float64 `json:"inertia"`
	Assignments []int   `json:"assignments"`
}

type TreeNode struct {
	Feature    string    `json:"feature,omitempty"`
	Threshold  float64   `json:"threshold,omitempty"`
	Samples    int       `json:"samples"`
	Impurity   float64   `json:"impurity"`
	Prediction int       `json:"prediction"`
	Leaf       bool      `json:"leaf"`
	Left       *TreeNode `json:"left,omitempty"`
	Right      *TreeNode `json:"right,omitempty"`
}

type EpochMetric struct {
	Epoch           int     `json:"epoch"`
	TrainLoss       float64 `json:"trainLoss"`
	ValidationLoss  float64 `json:"validationLoss,omitempty"`
	TrainScore      float64 `json:"trainScore,omitempty"`
	ValidationScore float64 `json:"validationScore,omitempty"`
}

type TuningPoint struct {
	Parameter       float64 `json:"parameter"`
	TrainingScore   float64 `json:"trainingScore"`
	ValidationScore float64 `json:"validationScore"`
}

type SplitSummary struct {
	Train      int `json:"train"`
	Validation int `json:"validation"`
	Test       int `json:"test"`
}

type TrainResult struct {
	Algorithm    string             `json:"algorithm"`
	Points       []Point            `json:"points"`
	Grid         []Point            `json:"grid,omitempty"`
	Line         *Line              `json:"line,omitempty"`
	Centroids    []Point            `json:"centroids,omitempty"`
	Iterations   []KMeansIteration  `json:"iterations,omitempty"`
	Tree         *TreeNode          `json:"tree,omitempty"`
	History      []EpochMetric      `json:"history,omitempty"`
	Tuning       []TuningPoint      `json:"tuning,omitempty"`
	Splits       SplitSummary       `json:"splits"`
	Metrics      map[string]float64 `json:"metrics,omitempty"`
	Details      map[string]any     `json:"details,omitempty"`
	ExperimentID int64              `json:"experimentId,omitempty"`
}

func TrainAlgorithm(algorithm string, in TrainInput) (TrainResult, error) {
	if _, ok := algorithmNames[algorithm]; !ok {
		return TrainResult{}, errors.New("不支持的算法")
	}
	if in.Seed == 0 {
		in.Seed = 42
	}
	if in.TestRatio == 0 {
		in.TestRatio = .2
	}
	if in.ValidationRatio == 0 {
		in.ValidationRatio = .2
	}
	if in.Noise == 0 && algorithm != LinearRegression {
		in.Noise = 20
	}
	switch algorithm {
	case LinearRegression:
		return trainLinear(in)
	case LogisticRegression:
		return trainLogistic(in)
	case KNN:
		return trainKNN(in)
	case KMeans:
		return trainKMeans(in)
	default:
		return trainTree(in)
	}
}

func validate(in TrainInput, min int) error {
	if in.SampleCount < min || in.SampleCount > 500 {
		return errors.New("样本数量超出允许范围")
	}
	if in.Noise < 0 || in.Noise > 100 {
		return errors.New("噪声须在 0 到 100 之间")
	}
	if in.TestRatio < .1 || in.TestRatio > .5 {
		return errors.New("测试集比例须在 10% 到 50% 之间")
	}
	if in.ValidationRatio < .1 || in.ValidationRatio > .4 || in.TestRatio+in.ValidationRatio > .6 {
		return errors.New("验证集比例须在 10% 到 40%，且验证集与测试集合计不超过 60%")
	}
	return nil
}

func trainLinear(in TrainInput) (TrainResult, error) {
	if err := validate(in, 20); err != nil {
		return TrainResult{}, err
	}
	rng := rand.New(rand.NewSource(in.Seed))
	points := make([]Point, in.SampleCount)
	for i := range points {
		x := rng.Float64()*20 - 10
		points[i] = Point{X: x, Y: 2.5*x + 8 + rng.NormFloat64()*in.Noise*.18}
	}
	if in.Preview {
		return TrainResult{Algorithm: LinearRegression, Points: points}, nil
	}
	if in.MaxIterations == 0 {
		in.MaxIterations = 300
	}
	if in.MaxIterations < 50 || in.MaxIterations > 1000 {
		return TrainResult{}, errors.New("最大迭代次数须在 50 到 1000 之间")
	}
	rng.Shuffle(len(points), func(i, j int) { points[i], points[j] = points[j], points[i] })
	train, validation, test := split(points, in)
	var mx float64
	for _, p := range train {
		mx += p.X
	}
	mx /= float64(len(train))
	var variance float64
	for _, p := range train {
		variance += math.Pow(p.X-mx, 2)
	}
	std := math.Sqrt(variance / float64(len(train)))
	if std == 0 {
		return TrainResult{}, errors.New("样本无法拟合，请更换随机种子")
	}
	w, b, lr := 0.0, 0.0, .08
	history := make([]EpochMetric, 0, in.MaxIterations)
	for epoch := 1; epoch <= in.MaxIterations; epoch++ {
		var gw, gb float64
		for _, p := range train {
			x := (p.X - mx) / std
			err := w*x + b - p.Y
			gw += 2 * err * x
			gb += 2 * err
		}
		n := float64(len(train))
		w -= lr * gw / n
		b -= lr * gb / n
		predict := func(p Point) float64 { return w*((p.X-mx)/std) + b }
		history = append(history, EpochMetric{Epoch: epoch, TrainLoss: regressionLoss(train, predict), ValidationLoss: regressionLoss(validation, predict), TrainScore: regressionR2(train, predict), ValidationScore: regressionR2(validation, predict)})
	}
	slope, intercept := w/std, b-w*mx/std
	predict := func(p Point) float64 { return slope*p.X + intercept }
	mse, r2 := regressionLoss(test, predict), regressionR2(test, predict)
	minX, maxX := rangeX(points)
	line := &Line{Slope: slope, Intercept: intercept, From: Point{X: minX, Y: slope*minX + intercept}, To: Point{X: maxX, Y: slope*maxX + intercept}}
	return TrainResult{Algorithm: LinearRegression, Points: points, Line: line, History: history, Splits: splitSummary(train, validation, test), Metrics: map[string]float64{"mse": mse, "rmse": math.Sqrt(mse), "r2": r2}, Details: map[string]any{"formula": "ŷ = wx + b", "optimizer": "batch_gradient_descent", "learningRate": lr, "trainMetrics": map[string]float64{"mse": regressionLoss(train, predict), "r2": regressionR2(train, predict)}, "validationMetrics": map[string]float64{"mse": regressionLoss(validation, predict), "r2": regressionR2(validation, predict)}, "testMetrics": map[string]float64{"mse": mse, "r2": r2}}}, nil
}

func classificationData(in TrainInput) ([]Point, *rand.Rand, error) {
	if err := validate(in, 50); err != nil {
		return nil, nil, err
	}
	rng := rand.New(rand.NewSource(in.Seed))
	pts := make([]Point, in.SampleCount)
	spread := .6 + in.Noise/35
	for i := range pts {
		label := i % 2
		cx, cy := -2.2, -1.8
		if label == 1 {
			cx, cy = 2.2, 1.8
		}
		l := label
		pts[i] = Point{X: cx + rng.NormFloat64()*spread, Y: cy + rng.NormFloat64()*spread, Label: &l}
	}
	rng.Shuffle(len(pts), func(i, j int) { pts[i], pts[j] = pts[j], pts[i] })
	return pts, rng, nil
}

func split(points []Point, in TrainInput) ([]Point, []Point, []Point) {
	testN := int(math.Round(float64(len(points)) * in.TestRatio))
	validationN := int(math.Round(float64(len(points)) * in.ValidationRatio))
	for i := range points {
		if i < testN {
			points[i].Set = "test"
		} else if i < testN+validationN {
			points[i].Set = "validation"
		} else {
			points[i].Set = "train"
		}
	}
	return points[testN+validationN:], points[testN : testN+validationN], points[:testN]
}

func trainLogistic(in TrainInput) (TrainResult, error) {
	pts, _, err := classificationData(in)
	if err != nil {
		return TrainResult{}, err
	}
	if in.Preview {
		return TrainResult{Algorithm: LogisticRegression, Points: pts}, nil
	}
	if in.C == 0 {
		in.C = 1
	}
	if in.C < .01 || in.C > 100 {
		return TrainResult{}, errors.New("C 参数须在 0.01 到 100 之间")
	}
	if in.MaxIterations == 0 {
		in.MaxIterations = 200
	}
	if in.MaxIterations < 10 || in.MaxIterations > 1000 {
		return TrainResult{}, errors.New("最大迭代次数须在 10 到 1000 之间")
	}
	train, validation, test := split(pts, in)
	w0, w1, b := 0.0, 0.0, 0.0
	lr := .08
	lambda := 1 / in.C
	history := make([]EpochMetric, 0, in.MaxIterations)
	for iter := 0; iter < in.MaxIterations; iter++ {
		var g0, g1, gb float64
		for _, p := range train {
			z := w0*p.X + w1*p.Y + b
			prob := 1 / (1 + math.Exp(-math.Max(-30, math.Min(30, z))))
			e := prob - float64(*p.Label)
			g0 += e * p.X
			g1 += e * p.Y
			gb += e
		}
		n := float64(len(train))
		w0 -= lr * (g0/n + lambda*w0/n)
		w1 -= lr * (g1/n + lambda*w1/n)
		b -= lr * gb / n
		predictProbability := func(p Point) float64 { return sigmoid(w0*p.X + w1*p.Y + b) }
		history = append(history, EpochMetric{Epoch: iter + 1, TrainLoss: binaryCrossEntropy(train, predictProbability), ValidationLoss: binaryCrossEntropy(validation, predictProbability), TrainScore: classAccuracy(train, func(p Point) int {
			if predictProbability(p) >= .5 {
				return 1
			}
			return 0
		}), ValidationScore: classAccuracy(validation, func(p Point) int {
			if predictProbability(p) >= .5 {
				return 1
			}
			return 0
		})})
	}
	predict := func(p Point) int {
		if w0*p.X+w1*p.Y+b >= 0 {
			return 1
		}
		return 0
	}
	metrics := classMetrics(test, predict)
	for i := range pts {
		v := predict(pts[i])
		pts[i].Predicted = &v
	}
	minX, maxX := rangeX(pts)
	if math.Abs(w1) < 1e-9 {
		w1 = 1e-9
	}
	line := &Line{From: Point{X: minX, Y: -(w0*minX + b) / w1}, To: Point{X: maxX, Y: -(w0*maxX + b) / w1}, Slope: -w0 / w1, Intercept: -b / w1}
	return TrainResult{Algorithm: LogisticRegression, Points: pts, Grid: predictionGrid(predict), Line: line, History: history, Splits: splitSummary(train, validation, test), Metrics: metrics, Details: map[string]any{"weights": []float64{w0, w1}, "bias": b, "loss": "binary_cross_entropy", "trainMetrics": classMetrics(train, predict), "validationMetrics": classMetrics(validation, predict), "testMetrics": metrics}}, nil
}

type neighbor struct {
	index, label int
	distance     float64
}

func trainKNN(in TrainInput) (TrainResult, error) {
	pts, _, err := classificationData(in)
	if err != nil {
		return TrainResult{}, err
	}
	if in.Preview {
		return TrainResult{Algorithm: KNN, Points: pts}, nil
	}
	if in.K == 0 {
		in.K = 5
	}
	if in.K < 1 || in.K > 15 {
		return TrainResult{}, errors.New("K 须在 1 到 15 之间")
	}
	if in.Distance == "" {
		in.Distance = "euclidean"
	}
	if in.Distance != "euclidean" && in.Distance != "manhattan" {
		return TrainResult{}, errors.New("距离只支持 euclidean 或 manhattan")
	}
	train, validation, test := split(pts, in)
	predict := func(p Point) int {
		ns := nearest(train, p, in.K, in.Distance)
		votes := 0
		for _, n := range ns {
			votes += n.label
		}
		if votes*2 >= len(ns) {
			return 1
		}
		return 0
	}
	metrics := classMetrics(test, predict)
	tuning := make([]TuningPoint, 0, 15)
	bestK, bestScore := 1, -1.0
	for k := 1; k <= 15; k++ {
		candidate := func(p Point) int {
			ns := nearest(train, p, k, in.Distance)
			votes := 0
			for _, n := range ns {
				votes += n.label
			}
			if votes*2 >= len(ns) {
				return 1
			}
			return 0
		}
		point := TuningPoint{Parameter: float64(k), TrainingScore: leaveOneOutKNN(train, k, in.Distance), ValidationScore: classAccuracy(validation, candidate)}
		tuning = append(tuning, point)
		if point.ValidationScore > bestScore {
			bestK, bestScore = k, point.ValidationScore
		}
	}
	for i := range pts {
		v := predict(pts[i])
		pts[i].Predicted = &v
	}
	details := map[string]any{"k": in.K, "distance": in.Distance, "recommendedK": bestK, "trainMetrics": classMetrics(train, predict), "validationMetrics": classMetrics(validation, predict), "testMetrics": metrics}
	if in.QueryPoint != nil {
		ns := nearest(train, *in.QueryPoint, in.K, in.Distance)
		votes := 0
		for _, n := range ns {
			votes += n.label
			for j := range pts {
				if pts[j].Set == "train" && pts[j].X == train[n.index].X && pts[j].Y == train[n.index].Y {
					pts[j].Highlighted = true
				}
			}
		}
		pred := 0
		if votes*2 >= len(ns) {
			pred = 1
		}
		q := *in.QueryPoint
		q.Set = "query"
		q.Predicted = &pred
		pts = append(pts, q)
		details["queryPrediction"] = pred
		details["class1Votes"] = votes
		details["class0Votes"] = len(ns) - votes
	}
	return TrainResult{Algorithm: KNN, Points: pts, Grid: predictionGrid(predict), Tuning: tuning, Splits: splitSummary(train, validation, test), Metrics: metrics, Details: details}, nil
}

func nearest(train []Point, p Point, k int, distance string) []neighbor {
	ns := make([]neighbor, len(train))
	for i, t := range train {
		d := math.Abs(t.X-p.X) + math.Abs(t.Y-p.Y)
		if distance == "euclidean" {
			d = math.Hypot(t.X-p.X, t.Y-p.Y)
		}
		ns[i] = neighbor{i, *t.Label, d}
	}
	sort.Slice(ns, func(i, j int) bool { return ns[i].distance < ns[j].distance })
	if k > len(ns) {
		k = len(ns)
	}
	return ns[:k]
}

func trainKMeans(in TrainInput) (TrainResult, error) {
	if in.SampleCount < 50 || in.SampleCount > 500 {
		return TrainResult{}, errors.New("样本数量须在 50 到 500 之间")
	}
	if in.Centers == 0 {
		in.Centers = 3
	}
	if in.K == 0 {
		in.K = in.Centers
	}
	if in.Centers < 2 || in.Centers > 6 || in.K < 2 || in.K > 6 {
		return TrainResult{}, errors.New("中心数与 K 须在 2 到 6 之间")
	}
	if in.Spread == 0 {
		in.Spread = 1.2
	}
	if in.Spread < .2 || in.Spread > 4 {
		return TrainResult{}, errors.New("离散程度须在 0.2 到 4 之间")
	}
	if in.MaxIterations == 0 {
		in.MaxIterations = 100
	}
	if in.MaxIterations < 10 || in.MaxIterations > 300 {
		return TrainResult{}, errors.New("最大迭代次数须在 10 到 300 之间")
	}
	rng := rand.New(rand.NewSource(in.Seed))
	pts := make([]Point, in.SampleCount)
	for i := range pts {
		c := i % in.Centers
		angle := 2 * math.Pi * float64(c) / float64(in.Centers)
		pts[i] = Point{X: 4*math.Cos(angle) + rng.NormFloat64()*in.Spread, Y: 4*math.Sin(angle) + rng.NormFloat64()*in.Spread}
	}
	if in.Preview {
		return TrainResult{Algorithm: KMeans, Points: pts}, nil
	}
	centroids := make([]Point, in.K)
	for i := range centroids {
		centroids[i] = pts[rng.Intn(len(pts))]
	}
	assign := make([]int, len(pts))
	iterations := make([]KMeansIteration, 0)
	for iter := 1; iter <= in.MaxIterations; iter++ {
		var inertia float64
		for i, p := range pts {
			best, bestD := 0, math.Inf(1)
			for c, center := range centroids {
				d := math.Pow(p.X-center.X, 2) + math.Pow(p.Y-center.Y, 2)
				if d < bestD {
					best, bestD = c, d
				}
			}
			assign[i] = best
			inertia += bestD
		}
		next := make([]Point, in.K)
		counts := make([]int, in.K)
		for i, p := range pts {
			next[assign[i]].X += p.X
			next[assign[i]].Y += p.Y
			counts[assign[i]]++
		}
		movement := 0.0
		for c := range next {
			if counts[c] > 0 {
				next[c].X /= float64(counts[c])
				next[c].Y /= float64(counts[c])
			} else {
				next[c] = centroids[c]
			}
			movement += math.Hypot(next[c].X-centroids[c].X, next[c].Y-centroids[c].Y)
		}
		inertia = 0
		for i, p := range pts {
			inertia += math.Pow(p.X-next[assign[i]].X, 2) + math.Pow(p.Y-next[assign[i]].Y, 2)
		}
		copyAssign := append([]int(nil), assign...)
		copyCenters := append([]Point(nil), next...)
		iterations = append(iterations, KMeansIteration{iter, copyCenters, movement, inertia, copyAssign})
		centroids = next
		if movement < 1e-5 {
			break
		}
	}
	for i := range pts {
		c := assign[i]
		pts[i].Cluster = &c
		pts[i].Set = "train"
	}
	last := iterations[len(iterations)-1]
	sil := silhouette(pts, assign, in.K)
	history := make([]EpochMetric, len(iterations))
	for i, step := range iterations {
		history[i] = EpochMetric{Epoch: step.Iteration, TrainLoss: step.Inertia}
	}
	return TrainResult{Algorithm: KMeans, Points: pts, Centroids: centroids, Iterations: iterations, History: history, Splits: SplitSummary{Train: len(pts)}, Metrics: map[string]float64{"iterations": float64(len(iterations)), "inertia": last.Inertia, "silhouette": sil}, Details: map[string]any{"converged": last.Movement < 1e-5, "loss": "within_cluster_sum_of_squares"}}, nil
}

func silhouette(pts []Point, a []int, k int) float64 {
	total := 0.0
	for i, p := range pts {
		intra, count := 0.0, 0
		other := make([]float64, k)
		counts := make([]int, k)
		for j, q := range pts {
			if i == j {
				continue
			}
			d := math.Hypot(p.X-q.X, p.Y-q.Y)
			if a[j] == a[i] {
				intra += d
				count++
			} else {
				other[a[j]] += d
				counts[a[j]]++
			}
		}
		av := 0.0
		if count > 0 {
			av = intra / float64(count)
		}
		bv := math.Inf(1)
		for c := 0; c < k; c++ {
			if c != a[i] && counts[c] > 0 {
				bv = math.Min(bv, other[c]/float64(counts[c]))
			}
		}
		if !math.IsInf(bv, 1) && math.Max(av, bv) > 0 {
			total += (bv - av) / math.Max(av, bv)
		}
	}
	return total / float64(len(pts))
}

func trainTree(in TrainInput) (TrainResult, error) {
	pts, _, err := classificationData(in)
	if err != nil {
		return TrainResult{}, err
	}
	if in.Preview {
		return TrainResult{Algorithm: DecisionTree, Points: pts}, nil
	}
	if in.MaxDepth == 0 {
		in.MaxDepth = 3
	}
	if in.MaxDepth < 1 || in.MaxDepth > 10 {
		return TrainResult{}, errors.New("最大深度须在 1 到 10 之间")
	}
	if in.MinSamplesSplit == 0 {
		in.MinSamplesSplit = 2
	}
	if in.MinSamplesSplit < 2 || in.MinSamplesSplit > 20 {
		return TrainResult{}, errors.New("min_samples_split 须在 2 到 20 之间")
	}
	if in.Criterion == "" {
		in.Criterion = "gini"
	}
	if in.Criterion != "gini" && in.Criterion != "entropy" {
		return TrainResult{}, errors.New("criterion 只支持 gini 或 entropy")
	}
	train, validation, test := split(pts, in)
	root := buildTree(train, 0, in)
	predict := func(p Point) int { return treePredict(root, p) }
	metrics := classMetrics(test, predict)
	for i := range pts {
		v := predict(pts[i])
		pts[i].Predicted = &v
	}
	depth, leaves := treeStats(root)
	metrics["treeDepth"] = float64(depth)
	metrics["leafCount"] = float64(leaves)
	tuning := make([]TuningPoint, 0, 10)
	bestDepth, bestScore := 1, -1.0
	for candidateDepth := 1; candidateDepth <= 10; candidateDepth++ {
		candidateInput := in
		candidateInput.MaxDepth = candidateDepth
		candidateRoot := buildTree(train, 0, candidateInput)
		candidatePredict := func(p Point) int { return treePredict(candidateRoot, p) }
		point := TuningPoint{Parameter: float64(candidateDepth), TrainingScore: classAccuracy(train, candidatePredict), ValidationScore: classAccuracy(validation, candidatePredict)}
		tuning = append(tuning, point)
		if point.ValidationScore > bestScore {
			bestDepth, bestScore = candidateDepth, point.ValidationScore
		}
	}
	return TrainResult{Algorithm: DecisionTree, Points: pts, Grid: predictionGrid(predict), Tree: root, Tuning: tuning, Splits: splitSummary(train, validation, test), Metrics: metrics, Details: map[string]any{"criterion": in.Criterion, "recommendedDepth": bestDepth, "trainMetrics": classMetrics(train, predict), "validationMetrics": classMetrics(validation, predict), "testMetrics": metrics}}, nil
}

func buildTree(pts []Point, depth int, in TrainInput) *TreeNode {
	node := &TreeNode{Samples: len(pts), Impurity: impurity(pts, in.Criterion), Prediction: majority(pts)}
	if depth >= in.MaxDepth || len(pts) < in.MinSamplesSplit || node.Impurity == 0 {
		node.Leaf = true
		return node
	}
	bestScore := math.Inf(1)
	bestFeature := 0
	bestThreshold := 0.0
	var bestL, bestR []Point
	for feature := 0; feature < 2; feature++ {
		sorted := append([]Point(nil), pts...)
		sort.Slice(sorted, func(i, j int) bool {
			if feature == 0 {
				return sorted[i].X < sorted[j].X
			}
			return sorted[i].Y < sorted[j].Y
		})
		for i := 1; i < len(sorted); i++ {
			av, bv := coord(sorted[i-1], feature), coord(sorted[i], feature)
			if av == bv {
				continue
			}
			threshold := (av + bv) / 2
			l, r := partition(pts, feature, threshold)
			if len(l) == 0 || len(r) == 0 {
				continue
			}
			score := (float64(len(l))*impurity(l, in.Criterion) + float64(len(r))*impurity(r, in.Criterion)) / float64(len(pts))
			if score < bestScore {
				bestScore, bestFeature, bestThreshold, bestL, bestR = score, feature, threshold, l, r
			}
		}
	}
	if bestL == nil {
		node.Leaf = true
		return node
	}
	node.Feature = []string{"x1", "x2"}[bestFeature]
	node.Threshold = bestThreshold
	node.Left = buildTree(bestL, depth+1, in)
	node.Right = buildTree(bestR, depth+1, in)
	return node
}

func coord(p Point, f int) float64 {
	if f == 0 {
		return p.X
	}
	return p.Y
}
func partition(pts []Point, f int, t float64) ([]Point, []Point) {
	var l, r []Point
	for _, p := range pts {
		if coord(p, f) <= t {
			l = append(l, p)
		} else {
			r = append(r, p)
		}
	}
	return l, r
}
func impurity(pts []Point, criterion string) float64 {
	if len(pts) == 0 {
		return 0
	}
	ones := 0
	for _, p := range pts {
		ones += *p.Label
	}
	p := float64(ones) / float64(len(pts))
	if p == 0 || p == 1 {
		return 0
	}
	if criterion == "entropy" {
		return -p*math.Log2(p) - (1-p)*math.Log2(1-p)
	}
	return 1 - p*p - (1-p)*(1-p)
}
func majority(pts []Point) int {
	ones := 0
	for _, p := range pts {
		ones += *p.Label
	}
	if ones*2 >= len(pts) {
		return 1
	}
	return 0
}
func treePredict(n *TreeNode, p Point) int {
	for !n.Leaf {
		v := p.X
		if n.Feature == "x2" {
			v = p.Y
		}
		if v <= n.Threshold {
			n = n.Left
		} else {
			n = n.Right
		}
	}
	return n.Prediction
}
func treeStats(n *TreeNode) (int, int) {
	if n == nil {
		return 0, 0
	}
	if n.Leaf {
		return 1, 1
	}
	ld, ll := treeStats(n.Left)
	rd, rl := treeStats(n.Right)
	return 1 + max(ld, rd), ll + rl
}

func classMetrics(test []Point, predict func(Point) int) map[string]float64 {
	tp, tn, fp, fn := 0, 0, 0, 0
	for _, p := range test {
		v := predict(p)
		if v == 1 && *p.Label == 1 {
			tp++
		} else if v == 0 && *p.Label == 0 {
			tn++
		} else if v == 1 {
			fp++
		} else {
			fn++
		}
	}
	safe := func(a, b int) float64 {
		if b == 0 {
			return 0
		}
		return float64(a) / float64(b)
	}
	precision := safe(tp, tp+fp)
	recall := safe(tp, tp+fn)
	f1 := 0.0
	if precision+recall > 0 {
		f1 = 2 * precision * recall / (precision + recall)
	}
	return map[string]float64{"accuracy": safe(tp+tn, len(test)), "precision": precision, "recall": recall, "f1": f1, "tp": float64(tp), "tn": float64(tn), "fp": float64(fp), "fn": float64(fn)}
}

func classAccuracy(points []Point, predict func(Point) int) float64 {
	if len(points) == 0 {
		return 0
	}
	correct := 0
	for _, p := range points {
		if predict(p) == *p.Label {
			correct++
		}
	}
	return float64(correct) / float64(len(points))
}

func sigmoid(value float64) float64 { return 1 / (1 + math.Exp(-math.Max(-30, math.Min(30, value)))) }

func binaryCrossEntropy(points []Point, probability func(Point) float64) float64 {
	if len(points) == 0 {
		return 0
	}
	loss := 0.0
	for _, p := range points {
		prob := math.Max(1e-12, math.Min(1-1e-12, probability(p)))
		y := float64(*p.Label)
		loss += -(y*math.Log(prob) + (1-y)*math.Log(1-prob))
	}
	return loss / float64(len(points))
}

func regressionLoss(points []Point, predict func(Point) float64) float64 {
	if len(points) == 0 {
		return 0
	}
	loss := 0.0
	for _, p := range points {
		loss += math.Pow(p.Y-predict(p), 2)
	}
	return loss / float64(len(points))
}

func regressionR2(points []Point, predict func(Point) float64) float64 {
	if len(points) == 0 {
		return 0
	}
	mean := 0.0
	for _, p := range points {
		mean += p.Y
	}
	mean /= float64(len(points))
	residual, total := 0.0, 0.0
	for _, p := range points {
		residual += math.Pow(p.Y-predict(p), 2)
		total += math.Pow(p.Y-mean, 2)
	}
	if total == 0 {
		return 1
	}
	return 1 - residual/total
}

func splitSummary(train, validation, test []Point) SplitSummary {
	return SplitSummary{Train: len(train), Validation: len(validation), Test: len(test)}
}

func leaveOneOutKNN(train []Point, k int, distance string) float64 {
	if len(train) < 2 {
		return 0
	}
	correct := 0
	for i, p := range train {
		others := make([]Point, 0, len(train)-1)
		others = append(others, train[:i]...)
		others = append(others, train[i+1:]...)
		ns := nearest(others, p, k, distance)
		votes := 0
		for _, n := range ns {
			votes += n.label
		}
		predicted := 0
		if votes*2 >= len(ns) {
			predicted = 1
		}
		if predicted == *p.Label {
			correct++
		}
	}
	return float64(correct) / float64(len(train))
}
func predictionGrid(predict func(Point) int) []Point {
	grid := make([]Point, 0, 625)
	for yi := 0; yi < 25; yi++ {
		for xi := 0; xi < 25; xi++ {
			p := Point{X: -8 + 16*float64(xi)/24, Y: -8 + 16*float64(yi)/24}
			v := predict(p)
			p.Predicted = &v
			grid = append(grid, p)
		}
	}
	return grid
}
func rangeX(points []Point) (float64, float64) {
	minX, maxX := points[0].X, points[0].X
	for _, p := range points {
		minX = math.Min(minX, p.X)
		maxX = math.Max(maxX, p.X)
	}
	return minX, maxX
}

func TrainLinearRegression(in TrainInput) (TrainResult, error) {
	return TrainAlgorithm(LinearRegression, in)
}
