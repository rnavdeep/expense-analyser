# Registration & Email Verification Flow (backend contract)

> Mirrors `docs/REGISTRATION_FLOW.md` in the ExpenseApi repo
> (branch `feat/registration-email-verification`). This copy exists so the
> frontend work has the API contract on hand without cross-referencing the
> other repo.

## Why this changed

The previous `Register` endpoint created a login-ready account with no proof
of email ownership, let the caller self-assign any role (including `Admin`)
via a `Roles` field in the request body, and had dead code left over from a
tutorial template. The API now requires email verification before login and
no longer accepts a `roles` field at all.

## Endpoints

### `POST /api/Auth/Register`
Body: `{ email, userName, password }` — `password` must be 8+ chars, meeting
the existing complexity policy (upper/lower/digit/symbol).

- Creates the account with the default `Reader` role. **`roles` is no longer
  a valid field on this request** — sending one is simply ignored.
- Sends a verification email containing a link to
  `{FRONTEND_BASE_URL}/confirm-email?userId=...&token=...`.
- Returns `201 Created` with a generic success message. The account **cannot
  log in yet**.
- Rate-limited to 5 requests/minute per IP.

### `GET /api/Auth/ConfirmEmail?userId=&token=`
Meant to be called by a `/confirm-email` page that reads `userId`/`token`
from its own query string and forwards them here. On success, login is
allowed.

### `POST /api/Auth/ResendConfirmation`
Body: `{ email }`. Always returns the same generic response regardless of
whether the email is registered or already confirmed — don't treat the
response body as a signal of whether the account exists.

### `POST /api/Auth/Login`
Unchanged request/response shape, but now rejects the login with
`400 { isLoggedIn: false, error: "Please verify your email before logging in." }`
if the account's email isn't confirmed yet.

## Sequence

```
Frontend                          API
   |--- POST /Register ---------->|  creates account (EmailConfirmed=false)
   |                               |  sends verification email
   |<---- 201 Created -------------|
   |                               |
   |   (user clicks emailed link, lands on /confirm-email?userId=&token=)
   |--- GET /ConfirmEmail -------->|  ConfirmEmailAsync -> EmailConfirmed=true
   |<---- 200 OK -------------------|
   |                               |
   |--- POST /Login --------------->|  now succeeds, sets jwtToken cookie
   |<---- 200 { isLoggedIn: true } -|
```

## Frontend work this implies (not yet built)

- A `/confirm-email` route/page that reads `userId` and `token` from the
  query string, calls `GET /api/Auth/ConfirmEmail`, and redirects to login
  on success (with an error state for invalid/expired tokens).
- A "resend confirmation email" affordance — e.g. surfaced on the login page
  when login fails with the "verify your email" error — that calls
  `POST /api/Auth/ResendConfirmation` with the entered email.
- Remove any `roles` field from the registration form/request payload if one
  currently exists — the backend no longer reads it.
- Enforce an 8-character password minimum client-side to match the new
  server-side policy, and surface the "check your email" message after a
  successful register instead of treating it as an immediate login.

## Reference

Full implementation detail and backend config lives in the ExpenseApi repo:
`docs/REGISTRATION_FLOW.md` on branch `feat/registration-email-verification`.
