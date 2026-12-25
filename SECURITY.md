# Security

Found a vulnerability? Please report it privately through **Report a vulnerability** on the Security tab, not in a public issue. Include the steps to reproduce it. Only the latest version gets fixes.

## How the app protects data

- Every change goes through one permission check, on the server when accounts are on.
- The database only shows a request the data of its own organisation, even when a query has a mistake.
- Accounts need an invitation. Links work once and expire after 7 days, and only a hash is stored.
- Access is checked on every request, so it ends as soon as someone moves out.
- The AI model gets no email address, phone number or other renter's data, and cannot change anything itself.
- Emails say what happened and link to the app. They leave out what people wrote in the chat.

## Known limits

- There is no two-factor sign-in yet.
- The content security policy allows inline scripts, which Next.js needs.
- The sign-in limit relies on a proxy that overwrites `X-Forwarded-For`.
