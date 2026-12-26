# Comparison

What property management software usually does, and where Open Property Manager stands. Checked on 25 December 2026 against the public pages and repositories linked below. We did not test the other products ourselves. "Not mentioned" means we found nothing about it, not that it is missing. Corrections are welcome.

| | Open Property Manager | [OpenProperty](https://github.com/clawnify/OpenProperty) | [Condo](https://github.com/open-condo-software/condo) | [MicroRealEstate](https://github.com/microrealestate/microrealestate) | [Proqerty](https://www.proqerty.com/nl/) |
|---|---|---|---|---|---|
| Licence | MIT | MIT | MIT | Source available (SUL 2.0) | Commercial |
| Price | Free | Free | Free | Free up to 5 homes, private use | From €29.99 a month |
| Rent invoices and payments | Yes | Yes | Yes | Yes | Yes |
| Bank statement matching | CSV and CAMT.053 | CSV and CAMT.053 | Not mentioned | Not mentioned | Paid add-on |
| Repairs | Yes | Yes | Yes | Not mentioned | Yes |
| Portal for renters | Yes | No | Separate app | Yes | Yes |
| Portal and statements for owners | Yes | No | Not mentioned | Not mentioned | Yes |
| Portal for contractors | Yes | List of vendors | Not mentioned | Not mentioned | Not mentioned |
| AI for renters | Yes | Not mentioned | Separate app | Not mentioned | Not mentioned |
| Fixed safety rules in the chat | Yes | Not mentioned | Not mentioned | Not mentioned | Not mentioned |
| Rent increases | Yes | Not mentioned | Not mentioned | Not mentioned | Yes |
| Lease and letter templates | Yes | Not mentioned | Not mentioned | Yes | Beta |
| Direct bank link | **Not yet** | No | Not mentioned | Not mentioned | Paid add-on |

## What is missing here

- **A direct bank link.** You import a bank file yourself. A link needs a contract with a licensed provider.
- **Full accounting.** You can export invoices, payments and bills for your accountant. Commercial suites such as Buildium and AppFolio do the bookkeeping too.
- **Certified electronic signatures.** Signing here means typing your name while signed in.
- **Direct debit, and refunds from the app.** Renters pay online through Mollie, one invoice at a time. Refunds are made in Mollie, and the invoice follows.
- **Tools for privacy requests**, such as export and deletion per renter.
- **Proof in practice.** The others have users. This project has none yet.

The [roadmap](../ROADMAP.md) shows what comes first.

## Choose something else if

- you want rent collected by direct debit, or full bookkeeping: choose a commercial product
- you manage large apartment buildings with many staff: look at Condo
- you only want a rent ledger: OpenProperty is smaller
- you want a website for listings: see [PropertyWebBuilder](https://github.com/etewiah/property_web_builder)
