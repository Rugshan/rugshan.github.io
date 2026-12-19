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

Tests live in `tests/` and run on desktop and phone sizes. They cover script errors, missing files, links, sideways scrolling, the theme toggle, the phone menu and WCAG A/AA accessibility. They load the page's third-party CDNs, so they need a network connection.

## Architecture

Rug's portfolio at https://rugshan.dev: a single static page built with Astro 4 and Tailwind CSS 3, hosted on GitHub Pages.

```
src/
├── pages/index.astro       # The only page; sets the section order
├── layouts/Layout.astro    # <head>, SEO and social tags, fonts, theme setup, global styles
└── components/             # One component per section, plus Navigation
tests/                      # Playwright browser tests
public/                     # Copied to the site root as is (images, icons, robots.txt)
.github/workflows/deploy.yml  # Checks and tests pull requests; also deploys main
```

- **Content** lives in the arrays and markup of each section component. There is no CMS or content collection.
- **`About.astro`** exists but is commented out in `index.astro`.
- **Dark mode** is the `dark` class on `<html>`, saved in `localStorage` as `color-theme`. `Navigation.astro` handles the toggle.

### Things to know

- **Tailwind is set up twice:** through `tailwind.config.mjs`, and through the Tailwind CDN script with its own inline config in `Layout.astro`. Until one is removed, change theme colours in both.
- **The old HTML template is still here:** `index.html`, `generic.html`, `elements.html` and `assets/` in the repo root are not part of the Astro build. Edit `src/` instead.
- **Image paths are case-sensitive in production** but usually not on macOS, so match the file name exactly.

## Coding Standards

- **File names**: `PascalCase.astro` for components and layouts, lowercase for pages
- **Client JavaScript**: prefer static HTML and CSS; add scripts only for real interaction
- **Accessibility**: keep keyboard access, visible focus, alt text and reduced-motion support
- **Comments**: explain *why*, not what

## Rug's Rules

- Do not make any changes until you have 95% confidence in what you need to build. Ask me follow-up questions until you reach that confidence.

## Shared agent instructions

@AGENTS.md
