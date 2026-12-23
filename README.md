# alessiomalerba.it

Personal site of **Alessio Malerba**, Senior Power Platform Solution Architect &
Pro-Dev Security Specialist.

**Live:** <https://alessiomalerba.it>

This is the GitHub **user site** repo (`N0g4D/n0g4d.github.io`). It owns the
`CNAME` file, so it is the repo that serves the apex domain. Deploy here, not
anywhere else.

A static site with no build step, no package manager, no framework and no
third-party requests: the fonts are served from this repo, there are no
trackers and no cookies. It works without JavaScript; the script only adds
interactions on top.

## Contents

| File | Purpose |
| --- | --- |
| `index.html` | All the content and markup |
| `assets/site.css` | All the styles, including the print stylesheet (the page on one sheet) |
| `assets/site.js` | All the interactions (see below). No dependencies |
| `assets/studio.js` | Studio mode, loaded only when someone opens it |
| `assets/powerfx.js` | A small interpreter for a subset of Power Fx, used by Studio mode |
| `assets/fonts/` | Atkinson Hyperlegible Next and Mono (variable, Latin subset), with their OFL licences |
| `assets/plates/` | One-bit drawings: one per project, and the avatar for each theme in two sizes |
| `assets/shots/` | Project screenshots, in WebP: the full image and a 960-px-wide thumbnail for each |
| `alessio-malerba-cv.pdf` | The CV, Power Platform version, linked from the hero, Experience, the footer and the palette |
| `n0g4d.png` | Favicon and touch icon |
| `og.png` | 1200×630 preview image for links shared on LinkedIn, Slack, etc. |
| `CNAME` | Binds the apex domain `alessiomalerba.it`. **Do not delete**: removing it unbinds the custom domain on the next build |
| `.nojekyll` | Serves the files verbatim, skipping Jekyll processing |

The page is a business card, not a CV: hero (the motto and its digest fill the
first screen, then who) → `#services` (four lines) → `#work` (open source:
`#omega-connect`, `#omega-mcp`, `#ancorhash`, `#atlantysm`,
`#pcf-mega-library`, `#crysm`) → `#experience` (three roles) → `#contact`.
Every project and every role is one line that opens; the full history is the
CV. Nothing is open on arrival.

Links to any of those ids open the right row, even if it is collapsed or a
Studio formula has hidden it. Links to sections the page used to have
(`#pricing`, `#stack`, `#education`, `#brief`) land on the section that took
over; the map is `MOVED` in `site.js`.

## Design

Two colours and nothing in between: `--ink` and `--paper`, white on black by
default. There are no greys anywhere in the CSS. Emphasis is size, weight or
inversion (hover and selected states swap ink and paper); a quiet line is a
dotted line; the backdrop behind the command palette is a one-bit checkerboard
rather than a translucent grey. The light theme is the same stylesheet with the
two variables swapped.

- **Few words:** maximum contrast suits a poster, not a wall of text. The
  page shows about 420 words before anything is opened and runs under five
  screens on a laptop. Keep it there: detail lives in rows that open, and in
  the CV.
- **Drawings:** pictures are made of ink dots on the bare page, never in a
  box. They are masks that the page's ink shows through, so the same file is
  white on black and black on white. The avatar has one file per theme, since
  a face in negative looks wrong. They are never scaled: a dot stays a dot.
- **Type:** Atkinson Hyperlegible Next for everything, Atkinson Hyperlegible
  Mono only for things that are literally data (the SHA-256 digests, formulas,
  keyboard shortcuts). Both were designed by the Braille Institute for
  legibility, which suits a maximum-contrast page; the slashed zero is part of
  that.
- **Layout:** each section is a title column and a content column, and the
  content takes the shape that suits it: services are four lines in large
  type, projects a list with a drawing beside it, experience a timeline drawn
  to scale, contact the page turned inside out with the address as large as
  the motto. No grids of cards.
- **Weight:** white text on black blooms, so running text is a little lighter
  there (`--text`) than in the light theme.
- **Two exceptions to the two colours**, both on request. Screenshots are grey
  on the page and show their own colours on hover and in the viewer. Studio
  mode speaks the purple of Power Apps (`--studio`) in exactly two places: the
  *fx* tile on its button and its notifications.
- **Motion:** one moment only. The hero digest resolves from left to right on
  load. It is skipped under `prefers-reduced-motion`.

## Interactions

All of them run on the visitor's device; nothing is sent anywhere.

- **Command palette** (`⌘K` / `Ctrl K`, or the Menu button on small screens):
  jump to any section or project, copy the email address, download the CV,
  invert colours. On touch screens it opens without popping up the keyboard.
- **Invert colours:** remembered in `localStorage` and applied before first
  paint, so there is no flash.
- **Live SHA-256** of the motto in the hero, and a hasher inside the Ancorhash
  entry: type text, choose or drop a file, compare against a digest you already
  have. It uses Web Crypto, with a small pure-JS fallback for pages opened over
  plain HTTP.
- **Screenshots** inside a project open full size in a viewer (arrow keys
  move between them, Esc closes). Without JavaScript a thumbnail is a plain
  link to the full image, and Ctrl/⌘-click opens it in a new tab either way.
  Images load only when their project is opened.
- **Download CV (PDF):** `alessio-malerba-cv.pdf`. To update the CV, replace
  the file and keep the name: links already sent around keep working. Printing
  the page (Ctrl/⌘ P) gives the card on one sheet: name, contacts, the motto,
  and one line per service, project and role.
- **Studio mode** (the *fx Studio* button, the palette, or `#studio` in the
  address; screens at least 861 px wide, so not on phones): the page as a
  canvas app. Pick a control (`lblMotto`, `hshMotto`,
  `galProjects`, `btnEmail`, `App`) and a property, or click the control on
  the page, and rewrite it in Power Fx: `galProjects.Items = Filter(Projects,
  "Web3" in Areas)`, `hshMotto.Algorithm = "SHA-512"`, `btnEmail.OnSelect =
  Notify("Hi")`. Suggestions appear as you type, as in Studio's IntelliSense:
  functions, controls, columns of `Projects`, variables, a control's
  properties after a dot, and the signature of the function you are in
  (Ctrl+Space lists everything; Enter or Tab takes a suggestion, Esc closes
  the list). Formulas react to each other, errors read like the ones in
  Power Apps, and *Reset app* or a reload undoes everything. The invert
  button writes the matching formula, and a link to a project that a formula
  has hidden brings the whole gallery back. The `Ancorhash` connector
  answers `Ancorhash.Status()` and says plainly that `Ancorhash.Verify()`
  isn't connected until ancorhash.io is online.
- **The drawing beside the projects** follows the pointer, the keyboard focus
  and, without either, the scroll. On screens up to 960 px wide there is no
  room beside the list, so each drawing opens its project's row instead.
- **Permalinks:** a `#` beside each section title, on hover or focus (not on
  touch screens). The target comes from the heading's `data-anchor` attribute,
  so rewording a title doesn't change its link.

## Running locally

Serve the folder; opening `index.html` from disk works too, but a server
matches production:

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

## Editing

- **Contact address:** `info@alessiomalerba.it` appears 7 times in
  `index.html` (links, the copy button, structured data) and once in
  `assets/site.js` (`EMAIL`). Change them together.
- **A new project:** copy one of the `<details class="entry entry-named
  project">` blocks in `#work`, give it a new `id`, set its area label and
  `data-language` (Studio's `Projects` table reads both) and update the
  `github.com/N0g4D/…` line inside it, which is what the printed page shows.
  Add its drawing as `assets/plates/<id>.png`. The palette and Studio's
  `Projects` table pick it up on their own.
- **A drawing:** a PNG with a transparent background, up to 224×290 px, where
  every opaque pixel is ink (its colour doesn't matter). One pixel is one dot,
  so dither rather than blur, and draw against the left edge.
- **The timeline:** each role's `--from` and `--to` are months since November
  2022. The current role ends at `var(--now)`, which `site.js` works out.
- **A screenshot:** save two WebP files in `assets/shots/`, the full image
  (up to 1600 px wide) as `<project>-<what>.webp` and a 960-px-wide copy as
  `<project>-<what>-960.webp`. Then add an `<li>` to the project's
  `<ul class="shots">` (copy the one in `#crysm`; a project without
  screenshots needs the whole `<ul>`, after its description): `data-w` and
  `data-h` are the full image's size, `width` and `height` the thumbnail's.
  Write the `alt` text for someone who can't see the image and keep the
  caption to one line. Thumbnails are cropped to 16:10 from the top; the
  viewer shows the whole image. With an odd number of screenshots, the first
  one spans the full width. Leave out client work, emails and tenant names.
- **A Studio control or property:** add it to `CONTROLS` in
  `assets/studio.js`: its element, a type, the default formula, `apply` and
  `restore`, and a few `examples`. Functions live in `assets/powerfx.js`
  (`define(...)`), which also loads in Node. A new function also needs a line
  in `DOCS` in `studio.js`, which feeds the suggestions and the signature.
- **A new section:** add a `<section class="section" id="…">`, a link in
  `<nav id="nav">` (the palette and the current-section highlight read the nav)
  and `data-anchor` on its title.
- **What prints:** controlled by `.no-print`, `.print-only` and the `@media
  print` block at the end of `site.css`. Rows print closed, so the sheet is
  the card, whatever the visitor had open.
- **Controls that need JavaScript** carry `data-js hidden` in the markup and
  are revealed by the script, so visitors without it never see a dead button.

## Deployment

Served by **GitHub Pages** from the root of `main`. Every push publishes; there
is no workflow or build stage.

The custom domain is bound by the tracked `CNAME` file. Deleting and recreating
it re-runs GitHub's domain check and can leave the site on an older successful
build, so leave it in place. DNS points the apex at GitHub's Pages servers via
four `A` records (`185.199.108-111.153`) plus the matching `AAAA` records; see
GitHub's
[custom domain documentation](https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site).

> **Note on duplication.** An older version of this page lives in
> [`alessiomalerba.it-landing`](https://github.com/N0g4D/alessiomalerba.it-landing),
> where it was first built, and publishes to
> `alessiomalerba.it/alessiomalerba.it-landing/`. This repo is the source now;
> that copy is not kept in sync.

## Licence

Code is free to reuse. The written content, CV and personal details are not;
please swap them for your own. The fonts are under the SIL Open Font Licence
(see `assets/fonts/`).
