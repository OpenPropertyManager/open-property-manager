# Changelog

This project follows [semantic versioning](https://semver.org). Before 1.0, a minor version may contain breaking changes.

## Unreleased

**The agent, with an AI model switched on**
- Passes a question to your manager with a button that really does it
- Knows the status and planned visit of a request that was sent, and no longer asks to send something that can't be sent
- Sees a photo without text, and the last photo from earlier in the chat
- When the built-in agent takes over halfway, it keeps what was collected and asks how bad it is, instead of taking any message for the answer
- Managers see a notice when the model stops answering, and the server log shows the tokens and time of each answer

**Safety**
- Recognises a danger told in two or three messages, such as "a strange smell" and then "like gas"

**For contributors**
- The rules are split into one file per subject in `src/core/rules`. Nothing changes for users
- The lint check keeps the core, the server, the app and the website apart

## 0.6.1

- The built-in agent understands more everyday reports: lights, no electricity, water pressure, a doorbell, a chirping smoke alarm, appliances and mice
- A conversation with photos opens at the newest message
- A request that the renter doesn't send no longer keeps its subject in the office's list

**The agent**
- Recognises many more descriptions of danger in English and Dutch, with typing mistakes, and also a stuck lift, a break-in or a balcony that gives way
- When it isn't sure, it offers "It's dangerous". It can still miss a sentence it hasn't seen
- A problem can be "Somewhere else", such as the stairwell. It asks for the room at most twice
- Passes questions about rules and money to the office instead of treating them as a repair

**When things go wrong**
- When the server can't answer, the app says so. Before, it showed the made-up records of the demo
- A page that fails shows a clear message with a way back, instead of an empty screen
- The demo works when the browser blocks storage, and survives damaged saved data
- A message with half an emoji or an invisible character is no longer refused by the database
- Adding files and rooms, and practice payments, also work on a plain http address in your own network

**Fixed**
- Demo: a message from the contact page opened a conversation that doesn't exist
- An owner statement published just after midnight could be refused
- The move-out date no longer jumps back while you type
- Closing a window puts the keyboard back on the button that opened it
- Very long names and addresses stay on the screen of a phone

## 0.6.0

A new design, with the same pages in a clearer order.

**Finding your way**
- The menu is grouped by subject: repairs, homes and people, money, office. It folds to icons
- Search everything with Ctrl K: pages, renters, homes, contractors, tickets, invoices and documents. It runs in the browser, over what you may already see
- A bell with everything that waits for you, and a button to create a repair, renter, home, lease, rent invoices or document from any page
- Shows where you are above every page

**Files and PDF**
- Files on a repair: quotes, reports and photos of the result. A contractor's file is for the office only, until the office shares it. Owners don't see them
- A contractor can send the invoice itself along with the bill, and the office opens it next to the checks
- PDF files open inside the page, also on a phone, with the text for screen readers
- Download invoices, statements and written documents as a real PDF. A name with letters outside Western European writing uses the print window of the browser
- The demo has thirteen sample papers, such as a quote, a gas check, an energy label and contractor invoices, and photos with each repair. All made up, and every paper says so

**Overview**
- Rent per month, received and still open, and repairs by status
- The latest repairs, and shortcuts for what you do most

**Settings**
- Four pages: general, team and roles, integrations, and appearance
- A table of what each role may do, checked against the real rules by a test
- Appearance: light, dark or like your device, eight colours, menu colour, font, text size, corners, spacing, page width and six presets. Saved in your own browser. Every colour keeps enough contrast to read

## 0.5.1

- The Docker image is ready within minutes, for Intel, AMD and ARM

## 0.5.0

First public version.

**Following up on repairs**
- Settings has an emergency number, which renters see with the safety steps, and a backup email address that also hears about an emergency nobody takes over
- Repairs that stand still are marked: no answer to an offer, a visit that passed, or a renter who doesn't confirm
- A repair shows earlier repairs in the home, and the same kind of problem elsewhere in the building
- How long repairs take, counted from their history, below the list of tickets
- A gas certificate can have an end date. After it, the contractor can't get gas work
- A contractor can say why a visit moves, for example because a part has to be ordered

**Languages and website**
- The app and the website are in English and Dutch
- Everything starts in English. Links in Dutch emails and invitations open the app in Dutch
- The website and the demo can link to your own contact page for property managers who want help (`NEXT_PUBLIC_HELP_URL`)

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
