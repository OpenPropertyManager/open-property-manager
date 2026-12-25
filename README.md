<p align="center">
  <img src="public/social.png" alt="Open Property Manager: open-source property management with an AI service agent" width="100%">
</p>

<p align="center">
  <a href="https://open-property-manager.github.io/open-property-manager/"><b>Live demo</b></a> ·
  <a href="docs/install.md">Install</a> ·
  <a href="docs/architecture.md">How it is built</a> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/open-property-manager/open-property-manager/actions/workflows/ci.yml"><img src="https://github.com/open-property-manager/open-property-manager/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT licence"></a>
</p>

# Open Property Manager

Property management for landlords, housing associations and property managers. Renters report repairs and ask about invoices in a chat with an AI service agent. You approve, the right contractor comes, and the renter confirms it is solved. Leases, rent invoices and payments are in the same place.

In English, Dutch and Turkish. Free to copy, change and sell under the MIT licence.

| A repair, with contractors compared | Rent invoices and payments |
|---|---|
| ![A manager compares contractors for a leak](docs/screenshots/manager-ticket.png) | ![Rent invoices with what is received, open and overdue](docs/screenshots/manager-invoices.png) |
| **Safety steps that never wait for AI** | **Bank statement matched to invoices** |
| ![Gas safety steps in the chat](docs/screenshots/tenant-gas.png) | ![Bank payments with the invoice each one pays](docs/screenshots/manager-bank.png) |

## Try it

Open the [live demo](https://open-property-manager.github.io/open-property-manager/), or run it yourself with Node.js 20.19 or newer:

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose a role. You need no database, account or API key. Everything is fictional and stays in your browser.

## What it does

**Repairs**
- The agent asks for the room and how bad it is, and the renter confirms before anything is sent.
- Contractors are ranked on expertise, distance, planned visits, price and ratings. You see every point and make the choice.
- The contractor picks a date, does the work and sends a bill. The renter confirms and rates.

**Rent**
- Leases with a start, end, service costs and deposit.
- One click creates the month's invoices. Nobody is charged twice, and part of a month is charged per day.
- Import your bank statement as CSV. Clear matches are selected, and you decide about the rest.
- Part payments, overdue amounts and reminders.

**Renters and homes**
- Import renters, homes and leases from a CSV file, check the problems first, and invite people.
- Floor plans with rooms and equipment. Renters tap a room to say where the problem is.
- The agent explains each invoice and what changed. A question pauses reminders until a person answers.
- A knowledge base that the agent answers from.

**Safe by design**
- Gas, fire, carbon monoxide, electricity and flooding follow fixed rules, before any AI.
- The AI proposes. Code checks amounts and permissions, and people decide.
- The database itself keeps organisations apart.

## Install

With Docker, including a database. First copy `.env.example` to `.env` and fill in `BETTER_AUTH_SECRET` and `DB_PASSWORD`.

```bash
docker compose up -d --build
docker compose exec app node setup.cjs --org "Canal Homes" --email you@example.com
```

Open the invitation link it prints. It also runs on any PostgreSQL 14 or newer, for example from Supabase, AWS, Azure or Google Cloud. [Installing](docs/install.md) covers that, plus email and the AI model.

## Before real renters use it

This is a young project. Before you use it for real homes, arrange:

- **A professional review of the safety texts** in `src/i18n/core.ts`. Emergency numbers are Dutch.
- **Someone on call.** The app emails managers about an emergency and repeats it, but email is not a guaranteed alarm.
- **A privacy review**: retention periods, and an agreement with your AI provider if you use one.
- **Backups** of your database.

It takes no online payments, amounts are in euros, and photos are stored in the database. The Turkish texts still need a native speaker's check.

## Something else you need?

- [Condo](https://github.com/open-condo-software/condo): a large platform for management companies, with a marketplace and mini-apps.
- [OpenProperty](https://github.com/clawnify/OpenProperty): a compact rent ledger for landlords, without a renter portal.
- [PropertyWebBuilder](https://github.com/etewiah/property_web_builder): websites for property listings.

They inspired parts of this project. No code was copied.

## Contributing

Bug reports, translations and code are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems [privately](SECURITY.md).

## Licence

[MIT](LICENSE) © Floris Bruin. Use it for anything, also commercially, and keep the copyright notice. Libraries keep their own licences, all of them permissive in what the app ships. `npm run licenses` checks that, and the Docker image contains the full list.
