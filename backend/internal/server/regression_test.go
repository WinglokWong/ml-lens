package server

import (
	"math"
	"testing"
)

func TestTrainLinearRegression(t *testing.T) {
	result, err := TrainLinearRegression(TrainInput{SampleCount: 100, Noise: 0, TestRatio: .2, Seed: 42})
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Points) != 100 {
		t.Fatalf("got %d points", len(result.Points))
	}
	if math.Abs(result.Line.Slope-2.5) > 1e-6 || math.Abs(result.Line.Intercept-8) > 1e-6 {
		t.Fatalf("unexpected model: %#v", result.Line)
	}
	if result.Metrics["mse"] > 1e-18 || result.Metrics["r2"] < .999999 {
		t.Fatalf("unexpected metrics: %#v", result.Metrics)
	}
	if len(result.History) == 0 || result.Splits.Train+result.Splits.Validation+result.Splits.Test != 100 {
		t.Fatalf("missing training history or split summary: %#v", result.Splits)
	}
	if result.History[len(result.History)-1].TrainLoss >= result.History[0].TrainLoss {
		t.Fatal("expected gradient descent to reduce MSE")
	}
}

func TestAllAlgorithms(t *testing.T) {
	cases := []struct {
		name string
		in   TrainInput
	}{
		{LogisticRegression, TrainInput{SampleCount: 120, Noise: 20, TestRatio: .2, ValidationRatio: .2, Seed: 42, C: 1, MaxIterations: 100}},
		{KNN, TrainInput{SampleCount: 120, Noise: 20, TestRatio: .2, ValidationRatio: .2, Seed: 42, K: 5, Distance: "euclidean", QueryPoint: &Point{X: 0, Y: 0}}},
		{KMeans, TrainInput{SampleCount: 120, Seed: 42, Centers: 3, K: 3, Spread: 1, MaxIterations: 50}},
		{DecisionTree, TrainInput{SampleCount: 120, Noise: 20, TestRatio: .2, ValidationRatio: .2, Seed: 42, MaxDepth: 3, MinSamplesSplit: 2, Criterion: "gini"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			result, err := TrainAlgorithm(tc.name, tc.in)
			if err != nil {
				t.Fatal(err)
			}
			if len(result.Points) < tc.in.SampleCount {
				t.Fatalf("got %d points", len(result.Points))
			}
			if len(result.Metrics) == 0 {
				t.Fatal("expected metrics")
			}
			if tc.name != KMeans && result.Splits.Validation == 0 {
				t.Fatal("expected validation split")
			}
			if (tc.name == LogisticRegression || tc.name == LinearRegression) && (len(result.History) < 2 || result.History[len(result.History)-1].TrainLoss >= result.History[0].TrainLoss) {
				t.Fatal("expected a decreasing training loss")
			}
			if tc.name == KNN && len(result.Tuning) != 15 {
				t.Fatalf("expected 15 K candidates, got %d", len(result.Tuning))
			}
			if tc.name == DecisionTree && len(result.Tuning) != 10 {
				t.Fatalf("expected 10 depth candidates, got %d", len(result.Tuning))
			}
		})
	}
}

func TestTrainLinearRegressionValidation(t *testing.T) {
	cases := []TrainInput{{SampleCount: 19, Noise: 20, TestRatio: .2}, {SampleCount: 100, Noise: 101, TestRatio: .2}, {SampleCount: 100, Noise: 20, TestRatio: .9}}
	for _, in := range cases {
		if _, err := TrainLinearRegression(in); err == nil {
			t.Fatalf("expected validation error for %#v", in)
		}
	}
}
