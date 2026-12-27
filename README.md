<div align="center">

<img src="frontend/public/favicon.svg" width="72" height="72" alt="">

# Quotify

**An AI agent that answers clients on WhatsApp, writes their price quote, and asks the owner when it is not sure.**

[![CI](https://github.com/amineaiba/Quotify/actions/workflows/ci.yml/badge.svg)](https://github.com/amineaiba/Quotify/actions/workflows/ci.yml)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.12+-2340c7)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-2340c7)
![React](https://img.shields.io/badge/React-TypeScript-2340c7)

<img src="docs/demo.webp" width="830" alt="Demo. A client asks for 500 flyers on WhatsApp. The agent's reply of 9,500 DA waits in the owner's dashboard. The owner changes it to 9,000 DA and sends it. The client answers ok, and a new order of 9,000 DA appears in the dashboard.">

</div>

The demo is the real dashboard and API. The client, the WhatsApp side and the AI answers are fake.

## The problem

Small businesses write quotes by hand. When the answer comes late, the client buys somewhere else.
Quotify answers from the business's own price list, in the chat the client already uses.

## What it does

- **Understands the request.** It reads French and Darja (Algerian Arabic), and asks when something is missing.
- **Prices from the catalog.** It finds the item by meaning. Code, not the AI, multiplies the quantity by the price.
- **Knows when to stop.** If the agent is not sure, the reply waits. The owner can change the price, send it or refuse it.
- **Turns "ok" into an order,** at the total the owner sent.
- **Lets the owner step in.** They can write to a client from the dashboard, and the agent goes quiet in that chat.
- **Keeps prices easy to update.** Export the catalog as CSV, edit it, and see what changes before you import it.

The dashboard works on phones and computers, in French, Arabic and English, with a light and a dark theme.
New messages, waiting replies and orders appear without a reload.

## Screenshots

All data is fake.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/inbox-dark.png">
  <img src="docs/screenshots/inbox-light.png" alt="Messages on a computer: the list of clients, and an open chat with the quote that was sent, a message box and a button to pause the agent.">
</picture>

<br><br>

<img src="docs/screenshots/phones.png" alt="Three phones: an order with its quote, the preview of a price import, and the home page in Arabic, right to left.">

## How it works

```mermaid
flowchart TD
    A[Client writes on WhatsApp] --> B[Agent finds the item<br>and calculates the price]
    B --> C{Is the agent sure?}
    C -->|Yes| E[Quote sent to the client]
    C -->|No| D[Owner checks the reply<br>and can change the price]
    D --> E
    E --> F[Client says ok]
    F --> G[Order in the dashboard]
```

The backend is FastAPI with PostgreSQL and pgvector. The agent is a LangGraph loop that calls Gemini.
Redis limits how many replies one chat gets per hour. The dashboard is React, TypeScript and Tailwind.
More in [Architecture](docs/ARCHITECTURE.md).

## Run it

You need Docker, [uv](https://docs.astral.sh/uv/), Node 24 and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/amineaiba/Quotify.git
cd Quotify
cp .env.example .env.docker   # for the database container
cp .env.example .env          # for the API
```

In `.env`, set `GEMINI_API_KEY`, set `JWT_SECRET` to a long random text, and change the database address:

```bash
DATABASE_URL=postgresql+asyncpg://quotify:quotify@localhost:5433/quotify
```

Start the API:

```bash
docker compose up -d --wait db redis
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

Start the dashboard in a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>, create an account and add your prices.

No key? [Try it with fake data](docs/SETUP.md#try-it-with-fake-data). To answer real chats, [connect WhatsApp](docs/SETUP.md#connect-whatsapp).

> [!IMPORTANT]
> Use fake data only. The project runs on Gemini's free tier, and Google can use what you send there.

## Tests

| Check | Command | Result on 27 December 2026 |
|---|---|---|
| API | `uv run pytest` | 273 tests pass |
| Dashboard | `npm test` | 13 tests pass |
| Browser, on the real API and database | `npm run e2e` | 40 scenarios pass |

The last two run in `frontend/`. Tests never call Gemini or WhatsApp.
[Test setup and evals](docs/SETUP.md#tests)

## Limits

This is a portfolio project. It has no real clients yet.

- Price is per quantity only. Options like "urgent" are not built.
- No code checks the price in the AI's text before an automatic reply is sent.
- No images or voice notes.
- WhatsApp is connected by hand, not from the dashboard.

[See every known gap](docs/SETUP.md#known-gaps)

## Docs

- [Setup](docs/SETUP.md): WhatsApp, tests, evals, known gaps
- [Architecture](docs/ARCHITECTURE.md): data model and request flows
- [Roadmap](docs/ROADMAP.md): what is built and what is next
- [Decisions](docs/adr/): why the hard-to-change choices were made
