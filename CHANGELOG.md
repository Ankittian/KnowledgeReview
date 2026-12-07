# Changelog

## 2026-12-04

### Added
- **`customer` user role.** Chat-only accounts, assigned by an admin in Admin → People (also available when approving a
  pending sign-up). Self-signup still creates `functional` accounts only.
- **Customer token for the new MCP.** New optional env var `KG_NEW_MCP_TOKEN_CUSTOMER` (same `spectrum-kg-new` server and
  `KG_NEW_MCP_URL` as the technical and functional tokens). Customer chats need only the URL and this token; without it only
  customer chats are unavailable and technical/functional users are unaffected.
- Customer chats always use SpectrumERP-new with the customer token, enforced on the server (a client-supplied KB is
  ignored; old-KB chats are read-only for customers). They are sent with `X-App-User-Role: customer`.
- A customer's answer style is permanently **Customer**: shown as such in the chat, in Admin → People and on the admin chat
  detail page and the All chats list, and `setUserAnswerRole` refuses to change it. Underneath it behaves as functional (no new enum value).
- Customer answer style and instructions come from the MCP server itself; the app adds no prompt text.
- **Request a role at sign-up.** The sign-up form has a "Role you are requesting" field (Functional, Technical, Customer;
  `admin` is never requestable). It is stored in the new nullable `users.requested_role` column and shown on the pending
  card in Admin → People, where it pre-selects the approval dropdown. It is only a hint: the account stays pending with no
  access until an admin approves, and the admin can pick any role. Invalid or missing values fall back to Functional.
- **Roles can change safely.** A chat remembers whether it was opened by a customer (`conversations.as_customer`, new
  column) and keeps that token for its whole life, because an MCP session stays bound to the token that opened it.
  If a customer later becomes functional/technical, their customer chats keep working on the customer token (still subject
  to the usual SpectrumERP-new approval). If someone becomes a customer, their older chats are read-only (they would
  otherwise run on a technical/functional token); they start new chats on the customer token.
- Migration: `customer` row added to `roles` (`db/schema.sql` seed and idempotent insert in `db/migrations.sql`).

### Changed
- Intent classification is unchanged: customers use the functional checks (`common+functional`). Customer-specific checks
  will be added later.
- Customers see only Chat, Account and Profile. Today, Progress, Leaderboard and Browse redirect to `/chat`; the
  flashcard widget, welcome tour, knowledge-base selector and answer-style badge are hidden for them.
- `/api/reviews` and `/api/events` return 403 for customers (flashcard endpoints; customers are chat-only).
- `scripts/export-schema.mjs` seeds the `customer` role, so regenerating `db/schema.sql` keeps it.
- `kbServer` refuses (`configured: false`, empty token) a customer asking for the old KB; it never falls back to the old token.
- Admin → People shows "Customer" for answer style and "Always (customer token)" for SpectrumERP-new access.

### Deploy notes
- Run `npm run db:init` to add the `customer` role, the `users.requested_role` column and the `conversations.as_customer` column to existing databases, then set `KG_NEW_MCP_TOKEN_CUSTOMER` (and
  `KG_NEW_MCP_URL`) in `.env`.
