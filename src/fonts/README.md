# Typefaces

The site serves its own typefaces, so opening a page sends nothing to a font company and the text can be drawn without a second connection.

| File | Typeface | Covers |
| --- | --- | --- |
| `nunito-latin-wght-normal.woff2` | Nunito, weights 200 to 1000 | English and Western European text, and the Yoruba dot-below letters (ẹ, ọ) |
| `nunito-latin-ext-wght-normal.woff2` | Nunito | Central and Eastern European letters |
| `nunito-vietnamese-wght-normal.woff2` | Nunito | Vietnamese |
| `fredoka-latin-wght-normal.woff2` | Fredoka, weights 300 to 700 | English and Western European text (the home page's headlines) |
| `fredoka-latin-ext-wght-normal.woff2` | Fredoka | Central and Eastern European letters |

- They are variable fonts: one file holds every weight. They come unchanged from the Fontsource packages `@fontsource-variable/nunito` 6.0.2 and `@fontsource-variable/fredoka` 6.0.1 (SIL Open Font License 1.1, copy in `public/fonts/LICENSE.txt`, which the site serves at `/fonts/LICENSE.txt`).
- `src/index.css` (Nunito) and `src/components/landing/landing.css` (Fredoka) say which letters each file holds (`unicode-range`), so a browser downloads an extra alphabet only when a page uses one of its letters. An ordinary English page downloads the Latin file only.
- `scripts/prerender.mjs` preloads the Latin files in the built pages, and `vite.config.js` keeps fonts as files of their own (never written into the style sheet).
- To update: download the new package into an empty folder (`npm pack`), copy the same five files here, and update the versions above and in `public/fonts/LICENSE.txt`. Run `node --test tests/*.test.mjs`.
