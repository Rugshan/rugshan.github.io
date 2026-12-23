# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm ci           # Install the exact locked dependencies
npm run dev      # Start dev server (localhost:4321)
npm run build    # Production build into dist/
npm run check    # Check types and Astro templates
npm test         # Build, then run the browser tests (first time: npx playwright install chromium)
npm run preview  # Serve the production build locally
```

CI runs `check`, `test` and `build` on every pull request and before every deploy. `npm run build` alone does not check types. There is no linter.

Tests live in `tests/` and run on desktop and phone sizes. They cover script errors, missing files, links, sideways scrolling, the theme, redactions, migration demo, calculator, console and portrait, photo metadata, and WCAG A/AA accessibility in every theme and highlighter colour.

## Architecture

Rug's portfolio at https://rugshan.dev: a static site built with Astro 4 and plain CSS, hosted on GitHub Pages.

```
src/
├── styles/design.css       # The design system: every colour, type size and spacing value
├── styles/base.css         # Shared element styles, redaction bar, theme transition
├── layouts/Layout.astro    # <head>, SEO and social tags, header, console
├── pages/                  # index.astro (sets the section order) and 404.astro
├── components/             # One component per section, plus shared and interactive parts
├── scripts/                # theme.ts (theme and highlighter), redactions.ts
└── assets/                 # Images Astro resizes and compresses
tests/                      # Playwright browser tests
public/                     # Copied to the site root as is (icons, robots.txt, link-preview images)
.github/workflows/deploy.yml  # Checks and tests pull requests; also deploys main
```

- **Content** lives in the arrays and markup of each section component. There is no CMS or content collection.
- **Design changes** start in `design.css`. Components use its variables and never hard-code a colour or font.
- **The highlighter** marks what someone opened, selected or changed. It is not decoration.
- **Theme and highlighter** are `data-theme` and `data-accent` on `<html>`, saved in `localStorage` as `color-theme` and `highlighter`. Dark is the default. Canvas drawings listen for the `designchange` event.
- **Clients** are shown with `<Redaction reveals="..." />`. The text passed in is public, so it must never be the client's name.
- **Links to other sites** use `<ExternalLink>`, which opens a new tab and adds the icon.
- **The console** is on every page. Commands without an `about` line are hidden from `help`.

### Things to know

- **The old HTML template is still here:** `index.html`, `generic.html`, `elements.html` and `assets/` in the repo root are not part of the Astro build. Edit `src/` instead.
- **Image paths are case-sensitive in production** but usually not on macOS, so match the file name exactly.
- **Strip photo metadata** before adding a photo. Phone photos include where they were taken, and a test rejects them.

## Coding Standards

- **File names**: `PascalCase.astro` for components and layouts, lowercase for pages
- **Client JavaScript**: prefer static HTML and CSS; add scripts only for real interaction
- **Accessibility**: keep keyboard access, visible focus, alt text and reduced-motion support
- **Comments**: explain *why*, not what

## Rug's Rules

- Do not make any changes until you have 95% confidence in what you need to build. Ask me follow-up questions until you reach that confidence.

## Shared agent instructions

@AGENTS.md
