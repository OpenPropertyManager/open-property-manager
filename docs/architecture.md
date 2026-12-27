# How it is built

Next.js, React, TypeScript and PostgreSQL. One idea explains most of the code: **every change is a command, and one pure function applies it.**

```
who + command + data  →  apply()  →  new data
```

The demo runs that function in the browser. With a database, the server runs the same one inside a transaction. The rules are written and tested once.

| Path | Purpose |
|---|---|
| `src/core/workflow.ts` | `apply(state, command, who and when)`: checks permission and passes the command to its rule |
| `src/core/rules` | The rules, one file per subject: the conversation (`talk`), `repairs`, `people`, `money`, `papers` and `office` |
| `src/core/access.ts` | Who may do what, and who may see what |
| `src/core/safety.ts` | Fixed rules for gas, fire, carbon monoxide, electricity and flooding |
| `src/core/dispatch.ts` | Contractor matching |
| `src/core/rent.ts` | Leases, monthly charges, balances and bank matching |
| `src/core/papers.ts` | Reading documents, templates and inspections, and splitting service costs |
| `src/core/ledger.ts` | Export for an accountant |
| `src/core/time.ts` | Days in the time zone of the organisation |
| `src/core/owners.ts` | Statements for owners |
| `src/core/overview.ts` | What needs a decision today |
| `src/core/notices.ts` | Who should hear about a change |
| `src/core/agent.ts` | The agent interface and the scripted agent |
| `src/server/model-agent.ts` | The language model |
| `src/server/db` | PostgreSQL schema and storage |
| `src/server/mail.ts` | Email queue |
| `src/core/pdf.ts`, `src/core/sheet.ts` | Writing PDF files: invoices, statements and documents |
| `src/client/samples.ts` | The papers in the sample data, written from the sample records |
| `src/server/files.ts` | Files and pictures |
| `src/server/payments.ts` | Online payments |
| `src/server/team.ts` | Who can manage, and taking that away |
| `src/app/(app)`, `src/client`, `src/components` | The screens of the app |
| `src/app/(site)`, `src/site` | The public website, as plain pages without the app's code |
| `src/i18n` | All texts |
| `src/testing` | A robot that presses random buttons, for the tests |

`npm run lint` keeps the layers apart: the core doesn't use the server or the screens, the server doesn't use the screens, and the website doesn't use the app.

`src/core` knows nothing about React, databases, cloud providers or AI models, so you can put another interface on top of it.

## The agent proposes, people decide

1. The safety rules check every message first. If one matches, the renter gets fixed instructions and the managers an alarm. No model is involved.
2. Otherwise the model, or the scripted agent, proposes an answer or a draft request.
3. Code checks the proposal: the room and invoice must exist, and amounts and cost ranges come from the data.
4. The renter confirms the request. A manager approves it and chooses the contractor.

If the model is slow, fails, refuses or is over its limit, the scripted agent answers. It keeps what the model collected and asks for the rest. Each answer records who gave it, so managers see a notice when the model stops.

## Contractor matching

First hard rules: the trade, the gas certificate, availability, and 24/7 service for an emergency. Then a score from travel time, planned visits nearby, first free moment, quality and price. Few ratings count less than many, so one bad review can't sink a newcomer. The manager sees the parts of the score and makes the choice.

## Data

One row per record (home, renter, ticket, lease, invoice) with its content as JSON. Each organisation has a version number, and one command at a time can change it, so two people can't overwrite each other.

Requests run as a database role that can only reach the current organisation, through row-level security. A forgotten filter in a query returns nothing instead of someone else's data.

This keeps the code small and suits organisations with up to some thousands of homes: a request loads the data of one organisation. Larger portfolios need separate tables for the busiest records.

Files have their own table, with the same separation. A document, repair, bill, inspection, chat message or home refers to a file by id, and the server only returns a file to someone who can see what refers to it. Files that nothing refers to are removed after a day. The demo keeps files in the browser (IndexedDB).

## Rent

- A rent run makes one invoice per lease per month. Running it twice charges nobody twice.
- Part of a month is charged per day.
- An invoice is paid when its payments add up to its total. Payments can be undone.
- A bank line is matched automatically only when it mentions the invoice number, or when both the payer's name and the exact amount fit. Everything else is a suggestion. Importing the same statement again changes nothing.
- An online payment is a bank line from the payment provider. Its webhook only carries an id, so the server fetches the payment with its own key before it records anything. The core then makes the payments on the invoice add up to what the provider kept. So the same news twice changes nothing, and a refund or chargeback opens the invoice again.
- When a lease ends earlier or later, or its amounts change, invoices that were already made are corrected with an extra line.
- Service costs are split evenly over the homes they are for, and then over the days a lease ran. Days without a renter stay with the landlord.
