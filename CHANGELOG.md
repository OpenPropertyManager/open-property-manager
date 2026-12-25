# Changelog

This project follows [semantic versioning](https://semver.org). Before 1.0, a minor version may contain breaking changes.

## 0.3.0

First public version, under a new name: Open Property Manager.

**New**
- Website in three languages. The demo moved to `/demo`
- Owners with a management fee, their own view and monthly statements
- Overview of what needs a decision, tasks, and rent increases
- Log a repair for someone who phones or for an empty home
- Add and edit renters, homes and rooms by hand, and plan a move-out
- CAMT.053 bank files, and matching on an account that paid before
- Answers to contact requests, printable invoices with payment details, invitations for colleagues

**Fixed**
- More ways to describe gas, fire and carbon monoxide are recognised as an emergency
- Water near electricity or through a ceiling reaches the right trade
- A renter can't be charged twice for the same month, also not by hand
- Invoices can be cancelled or lowered, bills rejected with a reason and corrected, visits moved or cancelled
- No travel time is shown for an address that is not on the map
- Tables fit a phone

## 0.2.0

First working version, not published.

- Repairs from report to rating, with an AI service agent and fixed safety rules
- Explainable contractor matching
- Leases, monthly rent invoices, part payments and matching a bank statement
- Homes with floor plans, renter import and onboarding, knowledge base
- Accounts by invitation, PostgreSQL with separated organisations, Docker
- Email alerts, repeated for an emergency until someone takes over
- English, Dutch and Turkish
