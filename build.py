"""Run python3 build.py to refresh the inline mobile bundle in index.html."""
import base64
from pathlib import Path
import re

root = Path(__file__).resolve().parent
page = root / "index.html"
html = page.read_text("utf-8")


def replace_block(name, body):
    global html
    begin, end = "<!-- " + name + " -->", "<!-- /" + name + " -->"
    a, tail = html.split(begin)
    _, b = tail.split(end)
    html = a + begin + "\n" + body + "\n" + end + b


def data_url(mime, data):
    return "data:" + mime + ";base64," + base64.b64encode(data).decode("ascii")


def source(path):
    return (root / path).read_text("utf-8")


def inline(name):
    js = source(name)
    assert "</script" not in js.lower()
    return "<script>\n" + js + "\n</script>"


# Keep the welcome card's vector art visible even if the full title artwork is slow.
letter = re.sub(r'<image id="wordmark"[^>]*>', '', source("assets/letter.svg"))
urls = {k: data_url('image/svg+xml', s.encode('utf8')) for k, s in
        [('letter', letter), ('flower', source("assets/flower.svg")), ('hug', source("assets/hug.svg"))]}
for k, url in urls.items():
    html, count = re.subn(r'(data-art="' + k + r'" (?:src|href)=")[^"]*"', lambda m:m[1] + url + '"', html)
    assert count

replace_block("style", "<style>\n" + source('style.css') + "\n</style>")
replace_block("boot", inline("boot.js"))
# The scanner starts before the main portrait at the end of the response.
portrait = data_url("image/png", (root / "assets/img_kid7.png").read_bytes())
scripts = [inline(f + ".js") for f in ("chime", "tracker", "actor", "app")]
blink = data_url("image/png", (root / "assets/blink.png").read_bytes())
scripts.append('<script>FlowerActor.mount("' + portrait + '","' + blink + '");</script>')
replace_block("bundle", "\n".join(scripts))
page.write_text(html, encoding="utf-8")
