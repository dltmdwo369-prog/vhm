"""Build isolated VHM artifacts under ignored dist/. The legacy build is independent."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
EDUCATION = (
    "becom-c-elder-screening-checklist.pdf", "cad.pdf", "cancer.pdf",
    "constipation.pdf", "dialysis.pdf", "dkd-potassium.pdf", "dm.pdf", "elder-guide.pdf",
    "electrolyte.pdf", "htn.pdf", "lipid.pdf", "nurse-evidence.pdf", "oa.pdf", "spine.pdf",
)
FORMS = (
    "base-survey-p34.pdf", "sgds-k-short-form.pdf", "simple-survey-a4.pdf",
    "simple-survey-duplex.pdf", "simple-survey-p12.pdf", "survey-all-p1-4.pdf",
)
PUBLIC_FILES = frozenset(
    ["index.html", "public.js", "public.css", ".nojekyll"]
    + [f"education/{name}" for name in EDUCATION]
    + [f"forms/{name}" for name in FORMS]
)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def write(path, content):
    path.write_text(content, encoding="utf-8", newline="\n")


def build_public(output):
    datasets = {
        "HANDOUTS": json.loads(read("data/education.json"))["items"],
        "VHM_REFINED_NEEDS": json.loads(read("data/refined-needs.json")),
        "VHM_PUBLIC_REFERRALS": json.loads(read("data/public-referrals.json")),
    }
    for handout in datasets["HANDOUTS"]:
        if not re.fullmatch(r"[a-z0-9-]+", handout["id"]) or not re.fullmatch(r"#[a-fA-F0-9]{6}", handout["color"]):
            raise ValueError("Invalid public education identifier or color")
        if not re.fullmatch(r"[0-9]{2}", handout["number"]) or not all(type(n) is int for n in [handout["elderPage"], *handout["nursePages"]]):
            raise ValueError("Invalid public education page number")
    data = "\n".join(f"window.{key} = {json.dumps(value, ensure_ascii=False)};"
                     for key, value in datasets.items())
    sources = ("src/referral-model.js", "src/education.js", "src/workos-public.js")
    write(output / "public.js", data + "\n" + "\n".join(map(read, sources)))
    write(output / "public.css", read("ui-source/theme-v2.css") + "\n" + read("ui-source/workos-public.css"))
    write(output / "index.html", read("ui-source/Public.html"))
    write(output / ".nojekyll", "")
    for folder, names in (("education", EDUCATION), ("forms", FORMS)):
        (output / folder).mkdir()
        for name in names:
            shutil.copyfile(ROOT / folder / name, output / folder / name)
    actual = {p.relative_to(output).as_posix() for p in output.rglob("*") if p.is_file()}
    if actual != PUBLIC_FILES:
        raise RuntimeError("Unexpected Public output files")


def csp_hash(value):
    digest = base64.b64encode(hashlib.sha256(value.encode("utf-8")).digest()).decode("ascii")
    return f"'sha256-{digest}'"


def build_secure(output):
    template = read("ui-source/OfflineMemo.html")
    names = ("consultation-tab.js", "offline-memo-dictionary.js", "offline-memo-code.js", "offline-memo-ui.js")
    script = "\n" + "\n".join(read(f"src/{name}") for name in names) + "\n"
    if "</script" in script.lower():
        raise ValueError("Unexpected embedded script end tag")
    style = re.search(r"<style>(.*?)</style>", template, re.S).group(1)
    policy = ("default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; "
              f"script-src {csp_hash(script)}; style-src {csp_hash(style)}")
    html = template.replace("<!-- OFFLINE_CSP -->", f'<meta http-equiv="Content-Security-Policy" content="{policy}">')
    html = html.replace("<!-- OFFLINE_SCRIPT -->", f"<script>{script}</script>")
    write(output / "offline-memo.html", html)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=("public", "secure", "all"), default="all", nargs="?")
    target = parser.parse_args().target
    DIST.mkdir(exist_ok=True)
    for name, builder in (("public", build_public), ("secure", build_secure)):
        if target not in (name, "all"):
            continue
        with tempfile.TemporaryDirectory(dir=DIST) as temporary:
            staging = Path(temporary) / name
            staging.mkdir()
            builder(staging)
            destination = DIST / name
            if destination.exists():
                shutil.rmtree(destination)
            staging.rename(destination)
            print(f"Built {name} in {destination.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
