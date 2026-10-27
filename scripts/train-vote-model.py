"""
Vote model: predicts each municipality's 2nd-round vote share from its
socioeconomic profile (IBGE) and measures how well that works.

    python3 scripts/train-vote-model.py

Inputs (all local, produced by the other scripts):
  .cache/tse/...                     municipal results (npm run build:transfers)
  .cache/ibge/municipal-features.json  IBGE indicators (npm run fetch:municipal)
  .cache/geo/tse-ibge.json, municipios.csv  code mapping and coordinates
Output:
  src/data/vote-model.json

Requires numpy, pandas and scikit-learn (see scripts/requirements.txt).

Two feature sets are compared:
  socio  — only socioeconomic indicators (income, schooling, age, economy…)
  geo    — the same plus geography (region, latitude, longitude)
Each is fitted with a weighted linear regression (baseline) and gradient-boosted
trees. Every reported number is out-of-sample: each municipality is predicted by
a model that never saw it (5-fold cross-validation), and a harder test leaves a
whole state out at a time. The "surprise" map uses the socioeconomic model's
out-of-fold residuals: where the vote differed from what the profile suggests.
"""

from __future__ import annotations

import csv
import glob
import json
import math
import os
import sys
import urllib.request
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.inspection import partial_dependence
from sklearn.linear_model import Ridge
from sklearn.model_selection import GroupKFold, KFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, ".cache")
OUT = os.path.join(ROOT, "src", "data", "vote-model.json")
SEED = 2026

MAPPING_URL = "https://raw.githubusercontent.com/betafcc/Municipios-Brasileiros-TSE/master/municipios_brasileiros_tse.json"
COORDS_URL = "https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/csv/municipios.csv"

REGION = {
    **dict.fromkeys(["ac", "am", "ap", "pa", "ro", "rr", "to"], "Norte"),
    **dict.fromkeys(["al", "ba", "ce", "ma", "pb", "pe", "pi", "rn", "se"], "Nordeste"),
    **dict.fromkeys(["df", "go", "ms", "mt"], "Centro-Oeste"),
    **dict.fromkeys(["es", "mg", "rj", "sp"], "Sudeste"),
    **dict.fromkeys(["pr", "rs", "sc"], "Sul"),
}

# Feature name → (label shown on the site, unit)
SOCIO_FEATURES = {
    "income": ("Renda per capita (mediana)", "R$/mês"),
    "literacy": ("Alfabetização (15+)", "%"),
    "medianAge": ("Idade mediana", "anos"),
    "agingIndex": ("Índice de envelhecimento", "idosos por 100 jovens"),
    "urban": ("População urbana", "%"),
    "population": ("População", "habitantes"),
    "density": ("Densidade demográfica", "hab./km²"),
    "gdpPerCapita": ("PIB per capita", "R$/ano"),
    "agro": ("Peso da agropecuária", "% do valor adicionado"),
    "industry": ("Peso da indústria", "% do valor adicionado"),
    "publicAdmin": ("Peso do setor público", "% do valor adicionado"),
}
GEO_FEATURES = {
    "lat": ("Latitude", "graus"),
    "lon": ("Longitude", "graus"),
    "regionNorte": ("Região Norte", ""),
    "regionNordeste": ("Região Nordeste", ""),
    "regionCentroOeste": ("Região Centro-Oeste", ""),
    "regionSudeste": ("Região Sudeste", ""),
}
LOG_FEATURES = {"income", "population", "density", "gdpPerCapita"}


def fetch_cached(url: str, name: str) -> str:
    path = os.path.join(CACHE, "geo", name)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen(url, timeout=60) as r:
            open(path, "wb").write(r.read())
    return path


# ---------- data ----------


def load_results(code: str) -> dict[str, dict]:
    """Municipal results of one round, keyed by TSE municipality code."""
    out = {}
    pattern = os.path.join(CACHE, "tse", "oficial", "ele2026", code, "dados", "*", "*-u.json")
    for path in glob.glob(pattern):
        base = os.path.basename(path)
        uf, mun = base[:2], base[2:7]
        if not mun.isdigit():
            continue  # state/national files
        d = json.load(open(path, encoding="utf-8"))
        votes = {}
        for agr in d["carg"][0]["agr"]:
            for par in agr["par"]:
                for c in par["cand"]:
                    votes[c["n"]] = int(c["vap"])
        out[mun] = {
            "uf": uf,
            "votes": votes,
            "valid": int(d["v"]["vv"]),
            "electorate": int(d["e"]["te"]),
            "turnout": int(d["e"]["c"]),
        }
    return out


def build_frame() -> tuple[pd.DataFrame, dict]:
    features_path = os.path.join(CACHE, "ibge", "municipal-features.json")
    if not os.path.exists(features_path):
        sys.exit("Faltam os dados do IBGE: rode `npm run fetch:municipal` antes.")
    ibge = json.load(open(features_path, encoding="utf-8"))
    by_ibge = {m["ibge"]: m for m in ibge["municipalities"]}

    mapping = {
        str(r["codigo_tse"]).zfill(5): r
        for r in json.load(open(fetch_cached(MAPPING_URL, "tse-ibge.json"), encoding="utf-8"))
    }
    coords = {
        int(r["codigo_ibge"]): r
        for r in csv.DictReader(open(fetch_cached(COORDS_URL, "municipios.csv"), encoding="utf-8"))
    }

    round2 = load_results("6258")
    totals = {}
    for r in round2.values():
        for n, v in r["votes"].items():
            totals[n] = totals.get(n, 0) + v
    finalists = sorted(totals, key=totals.get, reverse=True)[:2]
    target = finalists[0]  # the most voted finalist; the other is 100 − this

    rows, dropped = [], []
    for tse, r in round2.items():
        m = mapping.get(tse)
        f = by_ibge.get(m["codigo_ibge"]) if m else None
        c = coords.get(m["codigo_ibge"]) if m else None
        two = r["votes"].get(finalists[0], 0) + r["votes"].get(finalists[1], 0)
        if not (m and f and c and two):
            dropped.append(tse)
            continue
        pop = f.get("population")
        gdp = f.get("gdp2023")
        row = {
            "tse": tse,
            "ibge": m["codigo_ibge"],
            "name": (f.get("name") or m["nome_municipio"]).rsplit(" - ", 1)[0],
            "uf": r["uf"],
            "region": REGION[r["uf"]],
            "capital": int(c["capital"]),
            "electorate": r["electorate"],
            "valid": r["valid"],
            "share": 100 * r["votes"].get(target, 0) / two,
            "income": f.get("incomeMedian"),
            "literacy": f.get("literacyPct"),
            "medianAge": f.get("medianAge"),
            "agingIndex": f.get("agingIndex"),
            "urban": f.get("urbanPct") if f.get("urbanPct") is not None else 0.0,
            "population": pop,
            "density": f.get("density"),
            "gdpPerCapita": gdp * 1000 / pop if gdp and pop else None,
            "agro": f.get("agroPct"),
            "industry": f.get("industryPct"),
            "publicAdmin": f.get("publicAdminPct"),
            "lat": float(c["latitude"]),
            "lon": float(c["longitude"]),
        }
        for reg in ["Norte", "Nordeste", "Centro-Oeste", "Sudeste"]:
            row["region" + reg.replace("-", "")] = int(row["region"] == reg)
        rows.append(row)

    df = pd.DataFrame(rows)
    missing = df[list(SOCIO_FEATURES)].isna().any(axis=1)
    dropped += df.loc[missing, "tse"].tolist()
    df = df[~missing].reset_index(drop=True)
    meta = {"finalists": finalists, "target": target, "dropped": len(dropped)}
    return df, meta


def design(df: pd.DataFrame, names: list[str]) -> np.ndarray:
    cols = []
    for n in names:
        v = df[n].astype(float).to_numpy()
        cols.append(np.log(np.maximum(v, 1e-6)) if n in LOG_FEATURES else v)
    return np.column_stack(cols)


# ---------- models ----------


def make_model(kind: str):
    if kind == "linear":
        return make_pipeline(StandardScaler(), Ridge(alpha=1.0))
    return HistGradientBoostingRegressor(
        max_iter=600,
        learning_rate=0.04,
        max_leaf_nodes=31,
        min_samples_leaf=25,
        l2_regularization=1.0,
        random_state=SEED,
    )


def fit(model, X, y, w):
    if isinstance(model, HistGradientBoostingRegressor):
        model.fit(X, y, sample_weight=w)
    else:
        model.fit(X, y, ridge__sample_weight=w)
    return model


def out_of_fold(kind, X, y, w, splits) -> np.ndarray:
    pred = np.zeros_like(y)
    for train, test in splits:
        pred[test] = fit(make_model(kind), X[train], y[train], w[train]).predict(X[test])
    return pred


def metrics(y, pred, w) -> dict:
    err = pred - y
    wm = np.average(y, weights=w)
    return {
        "mae": float(np.mean(np.abs(err))),  # p.p., each municipality counts the same
        "maeWeighted": float(np.average(np.abs(err), weights=w)),  # p.p., by electorate
        "r2": float(1 - np.average(err**2, weights=w) / np.average((y - wm) ** 2, weights=w)),
        "within5": float(np.mean(np.abs(err) <= 5)),  # share of municipalities within ±5 p.p.
    }


def permutation_importance(kind, X, y, w, splits, names, repeats=3) -> list[dict]:
    """Out-of-fold permutation importance: how much the weighted MAE grows when a feature is shuffled."""
    rng = np.random.default_rng(SEED)
    base_err = np.zeros(len(y))
    perm_err = {n: np.zeros(len(y)) for n in names}
    for train, test in splits:
        model = fit(make_model(kind), X[train], y[train], w[train])
        Xt = X[test]
        base_err[test] = np.abs(model.predict(Xt) - y[test])
        for j, n in enumerate(names):
            acc = np.zeros(len(test))
            for _ in range(repeats):
                Xp = Xt.copy()
                Xp[:, j] = rng.permutation(Xp[:, j])
                acc += np.abs(model.predict(Xp) - y[test])
            perm_err[n][test] = acc / repeats
    base = np.average(base_err, weights=w)
    out = [
        {"key": n, "increase": float(np.average(perm_err[n], weights=w) - base)}
        for n in names
    ]
    return sorted(out, key=lambda d: d["increase"], reverse=True)


def main():
    df, meta = build_frame()
    y = df["share"].to_numpy()
    w = df["valid"].to_numpy().astype(float)
    groups = df["uf"].to_numpy()
    print(f"{len(df)} municípios ({meta['dropped']} sem dados completos)")

    kfold = list(KFold(5, shuffle=True, random_state=SEED).split(df))
    by_state = list(GroupKFold(n_splits=27).split(df, groups=groups))

    sets = {"socio": list(SOCIO_FEATURES), "geo": list(SOCIO_FEATURES) + list(GEO_FEATURES)}
    results, preds = {}, {}
    for set_name, names in sets.items():
        X = design(df, names)
        for kind in ["linear", "boosting"]:
            p = out_of_fold(kind, X, y, w, kfold)
            ps = out_of_fold(kind, X, y, w, by_state)
            key = f"{set_name}-{kind}"
            preds[key] = p
            results[key] = {
                "features": set_name,
                "model": kind,
                "cv": metrics(y, p, w),
                "leaveStateOut": metrics(y, ps, w),
            }
            print(
                f"  {key:16} MAE {results[key]['cv']['mae']:.2f} p.p.  R² {results[key]['cv']['r2']:.3f}"
                f"  | estado fora: MAE {results[key]['leaveStateOut']['mae']:.2f}  R² {results[key]['leaveStateOut']['r2']:.3f}"
            )

    # Naive reference: everyone predicted with the national share
    naive = np.full_like(y, np.average(y, weights=w))
    results["naive"] = {"features": "none", "model": "national", "cv": metrics(y, naive, w)}

    names = sets["socio"]
    X = design(df, names)
    importance = permutation_importance("boosting", X, y, w, kfold, names)
    importance_geo = permutation_importance("boosting", design(df, sets["geo"]), y, w, kfold, sets["geo"])

    # Partial dependence of the socioeconomic model on its top features
    final = fit(make_model("boosting"), X, y, w)
    curves = []
    for item in importance[:6]:
        j = names.index(item["key"])
        lo, hi = np.percentile(X[:, j], [2, 98])
        grid = np.linspace(lo, hi, 25)
        pd_ = partial_dependence(
            final, X, [j], custom_values={j: grid}, method="brute", kind="average"
        )
        xs = np.exp(grid) if item["key"] in LOG_FEATURES else grid
        curves.append(
            {
                "key": item["key"],
                "x": [round(float(v), 3) for v in xs],
                "y": [round(float(v), 2) for v in pd_["average"][0]],
            }
        )

    residual = y - preds["socio-boosting"]
    df["predicted"] = preds["socio-boosting"]
    df["residual"] = residual

    # State aggregates (weighted by valid votes)
    states = []
    for uf, g in df.groupby("uf"):
        gw = g["valid"].to_numpy().astype(float)
        states.append(
            {
                "state": uf,
                "actual": round(float(np.average(g["share"], weights=gw)), 2),
                "predicted": round(float(np.average(g["predicted"], weights=gw)), 2),
                "residual": round(float(np.average(g["residual"], weights=gw)), 2),
                "municipalities": int(len(g)),
            }
        )

    municipalities = [
        {
            "tse": r.tse,
            "ibge": int(r.ibge),
            "name": r.name,
            "uf": r.uf,
            "pop": int(r.population),
            "valid": int(r.valid),
            "actual": round(float(r.share), 1),
            "predicted": round(float(r.predicted), 1),
            "lat": round(float(r.lat), 4),
            "lon": round(float(r.lon), 4),
        }
        for r in df.itertuples()
    ]

    labels = {**SOCIO_FEATURES, **GEO_FEATURES}
    output = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "target": meta["target"],
        "finalists": meta["finalists"],
        "observations": int(len(df)),
        "dropped": meta["dropped"],
        "nationalShare": round(float(np.average(y, weights=w)), 2),
        "features": {k: {"label": v[0], "unit": v[1]} for k, v in labels.items()},
        "models": results,
        "importance": {"socio": importance, "geo": importance_geo},
        "partialDependence": curves,
        "states": states,
        "municipalities": municipalities,
        "method": (
            "Gradient boosting (árvores de decisão em sequência) treinado com indicadores do Censo 2022 "
            "e do PIB dos Municípios, ponderado pelos votos válidos de cada município. Todas as métricas "
            "são fora da amostra: cada município é previsto por um modelo que não o viu (validação "
            "cruzada em 5 partes); no teste mais difícil, um estado inteiro fica de fora do treino."
        ),
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(output, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"Pronto: {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) // 1024} KB)")


if __name__ == "__main__":
    main()
