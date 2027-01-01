---
id: site-deployment
type: operations-runbook
title: Site Deployment
source_of_truth:
  - .github/workflows/pages.yml
  - site/package.json
  - site/vite.config.ts
  - site/scripts/offline.mjs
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
npm test
npm run build
npm run preview
```

- The site is served from its own domain, so `base` in `site/vite.config.ts` is `/`. The domain is set in
  `site/public/CNAME`.
- The site runs no script from another site and never inserts museum text as HTML, because either could act as a
  signed-in member. A test and a lint rule check this. That is why the Make Bold Spark family bar is
  not used here; the footer links to it instead.
- In the repository settings, the Pages source must be "GitHub Actions".
- Accounts and favorites are on because the build step in `pages.yml` sets `VITE_ACCOUNTS: 'on'`. To close them, remove
  the setting and push; what members saved stays in ApiSpark. When nobody is signed in,
  <https://makeboldspark.com/api/members/museumspark/auth/user> answers 401. If it answers 404 or 503, ApiSpark is not
  serving accounts.
- An administrator approves each account in the ApiSpark CMS under MuseumSpark, and creates password reset codes there.
  No email is sent, so look for new requests regularly.
- A museum that is new on the site cannot be saved until an administrator imports the museums into ApiSpark.
- The Art Institute pages (`site/src/artic`) read <https://api.artic.edu> from the browser. The museum refuses pages on
  `localhost`, so there they say that it cannot be reached. To see them, start with
  `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=preview.makeboldspark.com npx vite preview --host 127.0.0.1` and open that name on
  port 5173 in Chrome started with `--host-resolver-rules="MAP preview.makeboldspark.com 127.0.0.1"`.
- `art.makeboldspark.com` redirects to `/art-institute`. The build copies `index.html` to `art-institute.html`, so that GitHub
  Pages answers that address with 200. Other addresses of the app answer 404 first and then open (`404.html`).
- Saved artworks and the chat need ApiSpark's `/api/members/museumspark/art` routes. Without them members see no hearts on
  artworks and "The chat is not available right now."
- To work on accounts, run ApiSpark with `MuseumSpark__Enabled=true`, `ConnectionStrings__MuseumSpark` and
  `MuseumSpark__DevelopmentOrigins__0=http://localhost:5173`. Then start the site with `VITE_ACCOUNTS=on`, an empty
  `VITE_API_BASE_URL` and `API_PROXY` set to ApiSpark's address.
- Browsers of people with a trip keep a copy of the site (`sw.js`). To switch that off, set `VITE_OFFLINE: 'off'` in the build step of `pages.yml` and
  push. Each browser deletes its copy at its next visit to a trip; trips and notes stay. **Do not just remove `sw.js`**: browsers would then keep the old copy.
- Cloudflare keeps `.js` files for four hours, `sw.js` too. So each build asks for `sw.js?v=<build time>` (`site/src/offline/offline.ts`). Without that,
  saved copies would stay a version behind for hours after a release.
- After a change to `site/scripts/service-worker.js`, try it in a browser with `npm run build` and `npm run preview`. The development server has no
  saved copy.
- To undo a bad deployment, revert the commit on `main`; the workflow publishes the previous state again.
