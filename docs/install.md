# Installing

There are two versions of the same app:

- **Demo:** no settings needed. Everything stays in the visitor's browser.
- **Live:** accounts and a PostgreSQL database. Setting `DATABASE_URL` turns it on. The first page is then the sign-in page, and the project website is switched off.

All settings are explained in [`.env.example`](../.env.example).

## Live, with Docker

This includes a database. You need Docker with Compose.

1. Copy `.env.example` to `.env` and fill in `BETTER_AUTH_SECRET` and `DB_PASSWORD`.
2. Start it and create your organisation:

   ```bash
   docker compose up -d --build
   docker compose exec app node setup.cjs --org "Canal Homes" --email you@example.com
   ```

3. Open the invitation link it prints and choose a password.
4. In **Settings**, fill in your address, IBAN and time zone. The address and IBAN appear on invoices, statements and documents. You can invite colleagues there too.
5. Go to **Residents** and add your renters or import them from a CSV file. If you manage homes for others, add them under **Owners**.

For other people to use it, set `APP_URL` to your address and put a proxy with HTTPS in front of port 3000. The proxy must overwrite the `X-Forwarded-For` header, because the sign-in limit uses it.

## Live, with a hosted database

You need PostgreSQL 14 or newer (tested on 14 and 17). Set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `APP_URL` in your shell and at your host. Then run:

```bash
npm install
npm run setup -- --org "Canal Homes" --email you@example.com
```

Deploy the app or the Docker image.

| Service | What to use |
|---|---|
| Supabase | The connection string of the direct connection or session pooler. The tables have their own schema, outside Supabase's public API |
| AWS | RDS for PostgreSQL, with the image on ECS or a server |
| Azure | Azure Database for PostgreSQL, with the image on Container Apps |
| Google Cloud | Cloud SQL for PostgreSQL, with the image on Cloud Run |

These hosted services have not been tested one by one. Tell us how it went. The setup needs a database user that may create roles, and the app must connect as the user that ran the setup.

## Updating

Get the new version and run `npm run setup` again. The Docker image does this when it starts. Make a backup first.

More options: `--org-id` for an extra manager from the command line, `--reset` for a lost password, `--help`.

## Email

Set `SMTP_URL` and `MAIL_FROM` to use any mail service with SMTP. Then the app emails:

- managers about emergencies, new repairs, questions and declined jobs
- contractors about job offers and cancelled visits
- renters about visits, messages, invoices and reminders, in their own language
- owners about a new statement, without the amounts

An emergency email is repeated every 10 minutes, for at most 2 hours, until someone takes over. If the mail server is down, messages wait and are sent later.

**On a serverless host** such as Vercel, nothing runs between requests. Set `CRON_SECRET` and call `/api/cron` every minute with the header `Authorization: Bearer <CRON_SECRET>`. Without that, repeats and retries wait for the next action in the app.

Email is not a guaranteed alarm. Keep a phone number for emergencies.

## Online payments

Without this, renters pay by bank transfer and you import the bank file. To let them pay with iDEAL, card and other methods:

1. Open an account at [Mollie](https://www.mollie.com). They check who you are, and charge a fee per payment.
2. Set `MOLLIE_API_KEY` to a test key (`test_...`) and pay one invoice yourself.
3. Replace it with the live key.

The renter pays on Mollie's page, so no card or bank details reach the app. Mollie then calls `/api/payments/webhook`, and the app asks Mollie itself if the payment is real. That call must be able to reach your `APP_URL` over HTTPS, so it does not work on `localhost`.

- **Refunds and chargebacks are not picked up.** Look at them in Mollie and undo the payment on the invoice yourself.
- Mollie pays out several payments as one amount. Leave that line open when you import the bank file, or the same rent counts twice.
- This part is tested against a stand-in for Mollie, not yet with a real account.

## Documents and photos

Files are stored in the database, up to 4 MB each: PDF, JPG, PNG and WebP. The app looks at the content, not the name, and only shows a file to people who may see the document it belongs to. It does not scan for viruses. Your database backup includes them, so expect it to grow.

The lease and letter templates are examples, not legal advice. Signing means that a renter who is signed in types their name, and the app keeps the name and time. That is a simple electronic signature. Check if it is enough in your country for what you use it for.

## AI model

Without a key, a scripted agent answers. Set `ANTHROPIC_API_KEY` to use a language model.

- The default is `claude-opus-5-6`. Set `AI_MODEL=claude-haiku-5-5` for a much lower price.
- Set a spending limit at the provider. The limits in this app (`AI_DAILY_LIMIT`, `AI_VISITOR_LIMIT`) are kept in memory: they count per server and reset on a restart.
- Chat messages, photos, the renter's first name, address, home details and invoices go to the provider. Check its data retention terms first.
- `npm run eval` runs the test messages in `evals/cases.ts` against the real model. It costs up to one request per message.

To use another provider, replace the function `ask` in `src/server/model-agent.ts`.

## Your own demo website

The website and the demo also build as plain files: `npm run build:pages` writes them to `out/`. In a fork, turn on GitHub Pages with **GitHub Actions** as the source, and the Website workflow publishes it.
