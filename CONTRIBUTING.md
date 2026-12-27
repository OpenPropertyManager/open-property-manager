# Contributing

Thank you for helping. Bug reports, translations, documentation and code are all welcome.

## Start

```bash
npm install
npm run dev
```

You need Node.js 20.19 or newer. The demo needs no database or API key. For the live version, see [Installing](docs/install.md).

For a larger change, open an issue first, so nobody builds something that doesn't fit.

## Where things go

Read [How it is built](docs/architecture.md) first. In short:

- **Every change to the data is a command** with a rule in `src/core/rules`, one file per subject. Add its type in `types.ts`, who may use it in `access.ts` and its shape in `src/server/command-schema.ts`. TypeScript tells you what you forgot.
- **`src/core` stays independent**: no React, database, cloud provider or AI model.
- **Safety rules never depend on a model.** A model may raise an alarm, never cancel one.
- **Amounts, permissions and scores come from code**, not from a model.
- **All texts of the app live in `src/i18n`** in English and Dutch. A test fails when one is missing. The texts of the website are in `src/site/content.ts`, and must be true for the current version.

## Check

```bash
npm run licenses && npm run typecheck && npm run lint && npm test
npm run build && npm run e2e
```

The browser tests use Google Chrome. To include accounts and the database, set `TEST_DATABASE_URL` to an empty test database:

```bash
docker run --rm -d -p 127.0.0.1:54321:5432 -e POSTGRES_PASSWORD=test postgres:17-alpine
export TEST_DATABASE_URL=postgres://postgres:test@localhost:54321/postgres
```

To include the static website, run this **before** `npm run build`: `PAGES_BASE_PATH=/open-property-manager npm run build:pages`.

## Pictures

The pictures of the website and this repository are taken from the demo itself. After a visible change, make them again with `cwebp` installed:

```bash
npm run build && npx next start -p 43390
npx tsx scripts/screenshots.ts            # in another terminal
```

For the banner, build and start again with the new pictures, and add `--banner`.

## Dependencies

New dependencies need a permissive licence, such as MIT, ISC, BSD or Apache 2.0. `npm run licenses` checks this. Please don't copy code from projects with another licence.

## Licence

Your contribution is published under the [MIT licence](LICENSE). By opening a pull request you confirm that you may share the code that way.
