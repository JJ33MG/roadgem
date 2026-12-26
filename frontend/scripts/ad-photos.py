"""The first-screen photos of the ad landings (26 Dec): one frame of each story video's OPENING shot, so a visitor from
the ad sees the same scene again. Only cropped and scaled down: no text, no upscaling, no AI.

Footage: Pexels License (free for commercial use, no credit required); clip ids and places as checked frame by frame in the
Brain's productions/roamgem_reels/story*.py. Run again only for a new ad: add a row here, a line in AD_TRIPS and AD_PLACES
(frontend/src/lib/adTrip.ts) and in the backend's seo/adLanding.ts, then
  python3 frontend/scripts/ad-photos.py <folder with the clips> [slug ...]
Needs ffmpeg and Pillow 11.3+ (AVIF).
"""
import io
import pathlib
import subprocess
import sys

from PIL import Image

OUT = pathlib.Path(__file__).resolve().parents[1] / "public" / "ads"
# slug: (clip below the folder, second, Pexels id, maker, centre of the phone crop, centre of the wide crop)
SHOTS = {
    "story-hallstatt": ("s1/clips/hall_postcard.mp4", 1.2, 35028820, "Jose Luis Araya Picado", (.5, .44), (.5, .47)),
    "story-split": ("s2/clips/split.mp4", 3.2, 37964350, "Roger Holzberg", (.45, .5), (.5, .5)),
    "story-braies": ("s3/clips/braies_a.mp4", 2.0, 27425128, "Attila Pergel", (.5, .45), (.5, .45)),
    "story-dolomites": ("s4/clips/seceda_a.mp4", 0.8, 32070064, "Rui Veiga", (.33, .5), (.4, .5)),
    "story-lagos": ("s5/clips/lagos_a.mp4", 24.0, 27535923, "A.S. Kacar", (.5, .5), (.5, .5)),
    "story-bohinj": ("s10/clips/pan.mp4", 15.0, 35327841, "Rui Veiga", (.5, .5), (.5, .5)),
    "story-grindelwald": ("s11/clips/iselt.mp4", 3.0, 9113080, "SwissHumanity Stories", (.62, .6), (.6, .55)),
    "story-gordes": ("s12/clips/sen.mp4", 1.5, 39200555, "Martin Alargent", (.5, .45), (.5, .45)),
}
PHONE, WIDE = 0.94, 1.48  # width / height
LIMIT = 118 * 1024  # no phone photo above this


def crop(im, aspect, centre):
    w, h = im.size
    cw = min(w, h * aspect)
    ch = cw / aspect
    x = min(max(0, centre[0] * w - cw / 2), w - cw)
    y = min(max(0, centre[1] * h - ch / 2), h - ch)
    return im.crop((round(x), round(y), round(x + cw), round(y + ch)))


def save(im, width, name, fmt, quality):
    """At most `width` wide (never larger than the source), the quality lowered until the file fits."""
    w = min(width, im.width)
    small = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS) if w != im.width else im
    while True:
        buf = io.BytesIO()
        small.save(buf, fmt, quality=quality, **({"speed": 4} if fmt == "AVIF" else {"method": 6} if fmt == "WEBP" else {"progressive": True, "optimize": True}))
        if buf.tell() <= LIMIT:
            break
        quality -= 3
    (OUT / name).write_bytes(buf.getvalue())
    print(f"{name} {small.width}x{small.height} q{quality} {buf.tell() // 1024} KB")


def main():
    clips = pathlib.Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    for slug in sys.argv[2:] or SHOTS:
        file, at, _id, _by, phone, wide = SHOTS[slug]
        png = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(at), "-i", str(clips / file), "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], check=True, capture_output=True).stdout
        im = Image.open(io.BytesIO(png)).convert("RGB")
        p, w = crop(im, PHONE, phone), crop(im, WIDE, wide)
        for fmt, ext, q in (("AVIF", "avif", 48), ("WEBP", "webp", 66)):
            save(p, 1170, f"{slug}-1170.{ext}", fmt, q)
            save(p, 780, f"{slug}-780.{ext}", fmt, q)
            save(w, 1280, f"{slug}-wide.{ext}", fmt, q)
        save(p, 780, f"{slug}-780.jpg", "JPEG", 74)


main()
