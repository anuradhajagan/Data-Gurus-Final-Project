"""Build the country outlines used by the world maps (Figures 1 and 2).

Downloads Natural Earth's 1:110m country boundaries (public domain) and writes a
small GeoJSON to data/world_countries.geojson with only what the maps need:

  id    ISO 3166-1 alpha-3 code, matching the World Bank "code" column
  name  Natural Earth's short country name

It also:
  - drops Antarctica (no electricity data, and it takes up a lot of the map)
  - rounds coordinates to 2 decimals to keep the file small
  - reverses ring order to clockwise, which is what d3-geo expects
    (Natural Earth uses the GeoJSON spec's counter-clockwise order; d3 would
    otherwise fill the whole globe *outside* each country)

Standard library only. Run from the project root:  python3 scripts/prepare_map.py
"""

import csv
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "world_countries.geojson"
URL = ("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/"
       "v5.1.2/geojson/ne_110m_admin_0_countries.geojson")

# Natural Earth codes that differ from the World Bank's.
CODE_FIXES = {"KOS": "XKX"}  # Kosovo


def iso3(props):
    # ISO_A3 is "-99" for a few countries (e.g. France, Norway); fall back to ADM0_A3.
    code = props.get("ISO_A3")
    if not code or code == "-99":
        code = props.get("ADM0_A3")
    return CODE_FIXES.get(code, code)


def signed_area(ring):
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:]))


def clean_ring(ring, outer):
    ring = [[round(x, 2), round(y, 2)] for x, y in ring]
    # Drop consecutive duplicates created by rounding.
    ring = [p for i, p in enumerate(ring) if i == 0 or p != ring[i - 1]]
    # d3-geo: outer rings clockwise (negative signed area), holes counter-clockwise.
    if (signed_area(ring) > 0) == outer:
        ring.reverse()
    return ring


def clean_polygon(rings):
    cleaned = [clean_ring(r, outer=(i == 0)) for i, r in enumerate(rings)]
    # Rounding can collapse a tiny island or hole to under 4 points, which d3 can't draw.
    if len(cleaned[0]) < 4:
        return None
    return [cleaned[0]] + [r for r in cleaned[1:] if len(r) >= 4]


def main():
    with urllib.request.urlopen(URL) as resp:
        source = json.load(resp)

    features = []
    for f in source["features"]:
        props = f["properties"]
        if props.get("ADM0_A3") == "ATA":
            continue
        geom = f["geometry"]
        polygons = ([geom["coordinates"]] if geom["type"] == "Polygon"
                    else geom["coordinates"])
        polygons = [p for p in map(clean_polygon, polygons) if p]
        if not polygons:
            continue
        features.append({
            "type": "Feature",
            "id": iso3(props),
            "properties": {"name": props.get("NAME")},
            "geometry": ({"type": "Polygon", "coordinates": polygons[0]} if len(polygons) == 1
                         else {"type": "MultiPolygon", "coordinates": polygons}),
        })

    features.sort(key=lambda f: f["id"])
    OUT.write_text(json.dumps({"type": "FeatureCollection", "features": features},
                              separators=(",", ":")))

    # Report shapes that won't match a country in the electricity data.
    with open(ROOT / "data" / "electricity_access.csv", encoding="utf-8", newline="") as fh:
        data_codes = {r["code"] for r in csv.DictReader(fh)}
    unmatched = sorted(f'{f["id"]} ({f["properties"]["name"]})'
                       for f in features if f["id"] not in data_codes)

    print(f"Wrote {len(features)} countries to {OUT.relative_to(ROOT)} "
          f"({OUT.stat().st_size // 1024} KB)")
    print(f"Shapes with no electricity data (drawn as 'no data'): {', '.join(unmatched) or 'none'}")


if __name__ == "__main__":
    main()
