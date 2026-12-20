# Salaat 3.0 Chrome Store graphics

The upload-ready exports are in the parent directory:

- `Slide 4.png` — daily prayer schedule and next-prayer countdown.
- `Slide 5.png` — automatic location and manual city entry.
- `Slide 6.png` — calculation methods and saved preferences.

Slides 4–6 are 640 × 400 pixels, RGB PNG, without transparency.

`Small Promo Tile.png` in the parent directory is the additional 440 × 280, 24-bit RGB PNG without transparency. Its editable artwork is `small-promo.html`, previewed at http://127.0.0.1:8766/chrome-store/update-3.0/small-promo.html using a 440 × 280 viewport. The original Slides 1–3 are preserved.

`graphics.html` is the editable artwork. `preview.py` serves it alongside a static preview built from the actual popup HTML and CSS. City names and prayer times in this preview are sample data; no location or API calls are made.

To preview, run from the repository root:

```sh
python3 chrome-store/update-3.0/preview.py
```

Open these URLs at a 640 × 400 browser viewport:

- http://127.0.0.1:8766/chrome-store/update-3.0/graphics.html?slide=1
- http://127.0.0.1:8766/chrome-store/update-3.0/graphics.html?slide=2
- http://127.0.0.1:8766/chrome-store/update-3.0/graphics.html?slide=3

The source artwork shares the extension's crescent logo and renders popup previews using its current styles.

## Marquee promo tile

`Marquee Promo Tile.png` in the parent directory is 1400 × 560 pixels, 24-bit RGB PNG, without transparency. The editable source is `marquee-promo.html`. Preview it at http://127.0.0.1:8766/chrome-store/update-3.0/marquee-promo.html using a 1400 × 560 browser viewport.
