# AGENTS.md

Shared instructions for coding agents working in this repository.

## Workflow

- The backlog lives in GitHub Issues. Check for duplicates before filing, and label each issue `bug` or `enhancement`.
- Work tickets one at a time, each on its own branch from a freshly fetched `main`: `fix/<issue>-<short-name>` or `feat/<issue>-<short-name>`. Use `chore/<short-name>` for upkeep without a ticket.
- Before committing, run `npm run check` and `npm test`, and check visible changes in the browser, at desktop and phone widths and in light and dark mode.
- Put `Fixes #<issue>` in the commit and pull request.
- Ask before pushing or opening a pull request, and open one pull request per ticket. Never merge.
- In the pull request, say what changed, what you checked and what you could not check. Add screenshots for visible changes, because pull requests here get no preview site.
- If you notice something outside the ticket, mention it or suggest a ticket instead of fixing it.

## Publishing

- Every push to `main`, including a merge, publishes to https://rugshan.dev through `.github/workflows/deploy.yml`.
- The same workflow runs the checks and tests first. If they fail, nothing is published. Do not skip or loosen a test to get a change through.
- GitHub Pages serves static files only: no server code, API routes, server-side rendering or secrets. Anything interactive has to run in the browser.

## Content

- This site represents a real person's career. Do not invent or inflate roles, dates, numbers, certifications or results. If a fact has no source, ask.
- Do not name clients or show anything that identifies them, including in screenshots, unless Rug approves it.
- Do not commit resumes, performance reviews or other private documents. Get approval before quoting one.
