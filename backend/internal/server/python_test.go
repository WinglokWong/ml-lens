package server

import "testing"

func TestValidatePythonInput(t *testing.T) {
	valid := PythonRunInput{SampleCount: 300, Seed: 42, Noise: 20, ValidationRatio: .2, TestRatio: .2, TuningMax: 10}
	for _, algorithm := range []string{LinearRegression, LogisticRegression, KNN, KMeans, DecisionTree} {
		input := valid
		if algorithm == KMeans {
			input.TuningMax = 6
		}
		if err := validatePythonInput(algorithm, input); err != nil {
			t.Fatalf("%s should be valid: %v", algorithm, err)
		}
	}

	invalid := valid
	invalid.SampleCount = 5000
	if err := validatePythonInput(LinearRegression, invalid); err == nil {
		t.Fatal("expected sample-count validation error")
	}
	invalid = valid
	invalid.ValidationRatio = .4
	invalid.TestRatio = .4
	if err := validatePythonInput(LinearRegression, invalid); err == nil {
		t.Fatal("expected split-ratio validation error")
	}
	if err := validatePythonInput("unknown", valid); err == nil {
		t.Fatal("expected algorithm whitelist error")
	}
}
