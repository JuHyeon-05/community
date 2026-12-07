"""방문자에게 필요한 파일과 명시적으로 허용된 공개 목록만 배포한다."""
import json
import os
import re
import shutil
import time
from pathlib import Path
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
out = root / "_site"
out.mkdir(exist_ok=False)
for name in ["index.html", "design-core.css", "archive.css", "design-system.css",
             "archive-media.js", "archive-order.js", "character-profile.js", "public-shell-sw.js"]:
    shutil.copy(root / name, out / name)
for name in ["vendor", "apps-script"]:
    for source in (root / name).glob("*"):
        if source.suffix in {".js", ".css"}:
            destination = out / name / source.name
            destination.parent.mkdir(exist_ok=True)
            shutil.copy(source, destination)
html = (out / "index.html").read_text()
url = re.search(r"const endpoint='([^']+)'", html)[1]
sizes = {"notice": 5, "world": 4, "archive": 4, "characters": 8, "etc": 4}
allowed = json.loads(os.environ.get("PUBLIC_STATIC_IDS") or '{"notice":["0"]}')
if not isinstance(allowed, dict) or any(k not in sizes or not isinstance(v,list) or
        not all(isinstance(i,str) for i in v) for k,v in allowed.items()):
    raise ValueError("정적 배포 허용 목록 형식을 확인하세요.")
with urlopen(url, timeout=60) as response:
    feed = json.load(response)
snapshot = {}
for section, size in sizes.items():
    ids = set(allowed.get(section, []))
    snapshot[section] = []
    for row in feed.get(section, []):
        if row["id"] in ids:
            fields = row["fields"]
            if len(fields) != size or not all(isinstance(x,str) for x in fields):
                raise ValueError("공개 필드 형식 오류")
            item = {"id": row["id"], "fields": fields}
            for key in ("boardPin", "homePin"):
                if type(row.get(key)) is int and 1 <= row[key] <= 4:
                    item[key] = row[key]
            snapshot[section].append(item)
# 오래된 정적 파일을 API의 최신 응답으로 오인하지 않도록 버전은 따로 저장하지 않는다.
(out / "public-data.json").write_text(json.dumps({"generatedAt":int(time.time()*1000),"records":snapshot}, ensure_ascii=False))
if any(snapshot.values()):
    (out / "index.html").write_text(html.replace("const hasSnapshot=false;", "const hasSnapshot=true;"))
