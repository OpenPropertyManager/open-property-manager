<p align="center">
  <img src="public/social.png" alt="Open Property Manager: open-source property management with an AI service agent" width="100%">
</p>

<p align="center">
  <a href="https://open-property-manager.github.io/open-property-manager/"><b>Website and live demo</b></a> ·
  <a href="docs/install.md">Install</a> ·
  <a href="docs/comparison.md">Compare</a> ·
  <a href="docs/architecture.md">How it is built</a> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/open-property-manager/open-property-manager/actions/workflows/ci.yml"><img src="https://github.com/open-property-manager/open-property-manager/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT licence"></a>
</p>

# Open Property Manager

Property management for landlords, housing associations and property managers. Renters report repairs and ask about invoices in a chat with an AI service agent. You approve, the right contractor comes, and the renter confirms it is solved. Rent, bank payments and owner statements are in the same place.

In English, Dutch and Turkish. Free to copy, change and sell under the MIT licence.

| What needs you today | Contractors compared for a repair |
|---|---|
| ![Overview for a manager: rent received, homes let and what needs attention](src/site/shots/en/overview.webp) | ![Contractors compared for a leak, with a map and a score for each](src/site/shots/en/assign.webp) |
| **Safety steps that never wait for AI** | **Bank payments matched to invoices** |
| ![Fixed gas safety steps in the renter's chat](src/site/shots/en/safety.webp) | ![Bank payments, each with the invoice it pays](src/site/shots/en/bank.webp) |

## Try it

Open the [live demo](https://open-property-manager.github.io/open-property-manager/demo/), or run it yourself with Node.js 20.19 or newer:

```bash
npm install
npm run dev
```

Open http://localhost:3000/demo and choose a role: renter, manager, contractor or owner. You need no database, account or API key. Everything is fictional and stays in your browser.

## What it does

**Repairs**
- The agent asks for the room and how bad it is, and the renter confirms before anything is sent. You can also log a repair for someone who phones.
- A contractor who doesn't use the app can simply phone: you enter the visit and the bill.
- Contractors are ranked on expertise, distance, planned visits, price and ratings. You see every point and make the choice.
- The contractor picks a time, and can move or cancel the visit. Afterwards they send a bill, which is checked against the job.
- The renter confirms and rates, or opens the repair again.

**Rent**
- Leases with a start, end, service costs, deposit and one or more renters, and rent increases announced ahead.
- All invoices of a month in one go. Nobody is charged twice, and part of a month is charged per day.
- Import your bank statement as CSV or CAMT.053. Clear matches are selected, and you decide about the rest.
- Part payments, reminders, corrections and cancelled invoices with a reason.
- Online payments through your own Mollie account, and late fees that you add yourself.
- Yearly settlement of service costs, split per home and per day.
- An export of invoices, payments and bills for your accountant.

**Documents and inspections**
- Leases, letters and certificates with the home or renter they belong to. The overview shows what expires soon.
- Write a lease from a template and let the renters sign it in the app.
- Record a home room by room with photos. At move-out you see what got worse.

**Owners**
- Each owner has a management fee, their own view of their homes, and monthly statements you publish.

**Renters and homes**
- Add renters one by one, or import renters, homes and leases from a CSV file and check the problems first.
- Floor plans with rooms and equipment. Renters tap a room to say where the problem is.
- The agent explains each invoice and what changed. A question pauses reminders until a person answers.
- A knowledge base that the agent answers from, and tasks for checks and deadlines.

**On a phone**
- Every screen is made for a phone too, and the app can be added to the home screen.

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

Open the invitation link it prints. It also runs on any PostgreSQL 14 or newer, for example from Supabase, AWS, Azure or Google Cloud. [Installing](docs/install.md) covers that, plus email, online payments and the AI model.

## Before real renters use it

This is a young project. Before you use it for real homes, arrange:

- **A professional review of the safety texts** in `src/i18n/core.ts`. Emergency numbers are Dutch.
- **A legal check of the lease and letter templates**, and of late fees. The templates are examples.
- **Someone on call.** The app emails managers about an emergency and repeats it, but email is not a guaranteed alarm.
- **A privacy review**: retention periods, and an agreement with your AI provider if you use one.
- **Backups** of your database.

There is no direct bank link, amounts are in euros, and files are stored in the database. Online payments were tested with a stand-in for Mollie, not yet with a real account. The Turkish texts still need a native speaker's check.

## Something else you need?

- [Condo](https://github.com/open-condo-software/condo): a large platform for management companies, with a marketplace and mini-apps.
- [OpenProperty](https://github.com/clawnify/OpenProperty): a compact rent ledger for landlords, without a renter portal.
- [PropertyWebBuilder](https://github.com/etewiah/property_web_builder): websites for property listings.

[The full comparison](docs/comparison.md) also covers what is still missing here. They inspired parts of this project. No code was copied.

## Contributing

Bug reports, translations and code are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems [privately](SECURITY.md).

## Licence

[MIT](LICENSE) © Floris Bruin. Use it for anything, also commercially, and keep the copyright notice. Libraries keep their own licences, all of them permissive in what the app ships. `npm run licenses` checks that, and the Docker image contains the full list.
