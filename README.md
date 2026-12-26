<p align="center">
  <a href="https://openpropertymanager.github.io/open-property-manager/"><img src="public/social.png" alt="Open Property Manager: open-source property management with an AI service agent" width="100%"></a>
</p>

<h1 align="center">Open Property Manager</h1>

<p align="center">
  Open-source property management with an AI service agent.<br>
  Repairs, rent, contractors and owner statements in one place.
</p>

<p align="center">
  <a href="https://github.com/OpenPropertyManager/open-property-manager/actions/workflows/ci.yml"><img src="https://github.com/OpenPropertyManager/open-property-manager/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/OpenPropertyManager/open-property-manager/actions/workflows/codeql.yml"><img src="https://github.com/OpenPropertyManager/open-property-manager/actions/workflows/codeql.yml/badge.svg?branch=main" alt="CodeQL"></a>
  <a href="https://github.com/OpenPropertyManager/open-property-manager/releases"><img src="https://img.shields.io/github/v/release/OpenPropertyManager/open-property-manager?color=2159d9" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-2159d9" alt="MIT licence"></a>
</p>

<p align="center">
  <a href="https://openpropertymanager.github.io/open-property-manager/demo/"><b>Live demo</b></a> ·
  <a href="https://openpropertymanager.github.io/open-property-manager/">Website</a> ·
  <a href="docs/install.md">Install</a> ·
  <a href="docs/architecture.md">How it is built</a> ·
  <a href="docs/comparison.md">Compare</a> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="https://github.com/OpenPropertyManager/open-property-manager/discussions">Discussions</a>
</p>

For landlords, housing associations and property managers. Renters report repairs and ask about invoices in a chat with an AI service agent. You approve, the right contractor comes, and the renter confirms it is solved. In English and Dutch, and free to copy, change and sell.

**How a repair goes**

1. **Report.** The renter tells the agent what is wrong. Fixed safety rules check every message first, so a gas smell gets safety steps at once.
2. **Decide.** The manager sees the report, the usual cost and the contractors that fit, and approves one.
3. **Fix.** The contractor picks a time, does the work and sends a bill.
4. **Confirm.** The renter says whether it is solved. If not, it opens again.

| What needs you today | Contractors compared for a repair |
|---|---|
| ![Overview for a manager: rent received, homes let and what needs attention](src/site/shots/en/overview.webp) | ![Contractors compared for a leak, with a map and a score for each](src/site/shots/en/assign.webp) |
| **Safety steps that never wait for AI** | **Bank payments matched to invoices** |
| ![Fixed gas safety steps in the renter's chat](src/site/shots/en/safety.webp) | ![Bank payments, each with the invoice it pays](src/site/shots/en/bank.webp) |

## Try it

Open the [live demo](https://openpropertymanager.github.io/open-property-manager/demo/), or run it yourself with Node.js 20.19 or newer:

```bash
npm install
npm run dev
```

Open http://localhost:3000/demo and choose a role: renter, manager, contractor or owner. You need no database, account or API key. Everything is fictional and stays in your browser.

## What it does

| | |
|---|---|
| **Repairs** | From a chat message to a confirmed fix. Contractors are ranked on fixed rules that you can see, and you choose. |
| **Rent** | Leases, invoices, bank files matched to invoices, reminders, late fees and the yearly settlement of service costs. |
| **Documents** | Leases from a template, signed in the app, and certificates that warn before they expire. PDF files open in the page, also on a phone. |
| **Inspections** | Room by room with photos, compared at move-out. |
| **Owners** | Their own view of their homes, management fees and monthly statements. |
| **Safety** | Gas, fire, carbon monoxide, electricity and flooding follow fixed rules, before any AI. |

<details>
<summary><b>Every feature</b></summary>
<br>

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
- Keep quotes, reports and photos with the repair, and the invoice of a contractor with the bill. A quote is for the office only, until you share it.
- Read PDF files in the page, also on a phone. Download invoices, statements and leases as PDF.

**Owners**
- Each owner has a management fee, their own view of their homes, and monthly statements you publish.

**Renters and homes**
- Add renters one by one, or import renters, homes and leases from a CSV file and check the problems first.
- Floor plans with rooms and equipment. Renters tap a room to say where the problem is.
- The agent explains each invoice and what changed. A question pauses reminders until a person answers.
- A knowledge base that the agent answers from, and tasks for checks and deadlines.

**Your own view**
- Search everything with Ctrl K, see what waits under the bell, and create something new from any page.
- Light or dark, eight colours, the menu, text size and spacing: everyone chooses their own.

**On a phone**
- Every screen is made for a phone too, and the app can be added to the home screen.

**Safe by design**
- Gas, fire, carbon monoxide, electricity and flooding follow fixed rules, before any AI.
- The AI proposes. Code checks amounts and permissions, and people decide.
- The database itself keeps organisations apart.

</details>

## Install

With Docker, including a database. First copy `.env.example` to `.env` and fill in `BETTER_AUTH_SECRET` and `DB_PASSWORD`.

```bash
docker compose up -d --build
docker compose exec app node setup.cjs --org "Canal Homes" --email you@example.com
```

Open the invitation link it prints. It also runs on any PostgreSQL 14 or newer, for example from Supabase, AWS, Azure or Google Cloud. [Installing](docs/install.md) covers that, plus email, online payments and the AI model.

## Built with

Next.js, React, TypeScript, Tailwind CSS and PostgreSQL. The AI model is optional: without one, a scripted agent asks the questions. The rules for repairs and money are plain functions without a database or framework, so they are easy to test and to use elsewhere. [How it is built](docs/architecture.md)

## Before real renters use it

This is a young project. Before you use it for real homes, arrange:

- **A professional review of the safety texts** in `src/i18n/core.ts`. Emergency numbers are Dutch.
- **A legal check of the lease and letter templates**, and of late fees. The templates are examples.
- **Someone on call.** The app emails managers about an emergency and repeats it, but email is not a guaranteed alarm.
- **A privacy review**: retention periods, and an agreement with your AI provider if you use one.
- **Backups** of your database.

There is no direct bank link, amounts are in euros, and files are stored in the database. Online payments were tested with a stand-in for Mollie, not yet with a real account.

## Something else you need?

- [Condo](https://github.com/open-condo-software/condo): a large platform for management companies, with a marketplace and mini-apps.
- [OpenProperty](https://github.com/clawnify/OpenProperty): a compact rent ledger for landlords, without a renter portal.
- [PropertyWebBuilder](https://github.com/etewiah/property_web_builder): websites for property listings.

[The full comparison](docs/comparison.md) also covers what is still missing here. They inspired parts of this project. No code was copied.

## Contributing

Bug reports, translations and code are welcome. Ask questions and share ideas in [Discussions](https://github.com/OpenPropertyManager/open-property-manager/discussions). For code, start with [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems [privately](SECURITY.md).

## Licence

[MIT](LICENSE) © Floris Bruin. Use it for anything, also commercially, and keep the copyright notice. Libraries keep their own licences, all of them permissive in what the app ships. `npm run licenses` checks that, and the Docker image contains the full list.
