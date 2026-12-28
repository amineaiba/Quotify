# Architecture

Current-state summary. Distilled from `docs/specs/` after each
phase ships — this file describes what's built, not what's planned (see
`ROADMAP.md`) and not why a hard-to-reverse decision was made (see
`docs/adr/`).

## Stack

FastAPI + PostgreSQL + pgvector. Gemini (`google-genai`, free tier) for
embeddings and function calling, through its async client, so a slow answer does
not block other requests. SQLAlchemy + Alembic for the DB layer.
LangGraph for the agent loop. Redis for the guardrails rate limiter —
fails open (rate limiting stops, replies still send) if unreachable.

Locally, `db` and `redis` run in Docker (`pgvector/pgvector:pg17` on host
port `5433`, `redis:7-alpine` on host port `6380`); the API runs with
`uv run uvicorn app.main:app --reload` for fast reload. A full
`docker compose up` (API included, `.env.docker`) is for a prod-like run.

## Repo layout

Layer folders under `app/`: `models/`, `schemas/`, `services/`, `routers/`.
One file per feature, same name in every layer — e.g. `models/catalog.py`,
`schemas/catalog.py`, `services/catalog.py`, `routers/catalog.py`. Imports
flow one way: `routers` → `services` → `models`.
`services/catalog_csv.py` is the catalog as a CSV file (export, import preview, import), under `routers/catalog.py`.

`app/llm/` is a package, not a layer — the only place a Gemini client gets
created. `app/agent/` is the same: `graph.py` (LangGraph), `tools.py`,
`prompts/`. The first, hand-written loop is gone — see
`docs/adr/0001-hand-written-loop-before-langgraph.md`.
`app/auth/` too: `users.py` (fastapi-users manager, JWT backend),
`refresh.py` (refresh token create/rotate/revoke).

`app/meta/` (`signature.py`, HMAC verification) and `app/whatsapp/`
(`schemas.py`, `client.py`) are one package per external integration, same
idea as `app/llm/` — Meta/WhatsApp's payload shapes stay out of
`app/schemas/`, which is only for our own API's request/response models.
`routers/webhooks/whatsapp.py` gets its own subpackage so Messenger/
Instagram get their own files and paths later without conflict.

`evals/` sits next to `tests/`, not inside it — evals score retrieval
quality (`recall@k`) and agent behavior (e.g. `confirm_order` accuracy);
both cost real API calls, so they run by hand.

`e2e/server.py` and `frontend/e2e/` are the browser check: the real app on a
fresh `quotify_e2e` database, with Gemini and the WhatsApp send function faked.

The dashboard keeps its texts in one typed dictionary per language
(`frontend/src/lib/i18n/`). The language, theme and sidebar state stay in the
browser. Layout uses logical directions, so Arabic needs no second stylesheet.

## Data model

```mermaid
erDiagram
    BUSINESS ||--o{ CLIENT : has
    BUSINESS ||--o{ REFRESH_TOKEN : has
    BUSINESS ||--o{ CONVERSATION : has
    BUSINESS ||--o{ CATALOG_ITEM : has
    BUSINESS ||--o{ ORDER : has
    CLIENT ||--o{ CONVERSATION : has
    CONVERSATION ||--o{ MESSAGE : has
    CONVERSATION ||--o{ QUOTE : has
    CONVERSATION ||--o{ ORDER : has
    QUOTE ||--o| ORDER : confirmed_as
    CATALOG_ITEM ||--o{ CATALOG_ITEM_TIER : has

    BUSINESS {
        uuid id PK
        string name
        string email
        string hashed_password
        string api_key
        string whatsapp_phone_number_id "unique, nullable"
        bool is_active
        bool is_superuser
        bool is_verified
        bool agent_enabled
        string agent_mode "ask_always | careful | balanced"
        int max_auto_quote_total "nullable — hold quotes above this total in balanced mode"
        datetime created_at
    }
    CLIENT {
        uuid id PK
        uuid business_id FK
        string phone_number
        string name
        datetime created_at
    }
    REFRESH_TOKEN {
        uuid id PK
        uuid business_id FK
        string token_hash
        datetime expires_at
        datetime revoked_at
        datetime created_at
    }
    CONVERSATION {
        uuid id PK
        uuid business_id FK
        uuid client_id FK
        string channel
        datetime created_at
        datetime last_message_at "nullable — sorts the inbox"
        datetime agent_paused_at "nullable — set while the agent is paused"
        datetime agent_resumed_at "nullable — older client messages get no reply"
    }
    MESSAGE {
        uuid id PK
        uuid conversation_id FK
        string sender
        string content
        string whatsapp_message_id "unique, nullable — dedups retried webhooks"
        datetime created_at
    }
    CATALOG_ITEM {
        uuid id PK
        uuid business_id FK
        string name
        string unit
        vector embedding
    }
    CATALOG_ITEM_TIER {
        uuid id PK
        uuid catalog_item_id FK
        int min_qty
        int unit_price
    }
    QUOTE {
        uuid id PK
        uuid conversation_id FK
        string draft_message
        string final_message "nullable — set when staff approves (the text that was sent)"
        string status "pending | approved | rejected | auto_sent"
        string hold_reason "nullable — rate_limited | ask_always | careful_mode | total_too_high | price_mismatch | asks_owner | bad_reply"
        json lines "nullable — price breakdown, with the totals the owner sent"
        datetime created_at
        datetime reviewed_at "nullable — set on approve or reject"
    }
    ORDER {
        uuid id PK
        uuid business_id FK
        uuid conversation_id FK
        uuid quote_id FK "unique — one order per quote"
        string status "confirmed | done | cancelled"
        datetime created_at
    }
```

`(business_id, client_id, channel)` is unique on `CONVERSATION` — one
conversation per client per channel; no separate "closed" state yet.

A **quote** is a reply with a price. The `quotes` table also keeps held replies
without a price, so the owner can review them. An automatic reply without a
price is saved only as a `MESSAGE`. `GET /api/v1/quotes` returns priced rows
only, except `?status=pending`, which returns every held reply, each with the
client's message before it.

A conversation's status is not stored. It is `held` when a reply waits,
`quoted` when a priced quote was sent, else `open`.

`ORDER.quote_id` is unique and never duplicates the quote's price
lines — it just points at the quote that got confirmed, which already
freezes the price at confirmation time.

## Request flow (current)

```mermaid
sequenceDiagram
    participant C as Client (curl/Postman)
    participant R as routers/agent.py
    participant L as agent/graph.py (run_agent)
    participant G as Gemini
    participant T as agent/tools.py (dispatch)
    participant DB as Postgres

    C->>R: POST /api/v1/agent/messages {message, conversation_id?} (login required)
    alt conversation_id given
        R->>DB: save inbound message, load full conversation history
    end
    R->>L: run_agent(session, history, conversation_id)
    loop until no function calls or MAX_TURNS
        L->>G: generate_content(history)
        G-->>L: text or function_call(s)
        L->>T: dispatch(name, args, conversation_id)
        T->>DB: search_catalog / calc_price / confirm_order / ask_owner
        DB-->>T: rows / tiers / order
        T-->>L: result (or caught domain error)
    end
    Note over L: amounts differ from the prices — ask the model once to repair
    L-->>R: AgentReply(status, message, lines, bad_reply, price_mismatch, asks_owner)
    alt conversation_id given
        R->>DB: save agent reply
    end
    R-->>C: 200 AgentReply / 404 unknown conversation / 503 on MAX_TURNS
```

`run_agent` takes a ready-made history (`list[types.Content]`), not a bare
string — it doesn't know or care whether that history came from one
throwaway message or a saved conversation. Building that history is the
caller's job: `messages_to_history` (`app/agent/graph.py`) converts saved
`Message` rows into Gemini's format (`client` → `"user"`,
`agent`/`staff` → `"model"`). Without a `conversation_id`, the endpoint behaves as
before — one message in, one reply out, nothing saved.
`ItemNotFound` and `BelowMinimumQuantity` are caught inside `dispatch` and
fed back to Gemini as text instead of crashing the loop.

A third tool, `confirm_order`, turns a client's confirmation into a real
`Order` row: it looks up the priced quote the client received last (`auto_sent`
or `approved`) —
using the `conversation_id` now threaded through `run_agent` →
`dispatch` — and creates an `Order` pointing at it. No `quote_id`
argument, so it always targets the *latest* quote; confirming an older
one after a newer quote exists isn't handled yet (known gap, see
`CLAUDE.local.md`). If the quote before it was not ordered and has items that
the latest one lacks, "ok" is not clear: no order is created, and the agent is
told to give one total and ask again. `GET /api/v1/orders` and `GET /api/v1/orders/{id}`
read them back, same business-scoped pattern as `conversations.py`.

`PATCH /api/v1/orders/{id}` takes `{status, from_status}`. A confirmed order can
become `done` or `cancelled`, and both can go back to `confirmed`. One `UPDATE`
changes the row only if it still has `from_status`, else `409`, so two writers
cannot both win. Nothing is sent to the client. A cancelled order still counts
for its quote: a new "ok" for the same quote creates no second order.

### Prices in a reply

`calc_price` results live for one run only, so a total with items from earlier
messages needs them priced again. The prompt asks for it, and `prices_match`
(`services/quotes.py`) checks it. It reads every amount written with a currency,
or right after "total":

- **Reply with price lines**: it must state the sum of the lines, and no amount
  other than the sum, a line total or a unit price.
- **Priced, but the text gives no price** (only a question): the lines are dropped,
  and it is a normal reply.
- **Reply without lines**: it may only repeat the last quote sent, with its total.
- **Same item priced twice in a run**: the last price wins. If the text still
  gives the other one, the check fails.

When the check fails, the model gets one more try in the same run. If the reply
is still wrong, it is held with `price_mismatch`.

`ask_owner` is a tool that does nothing by itself. The model calls it for a
discount, a delivery or any rule that is not in the catalog. The call is the
signal: the reply is held with `asks_owner`.

Gemini can split one answer over several parts, so the text of all parts is
joined, without its thoughts. An answer that is empty, cut off (a non-`STOP`
`finish_reason`), or garbled (letters that are neither Latin nor Arabic, or a
leaked `_thought`), sets `bad_reply` and is held.

## Request flow — WhatsApp webhook

```mermaid
sequenceDiagram
    participant Meta
    participant R as routers/webhooks/whatsapp.py
    participant DB as Postgres
    participant BG as background task
    participant L as agent/graph.py (run_agent)
    participant RL as core/rate_limit.py
    participant Redis
    participant W as whatsapp/client.py

    Meta->>R: POST /api/v1/webhooks/whatsapp
    R->>R: verify_signature (app/meta/signature.py)
    R->>DB: find Business by whatsapp_phone_number_id
    R->>DB: dedup by whatsapp_message_id
    R->>DB: get_or_create client/conversation, save inbound message (commit)
    R-->>Meta: 200
    R->>BG: schedule reply (own DB session)
    Note over BG: agent off, or paused here — stop, the message is only saved
    BG->>DB: load full conversation history
    BG->>L: run_agent(session, history, conversation_id)
    L-->>BG: AgentReply (message, lines, bad_reply, price_mismatch, asks_owner)
    BG->>RL: is_rate_limited(conversation_id)
    RL->>Redis: INCR / EXPIRE
    alt Redis unreachable
        Redis-->>RL: RedisError
        RL-->>BG: False (fails open — see ADR 0002)
    else
        Redis-->>RL: count
        RL-->>BG: bool
    end
    BG->>DB: lock the conversation, read the pause again
    Note over BG: paused meanwhile — drop the reply and its order
    BG->>DB: save_quote if held or priced (auto_sent, or pending + hold_reason)
    alt auto_sent (no hold rule triggered)
        BG->>DB: save agent reply as Message
        BG->>W: send_message(...) (retried on network, 429, 5xx)
    else pending (bad_reply, price_mismatch, asks_owner, rate_limited, ask_always, careful_mode, or total_too_high)
        Note over BG: nothing sent — held in the review queue
    end
```

The agent's reply happens after the `200` is returned — Meta doesn't wait
for it. The background task opens its own DB session
(`get_session_factory`, overridable in tests); the request's session is
gone by the time it runs. A failure in the background task is logged, not
retried — see `docs/specs/2026-09-02-whatsapp-webhook-design.md` for the
accepted gap and why. A failed send is retried up to 3 times inside
`send_message`, then logged with the quote id.

The clear hold rules (`bad_reply`, `price_mismatch`, `asks_owner`, `rate_limited`,
`ask_always`, `careful_mode`, `total_too_high`) are the guardrails.
`ask_always` holds every reply, `careful` holds every priced quote while letting
questions through, and `balanced` auto-sends quotes up to `max_auto_quote_total`
(if set).

## Request flow — owner approves a held reply

```mermaid
sequenceDiagram
    participant D as Dashboard
    participant R as routers/quotes.py
    participant DB as Postgres
    participant W as whatsapp/client.py

    D->>R: POST /api/v1/quotes/{id}/approve {message, line_totals?}
    alt not pending
        R-->>D: 409
    else wrong number of totals, or priced and the message has another total
        R-->>D: 422
    else
        R->>DB: save new line totals, final_message, status approved
        R->>DB: save the reply as Message
        R->>W: send_message
        R-->>D: 200
    end
```

`POST /api/v1/quotes/{id}/reject` closes a held reply and sends nothing.

## Request flow — owner writes to a client

`POST /api/v1/conversations/{id}/messages` takes `{id, content}`. The browser
makes the `id`. In one transaction the API locks the conversation, checks the
`id`, sends to WhatsApp, then commits the message together with the pause.

- **Same id twice**: the second request waits for the lock, finds the stored
  message and returns it. Nothing is sent again.
- **`409`**: `outside_24_hours` (24 hours after the client's last message),
  `no_whatsapp_number`, or `message_id_taken`.
- **`502 not_sent`**: WhatsApp refused it or was not reached. Nothing is stored.
- **`502 maybe_sent`**: no clear answer (timeout or a `5xx`). The message is not
  stored, but the agent is paused, because the client may be reading it. There is
  one attempt only: WhatsApp has no key against duplicates, so the owner decides.

"Sent" means WhatsApp accepted the message. Delivery reports are not read yet.

`PATCH /api/v1/conversations/{id}` takes `{agent_paused}`. The background reply
checks the pause when it starts, and again under the same lock before it saves.
So a pause made during the AI call always wins, also if the owner resumed since:
a client message older than `agent_resumed_at` gets no reply. `confirm_order`
does not commit, so a dropped reply drops its order too. If the reply fails for
another reason, the order is kept.

## Settings and home

The settings page reads and writes the business with
`GET`/`PATCH /api/v1/auth/users/me` (name, `agent_enabled`, `agent_mode`, `max_auto_quote_total`).
`GET /api/v1/summary` gives the home page the held count, and the quotes sent
and orders confirmed today (Algiers day), without the cancelled ones.
The open dashboard polls `GET /api/v1/summary/changes` every 4 seconds and fetches again only what changed.
