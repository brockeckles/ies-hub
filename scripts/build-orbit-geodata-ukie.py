#!/usr/bin/env python3
"""build-orbit-geodata-ukie.py — regenerate ORBIT's UK & Ireland geography.

Writes tools/center-of-gravity/geo-ukie.js from open data:

  GB postcode districts   OS Code-Point Open (Open Government Licence v3)
                          https://api.os.uk/downloads/v1/products/CodePointOpen/downloads?area=GB&format=CSV&redirect
                          → mean of unit-postcode positions per outward code and per local authority
                            (BNG → WGS84 via pyproj). Pre-reduced to in/gb.json by the snippet in the
                            module docstring below.
  NI postcode districts   postcodes.io /outcodes/BT1…BT94 (ONS Postcode Directory, OGL) → in/bt.json
  UK population           ONS mid-year estimates by local authority via Nomis (OGL)
                          https://www.nomisweb.co.uk/api/v01/dataset/NM_2002_1.data.csv?geography=TYPE424&date=latest&gender=0&c_age=200&measures=20100
  Ireland population      CSO Census 2022, table FY003A, population by administrative county (CC BY 4.0)
                          https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/FY003A/CSV/1.0/en
  Ireland places          GeoNames IE dump (CC BY 4.0) https://download.geonames.org/export/dump/IE.zip
  UK towns                GeoNames GB dump (CC BY 4.0) https://download.geonames.org/export/dump/GB.zip
                          (unzip GB.txt → geonames_GB.txt)
  Eircode routing keys    routing-key → area town list (Wikipedia, "List of Eircode routing areas in
                          Ireland"); Eircode publishes no open centroid file, so each key is placed at
                          its area town (GeoNames).

Usage:  python3 scripts/build-orbit-geodata-ukie.py <input-dir>
        (input dir holds gb.json, bt.json, nomis_lad_pop.csv, cso_fy003a.csv, geonames_IE.txt,
         eircode_keys.txt). Requires: pyproj only for the gb.json reduction step.
"""
import csv, json, sys, collections, math

src = sys.argv[1] if len(sys.argv) > 1 else 'in'
gb = json.load(open(f'{src}/gb.json'))
bt = json.load(open(f'{src}/bt.json'))

# ---------- outward codes ----------
outcodes = {k: [round(v[0], 4), round(v[1], 4)] for k, v in gb['outcodes'].items() if k}
for k, v in bt.items():
    outcodes[k] = [v[0], v[1]]

# ---------- UK population by local authority ----------
LAD_RENAMES = {'E08000016': 'E08000038', 'E08000019': 'E08000039'}  # Barnsley, Sheffield (2023 code changes)
nomis = list(csv.DictReader(open(f'{src}/nomis_lad_pop.csv')))
pop_year = nomis[0]['DATE_NAME']
ni_cent = collections.defaultdict(list)
for k, v in bt.items():
    if v[2]:
        ni_cent[v[2][0]].append((v[0], v[1]))
uk_nodes, uk_lads = [], []
for r in nomis:
    code = LAD_RENAMES.get(r['GEOGRAPHY_CODE'], r['GEOGRAPHY_CODE'])
    name, pop = r['GEOGRAPHY_NAME'], int(r['OBS_VALUE'])
    if code.startswith('N'):
        pts = ni_cent.get(name)
        if not pts:
            print('NI LAD without outcodes:', name); continue
        lat = sum(p[0] for p in pts) / len(pts); lng = sum(p[1] for p in pts) / len(pts)
        nation = 'NI'
    else:
        c = gb['lad'].get(code)
        if not c:
            print('GB LAD without postcodes:', code, name); continue
        lat, lng = c
        nation = 'GB'
    uk_nodes.append([round(lat, 4), round(lng, 4), pop, nation, name])
    uk_lads.append([name, round(lat, 4), round(lng, 4)])

# ---------- Ireland ----------
cso = {}
for r in csv.reader(open(f'{src}/cso_fy003a.csv', encoding='utf-8-sig')):
    if len(r) > 9 and r[0] == 'FY003AC01' and r[5] == 'Both sexes' and r[7] != 'Ireland':
        cso[r[7].replace('  ', ' ')] = int(r[9])
# CSO council → GeoNames admin2 code (IE.txt column 12)
COUNCIL_ADM2 = {
  'Carlow County Council': '01', 'Dublin City Council': '33', 'Dún Laoghaire Rathdown County Council': '34',
  'Fingal County Council': '35', 'South Dublin County Council': '39', 'Kildare County Council': '12',
  'Kilkenny County Council': '13', 'Laois County Council': '15', 'Longford County Council': '18',
  'Louth County Council': '19', 'Meath County Council': '21', 'Offaly County Council': '23',
  'Westmeath County Council': '29', 'Wexford County Council': '30', 'Wicklow County Council': '31',
  'Clare County Council': '03', 'Cork City Council': '32', 'Cork County Council': '04', 'Kerry County Council': '11',
  'Limerick City & County Council': '42', 'Tipperary County Council': '26', 'Waterford City & County Council': '44',
  'Galway City Council': '36', 'Galway County Council': '10', 'Leitrim County Council': '14',
  'Mayo County Council': '20', 'Roscommon County Council': '24', 'Sligo County Council': '25',
  'Cavan County Council': '02', 'Donegal County Council': '06', 'Monaghan County Council': '22',
}
places = []       # populated places (P class), any population
alt_names = []
adm2_pt = {}
for line in open(f'{src}/geonames_IE.txt', encoding='utf-8'):
    c = line.rstrip('\n').split('\t')
    if len(c) < 15:
        continue
    name, lat, lng, fclass, fcode, adm2, pop = c[1], float(c[4]), float(c[5]), c[6], c[7], c[11], int(c[14] or 0)
    if fclass == 'A' and fcode == 'ADM2':
        adm2_pt[adm2] = (lat, lng)
    if fclass == 'P':
        places.append((name, lat, lng, adm2, pop))
        alt_names.append((name, c[2], c[3], lat, lng, adm2, pop))
ie_nodes = []
for council, total in cso.items():
    code = COUNCIL_ADM2.get(council)
    if code is None:
        print('Unmapped council:', council); continue
    towns = [p for p in places if p[3] == code and p[4] >= 1000]
    # GeoNames town populations can exceed the council total in Dublin (overlapping places):
    # scale town shares to at most 85% of the council, the rest sits at the population centroid.
    tsum = sum(t[4] for t in towns)
    scale = min(1.0, 0.85 * total / tsum) if tsum else 0
    assigned = 0
    for t in towns:
        p = int(round(t[4] * scale))
        if p <= 0: continue
        ie_nodes.append([round(t[1], 4), round(t[2], 4), p, 'IE', t[0]])
        assigned += p
    rest = total - assigned
    if rest > 0:
        if towns:
            lat = sum(t[1] * t[4] for t in towns) / tsum; lng = sum(t[2] * t[4] for t in towns) / tsum
        else:
            lat, lng = adm2_pt.get(code, (53.4, -7.9))
        ie_nodes.append([round(lat, 4), round(lng, 4), rest, 'IE', council.replace(' County Council', '').replace(' City Council', ' City').replace(' City & County Council', '')])

# ---------- Eircode routing keys ----------
by_name = {}
EIR_ALIASES = {'caherciveen': 'cahersiveen', 'muine bheag': 'bagenalstown', 'little island': 'glanmire'}
for a in sorted(alt_names, key=lambda x: -x[6]):
    rec = (a[0], a[3], a[4], a[5], a[6])
    for n in [a[0], a[1]] + [x for x in a[2].split(',') if x]:
        by_name.setdefault(n.strip().lower(), rec)
eir = {}
for line in open(f'{src}/eircode_keys.txt'):
    key, town = line.strip().split(',', 1)
    p = by_name.get(town.lower()) or by_name.get(EIR_ALIASES.get(town.lower(), ''))
    if not p:
        print('Eircode town not found:', key, town); continue
    eir[key] = [round(p[1], 4), round(p[2], 4), town]
ie_places = [[p[0], round(p[1], 4), round(p[2], 4)] for p in places if p[4] >= 1000]

# UK towns ≥ 2,000 people (GeoNames GB, populated places). One entry per name:
# the most populous wins (Newport, Wales over Newport, Isle of Wight).
uk_best = {}
for line in open(f'{src}/geonames_GB.txt', encoding='utf-8'):
    c = line.rstrip('\n').split('\t')
    if len(c) < 15 or c[6] != 'P':
        continue
    pop = int(c[14] or 0)
    if pop < 2000:
        continue
    k = c[1].lower()
    if k not in uk_best or pop > uk_best[k][3]:
        uk_best[k] = (c[1], float(c[4]), float(c[5]), pop)
uk_places = sorted(([n, round(a, 3), round(b, 3), max(1, round(pop / 1000))] for n, a, b, pop in uk_best.values()),
                   key=lambda r: -r[3])

out = f'''/**
 * ORBIT — UK & Ireland geography. GENERATED by scripts/build-orbit-geodata-ukie.py — do not edit.
 * Sources (all open):
 *  - GB postcode districts: OS Code-Point Open, mean unit-postcode position per outward code
 *    (contains OS data © Crown copyright and database right; Open Government Licence v3.0).
 *  - NI postcode districts: postcodes.io (ONS Postcode Directory; OGL).
 *  - UK population: ONS mid-{pop_year} estimates by local authority, via Nomis (OGL).
 *  - Ireland population: CSO Census 2022, table FY003A (CC BY 4.0).
 *  - UK towns, Ireland places + Eircode area towns: GeoNames (CC BY 4.0). Eircode keys are placed at their
 *    routing-area town: Eircode publishes no open centroid file.
 * Pure data: safe under bare Node.
 * @module tools/center-of-gravity/geo-ukie
 */
export const UKIE_SOURCES = 'OS Code-Point Open (OGL), ONS mid-{pop_year} population via Nomis (OGL), CSO Census 2022 (CC BY 4.0), GeoNames (CC BY 4.0)';
/** Outward code → [lat, lng]. {len(outcodes)} districts (GB + NI). */
export const UK_OUTCODES = {json.dumps(outcodes, separators=(',', ':'))};
/** Eircode routing key → [lat, lng, area town]. */
export const EIRCODE_KEYS = {json.dumps(eir, separators=(',', ':'), ensure_ascii=False)};
/** UK local authority districts [name, lat, lng] — for name lookup. */
export const UK_LADS = {json.dumps(uk_lads, separators=(',', ':'), ensure_ascii=False)};
/** UK towns ≥ 2,000 people [name, lat, lng, population in thousands], largest first — name lookup + site labels. */
export const UK_PLACES = {json.dumps(uk_places, separators=(',', ':'), ensure_ascii=False)};
/** Irish towns ≥ 1,000 people [name, lat, lng] — for name lookup. */
export const IE_PLACES = {json.dumps(ie_places, separators=(',', ':'), ensure_ascii=False)};
/** Population demand nodes [lat, lng, population, 'GB'|'NI'|'IE', label]. */
export const UKIE_POPULATION_NODES = {json.dumps(uk_nodes + ie_nodes, separators=(',', ':'), ensure_ascii=False)};
'''
open('tools/center-of-gravity/geo-ukie.js', 'w', encoding='utf-8').write(out)
print(f'geo-ukie.js: {len(outcodes)} outcodes, {len(eir)} Eircode keys, {len(uk_nodes)} UK + {len(ie_nodes)} IE nodes; '
      f'UK pop {sum(n[2] for n in uk_nodes):,}, IE pop {sum(n[2] for n in ie_nodes):,}; {len(out)//1024} KB')
