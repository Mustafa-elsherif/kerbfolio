"""Fit on 2023, choose on 2024 and evaluate the locked model on 2025."""

import hashlib
import json
import itertools
import time
import urllib.request
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.metrics import (
    roc_auc_score,
    average_precision_score,
    confusion_matrix,
    classification_report,
    balanced_accuracy_score,
    brier_score_loss,
)
from threadpoolctl import threadpool_limits

RAW = Path("data/raw")
AXES = {
    "Road user": [
        "Car occupant",
        "Pedestrian",
        "Cyclist",
        "Motorcyclist",
        "Other recorded type",
    ],
    "Age band": ["0–15", "16–24", "25–44", "45–64", "65+"],
    "Setting": ["Urban", "Rural"],
    "Lighting": ["Daylight", "Dark, lit", "Dark, unlit"],
    "Speed limit": [20, 30, 40, 50, 60, 70],
}


def load(year, table):
    name = f"dft-road-casualty-statistics-{table}-{year}.csv"
    file = RAW / name
    meta = next(
        x
        for x in json.loads((RAW / "MANIFEST.json").read_text())["files"]
        if x["filename"] == name
    )
    if not file.exists():
        with urllib.request.urlopen(
            "https://data.dft.gov.uk/road-accidents-safety-data/" + name, timeout=120
        ) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != meta["sha256"]:
            raise ValueError(name)
        file.write_bytes(data)
    if hashlib.sha256(file.read_bytes()).hexdigest() != meta["sha256"]:
        raise ValueError(name)
    df = pd.read_csv(file, dtype={"collision_index": str}, low_memory=False)
    assert len(df) == meta["data_rows"] and df.collision_year.eq(year).all()
    return df


def prepare(year):
    c = load(year, "casualty")
    r = load(year, "collision")
    assert not c.duplicated(
        ["collision_index", "vehicle_reference", "casualty_reference"]
    ).any()
    assert c.casualty_severity.isin([1, 2, 3]).all()
    df = c.merge(r, on="collision_index", validate="many_to_one")
    assert len(df) == len(c)
    a = df.casualty_type
    X = pd.DataFrame(
        {
            "Road user": np.select(
                [a == 9, a == 0, a == 1, a.isin([2, 3, 4, 5, 97]), a.isin([-1, 99])],
                [0, 1, 2, 3, np.nan],
                4,
            ),
            "Age band": pd.cut(
                df.age_of_casualty, [-1, 15, 24, 44, 64, 110], labels=False
            ),
            "Setting": df.urban_or_rural_area.map({1: 0, 2: 1}),
            "Lighting": df.light_conditions.map({1: 0, 4: 1, 5: 2, 6: 2}),
            "Speed limit": df.speed_limit.map(
                {v: i for i, v in enumerate(AXES["Speed limit"])}
            ),
        }
    )
    ok = X.notna().all(axis=1)
    y = (df.casualty_severity[ok] < 3).astype(int).to_numpy()
    audit = dict(
        raw=len(df),
        excluded=int((~ok).sum()),
        missing=X.isna().sum().to_dict(),
        n=len(y),
        ksi=int(y.sum()),
    )
    return X.loc[ok].to_numpy(int), y, audit, set(r.collision_index)


def score(y, p, t):
    pred = p >= t
    report = classification_report(y, pred, output_dict=True, zero_division=0)
    return dict(
        threshold=t,
        macro=report["macro avg"]["f1-score"],
        balanced=float(balanced_accuracy_score(y, pred)),
        auc=float(roc_auc_score(y, p)),
        ap=float(average_precision_score(y, p)),
        brier=float(brier_score_loss(y, p)),
        classes=[report["0"], report["1"]],
        matrix=confusion_matrix(y, pred).tolist(),
    )


def main():
    x, y, a, g = prepare(2023)
    v, z, b, h = prepare(2024)
    assert g.isdisjoint(h)
    grid = np.array(list(itertools.product(*(range(len(k)) for k in AXES.values()))))

    def encode(x):
        return np.ravel_multi_index(x.T, tuple(map(len, AXES.values())))

    def counts(x):
        return np.bincount(encode(x), minlength=len(grid))

    candidates = {
        "Logistic": LogisticRegression(max_iter=400),
        "Tree": DecisionTreeClassifier(
            max_depth=7, min_samples_leaf=80, random_state=42
        ),
        "Forest": RandomForestClassifier(
            n_estimators=60, min_samples_leaf=30, n_jobs=4, random_state=42
        ),
        "Boosting": HistGradientBoostingClassifier(
            max_iter=80,
            max_leaf_nodes=15,
            learning_rate=0.08,
            early_stopping=False,
            random_state=42,
        ),
    }
    results = {"Majority": score(z, np.full(len(z), y.mean()), 0.5)}
    fitted = {}
    for name, m in candidates.items():
        start = time.perf_counter()
        model = make_pipeline(OneHotEncoder(sparse_output=False), m).fit(x, y)
        fitted[name] = model
        p = model.predict_proba(grid)[:, 1][encode(v)]
        # Tune the operating point on validation alone.
        thresholds = np.arange(10, 51) / 100

        def f(t):
            tp = ((p >= t) & (z == 1)).sum()
            tn = ((p < t) & (z == 0)).sum()
            return tp / (z.sum() + (p >= t).sum()) + tn / (
                (z == 0).sum() + (p < t).sum()
            )

        results[name] = score(z, p, float(max(thresholds, key=f)))
        print(
            name,
            results[name]["macro"],
            round(time.perf_counter() - start, 2),
            flush=True,
        )
    winner = max(fitted, key=lambda n: (results[n]["macro"], -results[n]["brier"]))
    model = fitted[winner]
    t = results[winner]["threshold"]
    test, target, c, k = prepare(2025)
    assert k.isdisjoint(g | h)
    weights = model.predict_proba(grid)[:, 1]
    p = weights[encode(test)]
    assert np.allclose(p, model.predict_proba(test)[:, 1])
    metrics = score(target, p, t)
    rng = np.random.default_rng(42)
    importance = {}
    for i, key in enumerate(AXES):
        shuffled = test.copy()
        rng.shuffle(shuffled[:, i])
        importance[key] = metrics["auc"] - roc_auc_score(
            target, weights[encode(shuffled)]
        )
    bins = []
    for i in range(10):
        mask = np.minimum(9, (p * 10).astype(int)) == i
        if mask.any():
            bins.append(
                [int(mask.sum()), float(p[mask].mean()), float(target[mask].mean())]
            )
    print(winner, metrics, importance, a, b, c, flush=True)
    data = dict(
        axes=AXES,
        years=[a, b, c],
        winner=winner,
        validation=results,
        test=metrics,
        importance=importance,
        bins=bins,
        scores=weights.round(10).tolist(),
        support=counts(x).tolist(),
    )
    Path("web/model.json").write_text(
        json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n"
    )


if __name__ == "__main__":
    with threadpool_limits(limits=4):
        main()
