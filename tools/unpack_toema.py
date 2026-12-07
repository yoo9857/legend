"""레전드 zip(디스크 4)에서 소리, 맵, 타일, 아이템 번호표, 목록을 푼다.

대사·스크립트, 배포 문구, 실행 파일, 치트 문구는 저장하지 않는다.
시놉시스.txt 는 이 스크립트가 만들지 않는다.
"""
import json
import re
import struct
import zipfile
from pathlib import Path

ZIP_PATH = Path(r"C:\Users\hanbi\Downloads\240BE13C5595FFFB30.zip")
OUT = Path(r"C:\legend\assets")

ROLE = {
    "gos": "스프라이트",
    "bmp": "그림",
    "pcx": "그림",
    "sf5": "월드맵",
    "sf6": "월드맵",
    "map": "맵",
    "til": "타일",
    "evt": "이벤트",
    "wav": "소리",
    "txt": "글",
    "exe": "프로그램",
    "006": "세이브",
}

# 실행 파일이 맵 다음에 타일 이름을 읽는다.
TILESET = {}
for name in (
    [f"a{i}" for i in range(1, 16)] + [f"t{i}" for i in range(1, 5)]
):
    TILESET[name] = "st1.til"
for name in [f"b{i}" for i in range(1, 9)] + ["t5", "t6"]:
    TILESET[name] = "st2.til"
for name in [f"c{i}" for i in range(1, 6)] + [f"d{i}" for i in range(1, 15)]:
    TILESET[name] = "st3.til"

BGM = {"11", "12", "13", "14", "15", "16", "prologue", "end1", "end2", "end-na2"}


def dec_name(name: str) -> str:
    try:
        return name.encode("cp437").decode("cp949")
    except Exception:
        return name


def read_entries(raw: bytes) -> list[dict]:
    eocd = raw.rfind(b"PK\x05\x06")
    _, _, _, _, cd_size, cd_off, _ = struct.unpack_from("<HHHHIIH", raw, eocd + 4)
    off = cd_off
    entries = []
    while off < cd_off + cd_size:
        (
            _vm, _vn, flag, method, _time, _date, crc, csize, usize,
            nlen, elen, comlen, diskno, _ia, _ea, local,
        ) = struct.unpack_from("<HHHHHHIIIHHHHHII", raw, off + 4)
        name = raw[off + 46 : off + 46 + nlen].decode("cp949", "replace")
        entries.append(
            dict(name=name, flag=flag, method=method, crc=crc, csize=csize,
                 usize=usize, diskno=diskno, local=local)
        )
        off += 46 + nlen + elen + comlen
    return entries


def ext_of(name: str) -> str:
    base = name.rsplit("/", 1)[-1]
    if "." not in base:
        return ""
    return base.rsplit(".", 1)[-1].lower()


def group_of(name: str, ext: str) -> str:
    base = name.rsplit("/", 1)[-1]
    stem = base.rsplit(".", 1)[0].lower()
    if ext == "wav":
        if stem in BGM:
            return "배경음"
        if stem.startswith("lee-"):
            return "이림"
        if stem.startswith("kusa-"):
            return "쿠사"
        if stem.startswith("ren-"):
            return "레닝"
        return "효과"
    if ext == "gos":
        if stem.startswith("enemy-"):
            return "적"
        if stem.startswith(("leelim", "kusa", "rining")):
            return "주인공"
        if stem.startswith("fly-") or stem in {"arrow", "arrow0", "shot-a", "shot-a0"}:
            return "투사체"
        return "기타"
    if ext == "map":
        key = stem
        return TILESET.get(key, "")
    return ""


def dest_for(name: str, ext: str) -> Path | None:
    base = name.rsplit("/", 1)[-1]
    if ext == "map":
        return OUT / "맵" / base
    if ext == "til":
        return OUT / "타일" / base
    if ext == "evt":
        return OUT / "이벤트" / base
    if ext == "txt":
        return OUT / "글" / base
    if ext == "exe":
        return OUT / "프로그램" / base
    if ext == "wav":
        return OUT / "소리" / group_of(name, ext) / base
    return None


SAVE_EXT = {"wav", "map", "til"}

OMIT_WHY = {
    "evt": "대사·스크립트는 저장하지 않음",
    "exe": "실행 파일은 저장하지 않음",
    "006": "세이브는 저장하지 않음",
}


def item_table_text(src: str) -> str:
    lines = src.splitlines()
    seals = []
    for line in lines:
        m = re.match(r"퇴마전설(.+?)(?:이|가)봉인에서풀리다\s*-\s*(.+)", line.strip())
        if not m:
            continue
        reward = m.group(2).strip()
        reward = re.sub(r"(을|를)?\s*(얻음|획득)$", "", reward).strip()
        seals.append(f"{m.group(1).strip()} → {reward}")
    magic = [
        line.strip()
        for line in lines
        if "봉인술" in line or line.strip().startswith("10:회복술")
    ]
    start = next(i for i, line in enumerate(lines) if line.startswith("아이템 코드"))
    body = ["아이템 코드", *lines[start + 1 :]]
    table = "\n".join(body).rstrip()
    parts = [
        "봉인된 이름",
        *seals,
        "표의 91번은 압흑의갑옷으로 적혀 있다.",
        "",
        "마법 번호",
        *magic,
        "",
        table,
        "",
    ]
    return "\n".join(parts)


def main() -> None:
    raw = ZIP_PATH.read_bytes()
    entries = read_entries(raw)
    z = zipfile.ZipFile(ZIP_PATH)
    by_name = {dec_name(i.filename): i for i in z.infolist()}

    catalog = []
    written = {"wav": 0, "map": 0, "til": 0}
    for e in entries:
        ext = ext_of(e["name"])
        present = e["diskno"] == 4 and e["usize"] > 0
        rel = e["name"].split("/", 1)[-1]
        base = rel.rsplit("/", 1)[-1]
        item = {
            "path": rel.replace("\\", "/"),
            "ext": ext,
            "role": ROLE.get(ext, "기타"),
            "group": group_of(e["name"], ext),
            "disk": e["diskno"],
            "present": present,
            "bytes": e["usize"],
            "crc32": f"{e['crc']:08x}",
        }
        if ext == "map":
            item["tileset"] = TILESET.get(base.split(".")[0].lower(), "")
        if ext == "txt" and "치트" in base:
            item["omitted"] = "치트 문구는 저장하지 않음. 번호만 글/아이템번호표.txt"
        elif ext == "txt":
            item["omitted"] = "배포 문구는 저장하지 않음"
        elif ext in OMIT_WHY:
            item["omitted"] = OMIT_WHY[ext]
        if not present or "omitted" in item:
            catalog.append(item)
            continue
        if ext not in SAVE_EXT:
            item["omitted"] = "저장하지 않음"
            catalog.append(item)
            continue
        data = z.read(by_name[e["name"]])
        if len(data) != e["usize"]:
            raise SystemExit(f"size {e['name']}")
        dest = dest_for(e["name"], ext)
        if dest is None:
            raise SystemExit(f"no dest {e['name']}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        item["saved"] = str(dest.relative_to(OUT)).replace("\\", "/")
        catalog.append(item)
        written[ext] += 1
        if ext == "txt" and "치트" in base:
            raise SystemExit("cheat txt must not be saved")

    cheat = next(e for e in entries if "치트" in e["name"])
    cheat_src = z.read(by_name[cheat["name"]]).decode("cp949")
    table_path = OUT / "글" / "아이템번호표.txt"
    table_path.parent.mkdir(parents=True, exist_ok=True)
    table_path.write_text(item_table_text(cheat_src), encoding="utf-8", newline="\n")

    (OUT / "목록.json").write_text(
        json.dumps(
            {
                "game": "레전드",
                "source": str(ZIP_PATH),
                "note": (
                    "5분할 zip의 4번 디스크만 이 파일에 있다. "
                    "소리, 맵 t1–t6, 타일 ST3, 아이템 번호표를 저장했다. "
                    "t1–t4는 st1.til, t5–t6는 st2.til, ST3.Til은 c·d 맵용이라 이 조각 안에서는 짝이 없다. "
                    "대사·스크립트, 배포 문구, 실행 파일은 저장하지 않았다. "
                    "시놉시스.txt는 sam.evt와 under.evt의 줄거리만 적었다."
                ),
                "files": catalog,
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(
        f"saved wav {written['wav']} map {written['map']} til {written['til']} "
        f"catalog {len(catalog)}"
    )


if __name__ == "__main__":
    main()
