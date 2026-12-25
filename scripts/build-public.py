"""공개 조회 응답을 검증한 뒤 GitHub Pages용 스냅샷을 생성합니다."""
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SIZES = {"notice": 5, "world": 4, "archive": 4, "characters": 8, "etc": 4}
IMAGE_ID = r"[1-9]\d{0,6}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}"
PHOTO = re.compile(rf"archive-photo/({IMAGE_ID})(?![\w-])")
REVISION = re.compile(r"initial|[a-f0-9-]{36}")
SECRET = re.compile(r"github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----")


def read(url, limit=12_000_000):
    for attempt in range(3):
        try:
            with urlopen(url, timeout=45) as response:
                content = response.read(limit + 1)
            if len(content) > limit:
                raise ValueError("공개 파일 크기 제한 초과")
            return content
        except HTTPError as error:
            if error.code < 500 and error.code != 429:
                raise
            if attempt == 2:
                raise
        except OSError:
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()


def public_records(feed):
    rows = {}
    for section, width in SIZES.items():
        entries = feed.get(section)
        if not isinstance(entries, list):
            raise ValueError(f"공개 목록 누락: {section}")
        rows[section] = []
        seen = set()
        for entry in entries:
            fields, identifier = entry["fields"], entry["id"]
            if (not isinstance(identifier, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", identifier)
                    or identifier in seen or not isinstance(fields, list) or len(fields) != width
                    or not all(isinstance(value, str) for value in fields)):
                raise ValueError(f"공개 글 형식 오류: {section}")
            seen.add(identifier)
            if any(SECRET.search(value) for value in fields):
                raise ValueError(f"공개 글에 인증정보가 포함됨: {section}")
            fields = fields.copy()
            if section == "characters":
                fields[4] = re.sub(r"(?m)^ {0,3}\[프로필 미리보기 [\w-]+\]: <data:image/webp;base64,[^\n>]+>[ \t]*\n?", "", fields[4])
            item = {"id": identifier, "fields": fields}
            for key, limit in (("boardPin", 4), ("homePin", {"world": 3, "characters": 4}.get(section, 0))):
                rank = entry.get(key)
                if type(rank) is int and 1 <= rank <= limit:
                    item[key] = rank
            rows[section].append(item)
    banner = feed.get("homeBanner")
    rows["homeBanner"] = None
    if banner is not None:
        src, alt = banner["src"], banner["alt"]
        if not isinstance(src, str) or not isinstance(alt, str) or not re.fullmatch(rf"archive-photo/{IMAGE_ID}", src) or SECRET.search(alt):
            raise ValueError("공개 배너 형식 오류")
        rows["homeBanner"] = {"src": src, "alt": alt}
    return rows


def webp(content):
    if (len(content) < 20 or content[:4] != b"RIFF" or content[8:12] != b"WEBP"
            or int.from_bytes(content[4:8], "little") + 8 != len(content)):
        raise ValueError("공개 이미지 파일 손상")
    return content


def export_images(source, pages, ids, out):
    if not ids:
        return
    folder = out / "media"
    folder.mkdir()

    def export_batch(batch):
        missing = []
        for identifier in batch:
            try:
                content = webp(read(f"{pages}media/{identifier}.webp", 2_000_000))
            except (OSError, ValueError):
                missing.append(identifier)
            else:
                (folder / f"{identifier}.webp").write_bytes(content)
        if missing:
            query = urlencode({"images": ",".join(missing)})
            result = json.loads(read(f"{source}?{query}"))["images"]
            for identifier in missing:
                if identifier not in result:
                    raise ValueError(f"공개 이미지 조회 실패: {identifier}")
                content = webp(base64.b64decode(result[identifier], validate=True))
                (folder / f"{identifier}.webp").write_bytes(content)

    groups = [ids[i:i+3] for i in range(0, len(ids), 3)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(export_batch, groups))


def build():
    config = json.loads((ROOT / "scripts/public-source.json").read_bytes())
    source, pages = config["source"], config["pages"]
    feed = json.loads(read(f"{source}?snapshot=1"))
    revision = feed.get("revision", "")
    if not isinstance(revision, str) or not REVISION.fullmatch(revision):
        raise ValueError("공개 조회 배포에서 스냅샷 버전을 제공해야 합니다.")
    records = public_records(feed)
    encoded = json_bytes(records)
    version = hashlib.sha256(encoded).hexdigest()

    out = ROOT / "_site"
    out.mkdir()
    for name in ("index.html", "design-core.css", "archive.css", "design-system.css",
                 "archive-media.js", "archive-public-media.js", "archive-order.js",
                 "character-profile.js", "public-shell-sw.js"):
        shutil.copy(ROOT / name, out / name)
    for directory in ("vendor", "apps-script"):
        for file in sorted((ROOT / directory).iterdir()):
            if file.suffix in {".js", ".css"}:
                path = out / directory / file.name
                path.parent.mkdir(exist_ok=True)
                shutil.copy(file, path)
    signature = hashlib.sha256(json_bytes([version, revision, 1]))
    for file in sorted(out.rglob("*")):
        if file.is_file():
            signature.update(json_bytes([file.relative_to(out).as_posix(), hashlib.sha256(file.read_bytes()).hexdigest()]))
    release = signature.hexdigest()
    try:
        current = json.loads(read(pages + "publication.json", 8192))
    except (OSError, ValueError):
        current = {}
    unchanged = isinstance(current, dict) and current.get("release") == release
    if not unchanged:
        ids = set()
        for section in SIZES:
            for row in records[section]:
                for field in row["fields"]:
                    ids.update(PHOTO.findall(field))
        if records["homeBanner"]:
            ids.update(PHOTO.findall(records["homeBanner"]["src"]))
        export_images(source, pages, sorted(ids), out)
        if json.loads(read(f"{source}?revision=1")).get("revision") != revision:
            raise ValueError("배포 준비 중 원본이 바뀌었습니다. 최신 저장 요청으로 다시 배포해 주세요.")
        (out / "public-data.json").write_bytes(json_bytes({"schema": 1, "version": version, "records": records}))
        (out / "publication.json").write_bytes(json_bytes({
            "revision": revision, "release": release, "publishedAt": int(time.time() * 1000),
        }))
    if output := os.environ.get("GITHUB_OUTPUT"):
        with open(output, "a") as file:
            file.write(f"changed={str(not unchanged).lower()}\n")
    print(f"공개 JSON {len(encoded):,} B, 게시물 {sum(len(records[section]) for section in SIZES)}건, 변경 {'없음' if unchanged else '있음'}")


if __name__ == "__main__":
    build()
