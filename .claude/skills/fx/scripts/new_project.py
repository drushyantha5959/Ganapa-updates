#!/usr/bin/env python3
"""Scaffold a MotionKit HyperFrames project.

  python3 new_project.py <dir> --aspect 9:16|16:9|1:1 --duration 15 [--theme theme.json] [--video clip.mp4]

Creates <dir>/index.html (one paused timeline, MotionKit loaded, theme tokens applied),
copies motionkit.js/.css, creatorfx.js/.css + noise.png, downloads GSAP and the free fonts once into a cache.
"""
import argparse, io, json, os, re, shutil, sys, tarfile, urllib.error, urllib.parse, urllib.request, random

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")
CACHE = os.path.expanduser("~/.cache/motionkit")
GSAP = ("gsap.min.js", "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js")
FONTS = {  # all SIL Open Font License, safe to ship with renders
    "InterTight.ttf": "https://github.com/google/fonts/raw/main/ofl/intertight/InterTight%5Bwght%5D.ttf",
    "InstrumentSerif-Italic.ttf": "https://github.com/google/fonts/raw/main/ofl/instrumentserif/InstrumentSerif-Italic.ttf",
    "JetBrainsMono.ttf": "https://github.com/google/fonts/raw/main/ofl/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf",
    "PlayfairDisplay-Italic.ttf": "https://github.com/google/fonts/raw/main/ofl/playfairdisplay/PlayfairDisplay-Italic%5Bwght%5D.ttf",
    "Montserrat.ttf": "https://github.com/google/fonts/raw/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf",
    "Anton.ttf": "https://github.com/google/fonts/raw/main/ofl/anton/Anton-Regular.ttf",
    "Poppins-Bold.ttf": "https://github.com/google/fonts/raw/main/ofl/poppins/Poppins-Bold.ttf",
    "DMSerifDisplay-Italic.ttf": "https://github.com/google/fonts/raw/main/ofl/dmserifdisplay/DMSerifDisplay-Italic.ttf",
}
# Fallbacks for networks that block jsDelivr or GitHub (e.g. Claude Code cloud sessions): the npm registry and Google Fonts.
GSAP_NPM = "https://registry.npmjs.org/gsap/-/gsap-3.12.5.tgz"
FONTS_CSS = {
    "InterTight.ttf": "Inter+Tight:wght@100..900",
    "InstrumentSerif-Italic.ttf": "Instrument+Serif:ital@1",
    "JetBrainsMono.ttf": "JetBrains+Mono:wght@100..800",
    "PlayfairDisplay-Italic.ttf": "Playfair+Display:ital,wght@1,400..900",
    "Montserrat.ttf": "Montserrat:wght@100..900",
    "Anton.ttf": "Anton",
    "Poppins-Bold.ttf": "Poppins:wght@700",
    "DMSerifDisplay-Italic.ttf": "DM+Serif+Display:ital@1",
}
# Latin, Latin Extended-A, punctuation, currency (incl. the rupee sign), arrows, maths, trademark, tick
FONT_RANGES = [(0x20, 0x7E), (0xA0, 0x17F), (0x2010, 0x2027), (0x2030, 0x203A), (0x20A0, 0x20BF), (0x2190, 0x2193),
               (0x2200, 0x2265), (0x2122, 0x2122), (0x2713, 0x2713)]
CHROME_UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"}
SIZES = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080), "4:5": (1080, 1350)}


def get(url, headers=None):
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=60) as r:
        return r.read()


def fallback(name):
    """Same file from another official source. Fonts arrive as WOFF2 data; browsers detect that whatever the extension."""
    if name == GSAP[0]:
        with tarfile.open(fileobj=io.BytesIO(get(GSAP_NPM)), mode="r:gz") as t:
            return t.extractfile("package/dist/gsap.min.js").read()
    text = urllib.parse.quote("".join(chr(c) for a, b in FONT_RANGES for c in range(a, b + 1)))
    css = get(f"https://fonts.googleapis.com/css2?family={FONTS_CSS[name]}&text={text}", CHROME_UA).decode()
    urls = sorted(set(re.findall(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", css)))
    if len(urls) != 1:
        raise RuntimeError(f"Google Fonts returned {len(urls)} files for {name}, expected 1")
    return get(urls[0])


def fetch(name, url):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 1000:
        print("downloading", name)
        try:
            data = get(url)
        except (urllib.error.URLError, OSError) as e:
            print(f"  {e}: using the fallback source")
            data = fallback(name)
        with open(p, "wb") as f:
            f.write(data)
    return p


def noise_png(path):
    try:
        from PIL import Image
    except ImportError:
        print("Pillow not installed: skipping grain texture (pip install pillow)"); return
    random.seed(3)
    im = Image.new("L", (512, 512)); im.putdata([random.randint(0, 255) for _ in range(512 * 512)]); im.save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dir"); ap.add_argument("--aspect", default="9:16"); ap.add_argument("--duration", type=float, default=15)
    ap.add_argument("--theme"); ap.add_argument("--video"); ap.add_argument("--title", default="MotionKit Edit")
    a = ap.parse_args()
    W, H = SIZES[a.aspect]
    d = os.path.abspath(a.dir); os.makedirs(os.path.join(d, "fonts"), exist_ok=True)
    for f in ("motionkit.js", "motionkit.css", "creatorfx.js", "creatorfx.css"):
        shutil.copy(os.path.join(ASSETS, f), d)
    shutil.copy(fetch(*GSAP), d)
    for n, u in FONTS.items():
        shutil.copy(fetch(n, u), os.path.join(d, "fonts", n))
    noise_png(os.path.join(d, "noise.png"))
    theme = json.load(open(a.theme, encoding="utf-8")) if a.theme else {}
    toks = "".join(f"--mk-{k}: {v}; " for k, v in theme.get("css", {}).items())
    faces = "\n".join(
        f'      @font-face {{ font-family: "{fam}"; src: url("fonts/{f}") format("truetype"); {extra}}}'
        for fam, f, extra in [
            ("Inter Tight", "InterTight.ttf", "font-weight: 100 900; "), ("Instrument Serif", "InstrumentSerif-Italic.ttf", "font-style: italic; "),
            ("JetBrains Mono", "JetBrainsMono.ttf", "font-weight: 100 800; "), ("Playfair Display", "PlayfairDisplay-Italic.ttf", "font-style: italic; font-weight: 400 900; "),
            ("Montserrat", "Montserrat.ttf", "font-weight: 100 900; "), ("Anton", "Anton.ttf", ""), ("Poppins", "Poppins-Bold.ttf", "font-weight: 700; "),
            ("DM Serif Display", "DMSerifDisplay-Italic.ttf", "font-style: italic; ")])
    video = ""
    if a.video:
        shutil.copy(a.video, os.path.join(d, os.path.basename(a.video)))
        video = (f'      <div class="mk-cam" id="cam">\n        <video id="src" src="{os.path.basename(a.video)}" data-start="0" '
                 f'data-duration="{a.duration}" data-track-index="0" muted playsinline></video>\n      </div>\n')
    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <title>{a.title}</title>
    <script src="gsap.min.js"></script>
    <script src="motionkit.js"></script>
    <script src="creatorfx.js"></script>
    <link rel="stylesheet" href="motionkit.css" />
    <link rel="stylesheet" href="creatorfx.css" />
    <style>
{faces}
      :root {{ {toks}}}
      body {{ margin: 0; background: var(--mk-bg); }}
      #root {{ position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--mk-bg); font-family: var(--mk-display); color: var(--mk-text); }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-width="{W}" data-height="{H}" data-duration="{a.duration}">
{video}      <div class="mk-layer" id="front"></div>
      <div class="mk-caps" id="caps"></div>
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      const MK = MotionKit(tl, {{ fps: 30 }});
      const CF = CreatorFX(tl, {{ root: "#root", fps: 30 }});
      // build the edit here (fx/references/effects.md + creator-effects.md)
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
"""
    open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(html)
    print(f"project ready: {d}  ({W}x{H}, {a.duration}s)")


if __name__ == "__main__":
    sys.exit(main())
