# ADR-0037: Own brand colour and logo upload (version 1.1)

Status: Accepted
Date: 2026-11-30
Deciders: Engineering, product owner

## Context

Since phase 3 (ADR-0026), a client could choose one of ten preset colours and give a logo as a web
address. The owner asked that an institute such as VDS can use **its own** colour, the one on its
signboard. Most institutes also don't have their logo hosted anywhere, so a web address is hard
for them.

## Decisions

### 1. Any colour, stored as "#rrggbb"

`clients.brand_color` now holds a preset key (`teal`) **or** a colour (`#c2410c`):

- the API accepts `#RGB` and `#RRGGBB` in any case and stores lower case;
- anything else is refused with "Choose one of the brand colours, or a colour like #1f6feb";
- `BrandColor` in `@examora/types` is `BrandColorKey | "#…"`;
- an unknown stored value is dropped (Examora's indigo shows), as before.

### 2. Eleven shades worked out from the colour

The apps colour everything through `primary-50 … primary-950` (CSS variables, ADR-0026).
`customBrandScale(hex)` in `@examora/types` makes those eleven shades:

- the chosen colour is shade **600**, the one behind white button text;
- the other shades are spaced like Tailwind's own, in OKLCH, so each step looks evenly lighter or
  darker whatever the hue;
- chroma is calmer at the pale and deep ends;
- any shade outside the screen's colours has its chroma lowered until it fits.

The presets keep their exact Tailwind palettes. `BRAND_PALETTES` moved from the two apps into
`@examora/types`, so there is one copy, and `brandScale(value)` handles presets and own colours.

### 3. Readable by construction

- **White text on buttons:** if white on the colour is under 4.5:1 (WCAG AA), shade 600 is
  darkened just enough. The picker says so and names the shade used (for example, a yellow
  `#facc15` becomes `#8f7300` for buttons and the welcome band). Paler tints still come from the
  colour.
- **Dark mode:** pale shades are never darker than Tailwind's own steps, so `primary-300/400` stay
  readable as text on the dark background. Without this a very dark navy gave 3:1.
- `brand-color.spec.ts` checks seven colours (light, dark, grey, saturated): buttons at 4.5:1 or
  more, shade 400 at 4.5:1 or more on `#171717`, and every step darker than the one before.

The signal colours (red, amber, blue, green, ADR-0036) do not change with the brand.

### 4. Logo upload

- **Where it's kept:** a new shared table, `client_logos` (one row per client, listed in
  `GLOBAL_MODELS`, like `clients`). It is kept apart from `clients`, so reading a client never
  loads the image.
- **Endpoints:**
  - `PUT` / `DELETE /admin/organisation/branding/logo` for the head office (`organisation:manage`);
  - `PUT` / `DELETE /platform/clients/:id/logo` for the Examora owner.
- **What's accepted:** the image is sent as base64 in JSON. It must be PNG, JPEG or WebP, judged
  by the file's first bytes rather than its name, and 512 KB or smaller. SVG is refused because it
  can carry script.
- **Where it's served:** `GET /public/branding/logo/<clientId>` (public). It is sent with:
  - `Cache-Control: immutable` for a year;
  - `Cross-Origin-Resource-Policy: cross-origin`, because the website and apps run on other
    origins;
  - `Content-Security-Policy: default-src 'none'; sandbox` and `nosniff`.
- **How the apps find it:** `clients.logo_url` is set to that address plus `?v=<time>`. Every
  place that already shows `logoUrl` picks it up unchanged: the sidebar, the website, receipts and
  the preview.
- **Removing or replacing:**
  - "Remove" clears the logo, whether uploaded or a web address.
  - Saving branding with a different logo address deletes the stored image.
  - The upload saves straight away; it does not wait for "Save branding".
- Each upload and removal is written to the audit log.

### 5. Branding page

On both the head office's Branding page and the owner's client page:

- the ten presets, plus a "Your own colour" box with a colour picker and a hex field;
- the shade strip and the readability line;
- Upload / Replace / Remove for the logo;
- a preview of the menu top, the home band and buttons. The preview sets the colour on itself, so
  the owner, whose pages stay in Examora's colours, sees the client's colour too.

## Consequences

- One migration: `20261202090000_client_logos`.
- Logos are not virus-scanned the way CMS uploads are (ADR-0022). They are limited to three
  raster types checked by their bytes, a small size, and headers that stop them from running as a
  page.
- A colour very close to red makes brand-coloured bars (attendance by batch, the "Later" part of
  the fees bar) look close to the red used for "urgent". The status is still given in words and
  icons, so it does not depend on colour alone. The same was already true of the Rose preset.
- Not done: picking the colour from the uploaded logo automatically, and a separate colour for
  dark mode.
