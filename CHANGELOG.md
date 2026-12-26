# Changelog

This project follows [semantic versioning](https://semver.org). Before 1.0, a minor version may contain breaking changes.

## Unreleased

- Settings has an emergency number, which renters see with the safety steps, and a backup email address that also hears about an emergency nobody takes over
- Repairs that stand still are marked: no answer to an offer, a visit that passed, or a renter who doesn't confirm
- A repair shows earlier repairs in the home, and the same kind of problem elsewhere in the building
- How long repairs take, counted from their history, below the list of tickets
- A gas certificate can have an end date. After it, the contractor can't get gas work
- A contractor can say why a visit moves, for example because a part has to be ordered
- The app and the website are in English and Dutch. Turkish is gone, except that danger described in Turkish is still recognised
- Everything starts in English. Links in Dutch emails and invitations open the app in Dutch
- The website and the demo can link to your own contact page for property managers who want help (`NEXT_PUBLIC_HELP_URL`)
- The install commands on the website are no longer cut off

## 0.5.0

First public version.

**Safety**
- More ways to describe gas, smoke, carbon monoxide and water near electricity are recognised, with fewer false alarms
- A danger in a contact request becomes an emergency
- The alarm sounds again when a renter reports the same danger after someone took over

**New**
- A page per renter and per invoice, and a search for leases
- Enter a visit, a decline or a bill for a contractor who only phones
- Change the kind of work, turn a question into a repair, and open a closed repair again
- Use money that was paid too much for another invoice, or record that it was paid back
- Undo an approved bill and a refund of service costs
- See who can manage in Settings, and take access away
- Refunds and chargebacks from Mollie open the invoice again
- First steps for a new organisation in the overview
- `/api/health`, and backup steps in the install guide

**Better**
- Changing a lease corrects the invoices that were already made
- Someone who moved out can still sign in for invoices and papers, and sees nothing else
- An overpayment or a payment for several invoices is suggested from the bank file
- Email keeps trying for five days, and managers see when it doesn't work
- Photos in chats and floor plans are stored as files, so the app stays quick
- Limits on wrong passwords per address, and on photos and actions per person
- A layout for tablets

**Upgrading from 0.4:** make a backup and run `npm run setup`. Pictures move to the files table at the first change after that.

## 0.4.0

Not published.

**New**
- Documents with a home or renter, with an end date, and PDF or picture files
- Leases and letters from your own templates, signed by the renter in the app
- Inspections per room with photos, compared with the move-in
- Yearly settlement of service costs, per home and per day
- Online payments through Mollie
- Late fees, always added by a person
- Several renters on one lease
- Export for an accountant
- A time zone per organisation. "Today" no longer changes at midnight UTC

**Phones**
- A tab bar at the bottom, forms that open from below with their buttons in sight, and larger buttons
- The chat uses the whole screen
- The app can be added to the home screen

**Upgrading from 0.3:** run `npm run setup` once, as with every update. Existing data stays as it is, and the time zone starts as Europe/Amsterdam.

## 0.3.0

Not published. A new name: Open Property Manager.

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
