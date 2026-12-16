import json
from pathlib import Path

import krippendorff
import numpy as np
from sklearn.metrics import cohen_kappa_score

HERE = Path(__file__).resolve().parent
fixtures = json.loads((HERE / "reliability-fixtures.json").read_text(encoding="utf-8"))
tol = 1e-10

nominal = fixtures["nominal"]
a, b = nominal["raters"]
expected = nominal["expected"]
observed = sum(x == y for x, y in zip(a, b)) / len(a)
assert abs(observed - expected["agreement"]) < tol
assert abs(cohen_kappa_score(a, b) - expected["cohen_kappa"]) < tol
domain = {label: index for index, label in enumerate(sorted(set(a + b)))}
alpha = krippendorff.alpha(reliability_data=np.array([[domain[x] for x in a], [domain[x] for x in b]]), level_of_measurement="nominal")
assert abs(alpha - expected["krippendorff_alpha"]) < tol, alpha

ordinal = fixtures["ordinal"]
a, b = ordinal["raters"]
expected = ordinal["expected"]
assert abs(cohen_kappa_score(a, b, labels=["Absent", "Partial", "Present"]) - expected["cohen_kappa"]) < tol
for weight, key in (("linear", "weighted_linear"), ("quadratic", "weighted_quadratic")):
    actual = cohen_kappa_score(a, b, labels=["Absent", "Partial", "Present"], weights=weight)
    assert abs(actual - expected[key]) < tol, (weight, actual)

missing = fixtures["multi_rater_missing"]
domain = {label: index for index, label in enumerate(sorted({value for row in missing["raters"] for value in row if value is not None}))}
data = np.array([[domain[value] if value is not None else np.nan for value in row] for row in missing["raters"]], dtype=float)
alpha_missing = krippendorff.alpha(reliability_data=data, level_of_measurement="nominal")
assert abs(alpha_missing - missing["expected"]["krippendorff_alpha"]) < tol

print("Independent reliability validation: OK (scikit-learn and krippendorff)")
