"""Sync the shared language code in a tool and optionally export one offline HTML file."""

import argparse
import base64
import re
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--tool", choices=("metronome", "tuner", "chords"), default="metronome")
parser.add_argument("--output", type=Path, help="destination for the self-contained offline edition")
args = parser.parse_args()
tool = root / "tools" / args.tool
index = tool / "index.html"

original = index.read_text(encoding="utf-8")
start = '<script id="publictools-language">'
before, marker, remainder = original.partition(start)
_, end, after = remainder.partition("</script>")
if not marker or not end:
    raise ValueError(f"Missing inline language script in {args.tool} HTML")
shared = (root / "catalog/language.js").read_text(encoding="utf-8").rstrip()
page = before + start + "\n" + shared + "\n  " + end + after
if page != original:
    index.write_text(page, encoding="utf-8")

if args.output:
    if args.output.resolve() == index.resolve():
        parser.error("Choose an output path separate from the hosted index")

    def embed_icon(match):
        icon = tool / urlsplit(match.group(1)).path
        data = base64.b64encode(icon.read_bytes()).decode("ascii")
        return 'href="data:image/png;base64,' + data + '"'

    offline = re.sub(r'href="(\./icons/[^"]+)"', embed_icon, page)
    offline = offline.replace('href="../../index.html"', 'href="https://valenity325.github.io/PublicTools/"')
    offline = re.sub(r'^  <link rel="manifest"[^>]*>\n', '', offline, flags=re.MULTILINE)
    args.output.write_text(offline, encoding="utf-8")
