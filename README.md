# ReverentGeek Blog

[![Netlify Status](https://api.netlify.com/api/v1/badges/34284d7b-11e9-4ae0-81a6-eac37da2b351/deploy-status)](https://app.netlify.com/sites/reverentgeek/deploys)

Built with [SiteSquatch](https://github.com/reverentgeek/sitesquatch) (`ssqch`), configured by `ssqch.config.js`. Deployed to [Netlify](https://www.netlify.com/).

## Building

`pnpm install` brings `ssqch` (a dev dependency, pinned in `package.json`). To build with another binary, such as a sitesquatch checkout's, set `SSQCH_BIN` to its path.

```sh
pnpm install
pnpm run build   # production build to dist/
pnpm run serve   # dev server with live reload on http://localhost:8080
pnpm test        # build, patrol, smoke and deployment checks
pnpm run test:browser  # rebuild and run Chrome interaction and accessibility checks
```

The browser suite uses Puppeteer Core with local Chrome. Set `CHROME_PATH` to the browser executable for a custom installation. Tests serve the built files from disk and block external requests. The stalled script test waits for the real 15-second timeout.

The Browser and accessibility tests workflow runs on pull requests and pushes to main. It reuses the production build from `pnpm test` and installs the Chrome revision pinned by Puppeteer. Run `node --test test/browser/accessibility.test.js` after a build to check just accessibility.

The axe-core tests check WCAG A and AA rules through 2.2 across representative pages and open controls. Failures identify the page, rule, number of affected elements and an example selector. Manual keyboard, screen reader and visual checks still matter, especially for embedded third-party content that the suite blocks.

## DoodleBot ingestion

After tests pass, Netlify writes the deployed commit SHA to `/deploy.txt`. On pushes to main, the Site agent ingest workflow checks that file against the expected revision before indexing the live site. If the check times out, verify the Netlify deploy and the live revision before running the workflow manually. Manual runs skip the revision check so GitHub-only changes can be indexed independently.

## Creating a New Post or Page

```sh
# Blog post
pnpm post create "Title of Super-Awesome Post"

# New page
pnpm page create "Title of Super-Awesome Page"
```

## Projects and reading paths

Edit `src/site/_data/projects.json` to feature an app on `/projects/`. Keep its slug stable so links from Topics still work. Search matches the project title and keywords. Use the optional demo URL for a working app and the article URL and label for a local write-up.

Edit `src/site/_data/readingPaths.json` to group posts on `/topics/#reading-paths`. Give each step a published post URL and a short reason to read it. The site looks up the current title and adds the next step to each post. Keep each post in one path so it has a single next step.

## Updating a Photo Gallery

Copy the original image(s) to `src/site/content/images/{folder}/orig`.

```sh
node src/utils/avatars.js list [folder]
node src/utils/avatars.js convert [folder]
node src/utils/avatars.js html [folder]
```

## Copyright & License

Copyright (c) 2010-2026 David Neal - Released under the [MIT license](LICENSE).
