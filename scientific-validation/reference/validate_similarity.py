"""Independent NumPy reference for the public synthetic B2 fixture."""
from __future__ import annotations
import json
import math
import numpy as np

TERMS = ["alpha", "beta", "delta", "gamma"]
INCIDENCE = np.array([
    [1, 1, 0, 0],
    [1, 0, 0, 1],
    [1, 1, 0, 1],
    [0, 0, 1, 0],
], dtype=float)

def metrics(i: int, j: int) -> dict[str, float | str]:
    a, b = INCIDENCE[:, i].sum(), INCIDENCE[:, j].sum()
    co = np.logical_and(INCIDENCE[:, i] > 0, INCIDENCE[:, j] > 0).sum()
    n = INCIDENCE.shape[0]
    if co == 0:
        pmi: float | str = "negative-infinity"
        npmi: float | str = "undefined-zero-support"
        ppmi = 0.0
    else:
        pmi = math.log2(co * n / (a * b))
        npmi = "undefined-zero-normalizer" if co == n else pmi / -math.log2(co / n)
        ppmi = max(0.0, pmi)
    return {
        "jaccard": float(co / (a + b - co)),
        "cosine": float(np.dot(INCIDENCE[:, i], INCIDENCE[:, j]) / math.sqrt(a * b)),
        "associationStrength": float(co * n / (a * b)),
        "pmi": pmi,
        "npmi": npmi,
        "positivePmi": ppmi,
    }

if __name__ == "__main__":
    pairs = {f"{TERMS[i]}|{TERMS[j]}": metrics(i, j)
             for i in range(len(TERMS)) for j in range(i + 1, len(TERMS))}
    print(json.dumps({"units": len(INCIDENCE), "terms": TERMS, "pairs": pairs}, indent=2, sort_keys=True))
