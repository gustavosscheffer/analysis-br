"""
Builds public/geo/municipalities.json: SVG path strings for every Brazilian
municipality (keyed by IBGE code), used by the vote-model map.

    python3 scripts/build-municipal-map.py

Source: tbrugz/geodata-br (IBGE municipal mesh, CC0). Needs Node (runs
mapshaper through npx) — no Python packages beyond the standard library.

Some source polygons store islands as holes (e.g. Rio de Janeiro, Vitória);
those are turned into multipolygons before simplifying so the mainland
survives.
"""

import gzip
import json
import os
import subprocess
import tempfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE_URL = "https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-100-mun.json"
SOURCE = os.path.join(ROOT, ".cache", "geo", "br-mun.json")
OUT = os.path.join(ROOT, "public", "geo", "municipalities.json")
MAPSHAPER = "mapshaper@0.7.82"
WIDTH = 900


def area(ring):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]))) / 2


def rings(g):
    return g["coordinates"] if g["type"] == "Polygon" else [r for p in g["coordinates"] for r in p]


def mapshaper(src, args, dst):
    subprocess.run(
        ["npx", "-y", MAPSHAPER, src, *args, "-proj", "EPSG:5880", "-o", "format=geojson", dst],
        check=True,
        capture_output=True,
    )
    return {f["properties"]["id"]: f["geometry"] for f in json.load(open(dst))["features"] if f["geometry"]}


def main():
    if not os.path.exists(SOURCE):
        os.makedirs(os.path.dirname(SOURCE), exist_ok=True)
        urllib.request.urlretrieve(SOURCE_URL, SOURCE)

    data = json.load(open(SOURCE, encoding="utf-8"))
    for f in data["features"]:
        g = f["geometry"]
        if g["type"] == "Polygon" and len(g["coordinates"]) > 1:
            a = [area(r) for r in g["coordinates"]]
            if max(a[1:]) > a[0]:  # "holes" bigger than the outer ring are islands
                g["type"] = "MultiPolygon"
                g["coordinates"] = [[r] for r in g["coordinates"]]

    with tempfile.TemporaryDirectory() as tmp:
        fixed = os.path.join(tmp, "fixed.json")
        json.dump(data, open(fixed, "w"))
        simple = mapshaper(fixed, ["-clean", "-simplify", "4%", "keep-shapes"], os.path.join(tmp, "s.json"))
        detailed = mapshaper(fixed, ["-simplify", "30%", "keep-shapes"], os.path.join(tmp, "d.json"))

    xs = [x for g in simple.values() for r in rings(g) for x, _ in r]
    ys = [y for g in simple.values() for r in rings(g) for _, y in r]
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    scale = WIDTH / (maxx - minx)
    height = round((maxy - miny) * scale)

    def path(g, precision=1):
        out = []
        for r in rings(g):
            pts, last = [], None
            for x, y in r:
                p = (round((x - minx) * scale, precision), round((maxy - y) * scale, precision))
                if p != last:
                    pts.append(p)
                    last = p
            if len(pts) >= 3:
                out.append("M" + " ".join(f"{a:g} {b:g}" for a, b in pts) + "Z")
        return "".join(out)

    paths = {}
    for code, g in simple.items():
        p = path(g) or path(detailed.get(code, g), 2)  # tiny municipalities need more precision
        if p:
            paths[code] = p

    text = json.dumps({"viewBox": f"0 0 {WIDTH} {height}", "paths": paths}, separators=(",", ":"))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, "w").write(text)
    print(
        f"Pronto: {os.path.relpath(OUT, ROOT)} — {len(paths)} municípios, "
        f"{len(text) // 1024} KB ({len(gzip.compress(text.encode())) // 1024} KB comprimido)"
    )


if __name__ == "__main__":
    main()
