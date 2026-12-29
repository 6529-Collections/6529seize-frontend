"""Build the public reading copy from Alexandria's access CSV and evidence/lists."""
import csv
import hashlib
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "public/alexandria"
source, lists = map(Path, sys.argv[1:])
with source.open(encoding="utf-8-sig", newline="") as f:
    leads = list(csv.DictReader(f))
assert [int(r["id"]) for r in leads] == list(range(1, 2839))
with (root / "census.tsv").open("w", encoding="utf8", newline="") as f:
    for r in leads:
        values = [r[k] for k in ("id", "collection", "custodian")]
        assert all(v and not re.search(r"[\r\n\t]", v) for v in values)
        f.write("\t".join(values) + "\n")

entries = []
for n, name in enumerate(["lost-landscapes", "coronet", "commercials"]):
    lines = (lists / (name + ".tsv")).read_text(encoding="utf8").splitlines()
    assert lines[2] == "sha256\tsha1"
    for line in lines[3:]:
        assert re.fullmatch("[a-f0-9]{64}\t[a-f0-9]{40}", line)
        entries.append(line[:64] + str(n))
assert len(entries) == 11079
(root / "trials.txt").write_bytes(("\n".join(entries)+"\n").encode())
for file in ["census.tsv","trials.txt"]:
    print(file,hashlib.sha256((root/file).read_bytes()).hexdigest())
import math,collections
paths=collections.defaultdict(list)
counts=[1104,5954,4021]
seen=[0,0,0]
for line in (root/"trials.txt").read_text().splitlines():
    t=int(line[-1])
    k=seen[t];seen[t]+=1
    inner,outer=[(90,192),(216,429),(454,548)][t]
    radius=math.sqrt(inner**2+(outer**2-inner**2)*k/counts[t])
    angle=k*math.pi*(3-math.sqrt(5))
    x=round(560+radius*math.cos(angle))
    y=round(560+radius*math.sin(angle))
    paths[int(line[8],16)//4].append(f"M{x} {y}h1")
assert seen==counts
with (root/"rings.svg").open("w",encoding="utf8",newline="") as svg:
    svg.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 1120" stroke-linecap="round">\n')
    for k,color in enumerate(["#926433","#c89553","#efc77e","#ffedc5"]):
        for start in range(0,len(paths[k]),100):
            marks=''.join(paths[k][start:start+100])
            svg.write(f'<path stroke="{color}" stroke-width="{4+k}" d="{marks}"/>\n')
    svg.write('</svg>\n')
