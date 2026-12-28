# Setup

The first steps are in the [README](../README.md#run-it). This page has the rest.

- API: `http://localhost:8000`, with its docs at `/docs`
- Dashboard: `http://localhost:5173`

To test the agent without WhatsApp, log in and call `POST /api/v1/agent/messages`
with your access token.

## Try it with fake data

This runs the real app with a fake shop, fake AI and fake WhatsApp. It needs no keys and no `.env`.
Do the clone, the `.env.docker` copy and `docker compose up` from the README, then:

```bash
uv run python e2e/server.py
```

In a second terminal:

```bash
cd frontend
npm ci
VITE_API_URL=http://localhost:8010 npm run dev -- --port 5174
```

Open <http://localhost:5174> and log in with `owner@example.com` and `e2e-password`.
Each start drops the database `quotify_e2e` and creates it again.

## Connect WhatsApp

You need a Meta app with the WhatsApp Cloud API. There is no button for this in the dashboard yet.

1. In `.env`, fill `META_APP_SECRET`, `META_VERIFY_TOKEN` and `WHATSAPP_ACCESS_TOKEN`.
   `.env.example` says where each one comes from.
2. Set the business's number in the database:

   ```sql
   UPDATE businesses SET whatsapp_phone_number_id = '<phone_number_id>' WHERE email = '<email>';
   ```

3. In the Meta dashboard, point the webhook to `https://<your address>/api/v1/webhooks/whatsapp`.
   Meta needs a public HTTPS address, so use a tunnel for a local API.

## Tests

`db` and `redis` must run first: `docker compose up -d --wait db redis`.

```bash
uv run pytest        # reads .env, uses its own database, quotify_test
uv run ruff check .
```

In `frontend/`:

```bash
npm run build && npm run lint && npm test
npx playwright install --only-shell chromium   # once, for the browser check
npm run e2e
```

`npm run e2e` runs the real dashboard, API and Postgres. Gemini and WhatsApp are fake, so it needs no keys.
It drops and creates its own database, `quotify_e2e`.

To run two copies at once, give each one its own values:

| Variable | Default |
|---|---|
| `QUOTIFY_TEST_DB` | `quotify_test` |
| `QUOTIFY_E2E_DB` | `quotify_e2e` |
| `QUOTIFY_E2E_REDIS_DB` | `15` |
| `QUOTIFY_E2E_API_PORT` | `8010` |
| `QUOTIFY_E2E_WEB_PORT` | `5174` |

## README images

Both commands run in `frontend/`:

```bash
npm run demo           # records docs/demo.webp, needs ffmpeg with libwebp
SHOTS=1 npm run e2e    # redoes docs/screenshots
```

## Evals

They call the real Gemini API, so they run by hand. They need `.env` and the database.
Each one creates its own fake business and deletes it after.
`multi_turn_eval` takes about 3 minutes, because it stays under the free limit of 15 calls a minute.

```bash
uv run python -m evals.confirm_order_eval
uv run python -m evals.multi_item_eval
uv run python -m evals.multi_turn_eval
uv run python -m evals.recall_at_k
```

## Known gaps

**Quotes and orders**

- The price check reads digits with a currency, or right after "total". A price in words, or a bare number
  in a reply without a calculated price, is not seen.
- One item can have one quantity per quote. A reply with two quantities of the same item waits for the owner.
- "Ok" compares the last two quotes only. Items from a quote before those can be missed.
- When the owner writes a new price in a held reply without price lines, no quote is saved. "Ok" does not order it.
- "Ok" always confirms the latest quote sent. A client who means an older one is not handled.
- A new price that the owner writes in a chat message does not change the quote. "Ok" still orders the quote's price.
- An order is created even when the agent's answer to "ok" is held for review.
- Prices depend on quantity only. No price per m² from two sizes, and no options.

**WhatsApp**

- "Sent" means WhatsApp accepted the message, not that the client received it.
- An automatic reply that fails is retried and then logged. The dashboard still shows it as sent.
- A held reply is saved as approved before it is sent. If the send fails, the owner sees an error and the client gets nothing.
- WhatsApp is connected by hand. Connecting from the dashboard needs a business verified by Meta.
- No images and no voice notes.

**Agent**

- The AI decides when a question is for the owner. If it answers a rule by itself with no amount, code does not see it.
- If the AI writes a price without calling `calc_price` and without a currency symbol, code does not recognize it as a price.
- The whole conversation goes to Gemini each time, with no limit on its length.
- No answers from business information like opening hours, and no follow-up messages.

**Accounts**

- No email verification and no password reset.
