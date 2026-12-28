---
id: site-deployment
type: operations-runbook
title: Site Deployment
source_of_truth:
  - .github/workflows/pages.yml
  - site/package.json
  - site/vite.config.ts
  - site/public/CNAME
aliases:
  - github pages
---

# Site Deployment

A push to `main` builds and publishes the site to <https://museum.makeboldspark.com/> through
`.github/workflows/pages.yml`. A pull request that changes `site/`, `data/` or that workflow is built but not
published. The workflow can also be started by hand from the Actions tab.

Check a change locally before pushing. The build syncs the data and lints first:

```bash
cd site
npm ci
npm run build
npm run preview
```

- The site is served from its own domain, so `base` in `site/vite.config.ts` is `/`. The domain is set in
  `site/public/CNAME`.
- In the repository settings, the Pages source must be "GitHub Actions".
- To undo a bad deployment, revert the commit on `main`; the workflow publishes the previous state again.
