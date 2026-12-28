# Roadmap

`[x]` means it is built. `[ ]` means it is next.
How the system works today is in [ARCHITECTURE.md](ARCHITECTURE.md).
Specs and tickets are in GitHub Issues.

## Focus

Quotify writes price quotes on WhatsApp for any business whose price depends
on what the client asks for. It asks for what is missing, calculates the
price, and sends a real quote.

The agent is the same for every business. Only the owner's setup changes:

| Business | Client asks | Price type |
|---|---|---|
| Print shop | Banner 1m x 3m | Per m² |
| Cleaning | Office of 120 m², twice a week | Per m² + option |
| Car rental | A car for 4 days | Per day |
| Catering | Lunch for 80 people | Per piece (person) |

## Done

**Agent**

- [x] Catalog search by meaning (pgvector)
- [x] Price by quantity tiers
- [x] Agent loop, written by hand first, then rebuilt with LangGraph
- [x] Memory of the whole conversation
- [x] Several items in one message
- [x] A confirmed quote becomes an order
- [x] First evals: catalog search, order confirmation, several items, whole chats

**Backend**

- [x] Business accounts: sign up, log in, refresh, log out
- [x] Catalog create, read, update and delete
- [x] WhatsApp webhook: signature check, no duplicate messages, reply in the background
- [x] Guardrails: confidence score and rate limit hold a reply for review
- [x] Review endpoints: list, approve, reject
- [x] Order endpoints: list, read, change status
- [x] Write to a client on WhatsApp, and pause the agent for one conversation
- [x] Failed WhatsApp sends are retried and logged

**Dashboard**

- [x] Landing page and login
- [x] Catalog, inbox, chat, review queue and quote history
- [x] Orders page: list, details, mark done or cancelled, undo
- [x] Message box in the chat, with pause and resume for the agent
- [x] Live updates: new messages, held replies and orders appear by themselves

## Next

Each phase needs the one before it.

### Phase 1: Fix and redesign

Fixes:

- [x] Remove the old hand-written loop (`app/agent/loop.py`) and its tests
- [x] Confirm the right quote when the client says "ok" after a side question.
      Today the code takes the last reply, and it may have no price.
- [x] Save only replies with a price as quotes
- [x] Let the owner edit the price on the review card. The order uses that price.
- [x] Stop Gemini calls from blocking the server
- [x] Repair the search eval. It expects number ids, but the catalog uses UUIDs.

Redesign:

- [x] Choose a new look: colors, fonts and shared components
- [x] Design for phones first, then adapt to large screens
- [x] Dashboard in French, Arabic (right to left) and English
- [x] Redesign the landing, login, inbox, review, history and catalog pages
- [x] Show the chat next to the inbox list on large screens
- [x] Show the client's message on each review card
- [x] Add a home page: today's quotes and what needs the owner
- [x] Settings page: general and agent settings
- [x] Sidebar that collapses on large screens
- [x] Clear feedback for every action: messages, undo, unsaved text
- [x] Import and export prices as CSV, with a preview before saving

Keep the catalog form simple here. Phase 2 changes it.

### Phase 2: Pricing for any business

- [ ] Price types: per piece, per m², per hour or day, fixed
- [ ] Options that change the price, like "urgent +20%"
- [ ] Questions the agent must ask before it gives a price
- [ ] New catalog form for this setup

No custom formulas. If a request does not fit, the agent sends it to the owner.

### Phase 3: Safer agent

- [ ] The AI reads the message, then code calculates the price (still on LangGraph)
- [x] Code checks the price in the reply before it is sent
- [x] Questions about discounts, delivery and other rules wait for the owner
- [x] Clear hold rules replace the confidence score, like "total too high" or
      empty/garbled replies

### Phase 4: Real quote

- [ ] PDF quote with a number, an expiry date and versions
- [ ] Send the PDF on WhatsApp
- [x] Orders page in the dashboard

### Phase 5: Proof

- [ ] About 50 eval cases across 3 businesses. Write the first ones during
      phases 2 and 3.
- [ ] Eval results in the README

### Phase 6: Show it

- [ ] Live demo: pick a business and chat with its agent, no WhatsApp needed
- [x] New README with a demo and screenshots
- [ ] Portfolio page

## Not in this version

- Voice notes and photos
- Follow-up messages and long-term client memory
- Business FAQ answers (hours, delivery, payment)
- Multi-agent split
- Connecting WhatsApp from the dashboard (Meta Embedded Signup)
- Email verification and password reset
- Background job queue, error tracking and metrics
- A limit on the conversation history sent to Gemini
