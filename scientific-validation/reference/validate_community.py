"""Independent NetworkX check for the public synthetic community fixtures."""
from __future__ import annotations
import json
from pathlib import Path
import networkx as nx

ROOT = Path(__file__).parent
FIXTURES = json.loads((ROOT / "community-fixtures.json").read_text(encoding="utf-8"))["fixtures"]
TOLERANCE = 1e-12

def near(actual: float, expected: float, label: str, divergences: list[str]) -> None:
    if abs(actual - expected) > TOLERANCE:
        divergences.append(f"{label}: expected {expected}, got {actual}")


def validate(fixture: dict) -> dict:
    expected = fixture["expected"]
    graph = nx.Graph()
    graph.add_nodes_from(fixture["nodes"])
    graph.add_weighted_edges_from(fixture["edges"])
    divergences: list[str] = []
    near(graph.number_of_nodes(), expected["nodes"], "node count", divergences)
    near(graph.number_of_edges(), expected["edges"], "edge count", divergences)
    near(graph.size(weight="weight"), expected["weight"], "total weight", divergences)
    near(nx.density(graph), expected["density"], "density", divergences)
    near(sum(dict(graph.degree()).values()) / graph.number_of_nodes(), expected["average_degree"], "average degree", divergences)
    near(nx.number_connected_components(graph), expected["components"], "components", divergences)
    modularity = nx.community.modularity(graph, [{node for node, label in fixture["partition"].items() if label == group} for group in sorted(set(fixture["partition"].values()))], weight="weight")
    near(modularity, expected["modularity"], "reference partition modularity", divergences)
    detected = nx.community.louvain_communities(graph, weight="weight", resolution=1, seed=42)
    detected_nodes = set().union(*detected) if detected else set()
    if detected_nodes != set(fixture["nodes"]):
        divergences.append("Louvain partition does not cover each node exactly once")
    detected_modularity = nx.community.modularity(graph, detected, weight="weight") if detected else None
    return {"fixture": fixture["id"], "reference_modularity": modularity, "louvain_communities": [sorted(group) for group in detected], "louvain_modularity": detected_modularity, "divergences": divergences}

if __name__ == "__main__":
    report = {"networkx_version": nx.__version__, "expected_networkx_version": "3.5", "fixtures": [validate(fixture) for fixture in FIXTURES]}
    if nx.__version__ != report["expected_networkx_version"]:
        raise SystemExit(f"NetworkX {report['expected_networkx_version']} required; found {nx.__version__}")
    print(json.dumps(report, indent=2, sort_keys=True))
    failures = [f"{row['fixture']}: {row['divergences']}" for row in report["fixtures"] if row["divergences"]]
    if failures:
        raise SystemExit("\n".join(failures))
