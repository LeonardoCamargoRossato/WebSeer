"""Independent reference checks for Checkpoint E synthetic fixtures."""
import math
import numpy as np
from sklearn.metrics import adjusted_mutual_info_score, adjusted_rand_score

left = [0, 0, 1, 1]
right = [7, 7, 9, 9]
assert adjusted_rand_score(left, right) == 1.0
assert adjusted_mutual_info_score(left, right, average_method="arithmetic") == 1.0

observed = np.array([[2.0, 0.0], [0.0, 2.0]])
expected = np.outer(observed.sum(axis=1), observed.sum(axis=0)) / observed.sum()
chi_square = float(np.sum((observed - expected) ** 2 / expected))
cramers_v = math.sqrt(chi_square / (observed.sum() * 1))
assert abs(chi_square - 4.0) < 1e-12
assert abs(cramers_v - 1.0) < 1e-12

# Benjamini–Hochberg reference for raw values [0.01, 0.04, 0.03].
raw = np.array([0.01, 0.04, 0.03])
order = np.argsort(raw)
ranked = raw[order] * len(raw) / np.arange(1, len(raw) + 1)
ranked = np.minimum.accumulate(ranked[::-1])[::-1]
adjusted = np.empty_like(ranked)
adjusted[order] = np.minimum(ranked, 1.0)
assert np.allclose(adjusted, [0.03, 0.04, 0.04])
print("validate_robustness: OK")
