"""API for the browser check: fresh `quotify_e2e` database, fake data, fake Gemini and WhatsApp.

Run through `npm run e2e` in frontend/. It never reaches Google or Meta.
"""

import asyncio
import os
import re
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

DB_NAME = os.environ.get("QUOTIFY_E2E_DB", "quotify_e2e")
# This database is dropped on every run: never point it at a real one.
if not re.fullmatch(r"quotify_e2e(_[a-z0-9]+)?", DB_NAME):
    sys.exit(f"QUOTIFY_E2E_DB must be quotify_e2e[_suffix], got {DB_NAME!r}")
REDIS_DB = int(os.environ.get("QUOTIFY_E2E_REDIS_DB", "15"))
API_PORT = int(os.environ.get("QUOTIFY_E2E_API_PORT", "8010"))
WEB_PORT = int(os.environ.get("QUOTIFY_E2E_WEB_PORT", "5174"))
SERVER_URL = "postgresql+asyncpg://quotify:quotify@localhost:5433"

# Set before the app is imported. These win over .env, so no real key is ever used.
os.environ.update(
    DATABASE_URL=f"{SERVER_URL}/{DB_NAME}",
    REDIS_URL=f"redis://localhost:6380/{REDIS_DB}",
    GEMINI_API_KEY="e2e-fake",
    JWT_SECRET="e2e-jwt-secret-that-is-long-enough-for-hs256",
    META_APP_SECRET="e2e-app-secret",
    META_VERIFY_TOKEN="e2e-verify",
    WHATSAPP_ACCESS_TOKEN="e2e-fake",
    CORS_ORIGINS=f'["http://localhost:{WEB_PORT}"]',
    RATE_LIMIT_MAX_PER_HOUR="1000",
    CONFIDENCE_THRESHOLD="70",
)

import httpx  # noqa: E402
import uvicorn  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi_users.password import PasswordHelper  # noqa: E402
from google.genai import types  # noqa: E402
from sqlalchemy.ext.asyncio import create_async_engine  # noqa: E402

import app.agent.graph  # noqa: E402
import app.llm.embeddings  # noqa: E402
import app.routers.quotes  # noqa: E402
import app.routers.webhooks.whatsapp  # noqa: E402
import app.services.conversation  # noqa: E402
from alembic import command  # noqa: E402
from app.db.session import async_session_factory, engine  # noqa: E402
from app.main import app as api  # noqa: E402
from app.models.business import Business, Client  # noqa: E402
from app.models.catalog import CatalogItem, CatalogItemTier  # noqa: E402
from app.models.conversation import Channel, Conversation, Message, Sender  # noqa: E402
from app.models.order import Order  # noqa: E402
from app.models.quote import HoldReason, Quote, QuoteStatus  # noqa: E402

# keyword -> name, unit, {min_qty: unit_price}
CATALOG = {
    "flyer": ("Flyer A5 recto-verso", "flyer", {100: 30, 500: 19}),
    "banderole": ("Banderole imprimée", "m²", {1: 1500, 10: 1300}),
    "carte": ("Carte de visite", "carte", {100: 8, 500: 6}),
    "roll": ("Roll-up 85×200", "pièce", {1: 6500, 5: 5800}),
    "autocollant": ("Autocollant découpé", "m²", {1: 2200}),
}
KEYWORDS = list(CATALOG)


# --- WhatsApp ---------------------------------------------------------------

SENT: list[dict] = []


async def record_message(phone_number_id: str, to: str, text: str, attempts: int = 3) -> None:
    if "REFUSE" in text:
        raise httpx.HTTPStatusError("refused", request=None, response=httpx.Response(400))
    SENT.append({"to": to, "text": text})


@api.get("/_e2e/sent")
async def sent() -> list[dict]:
    return SENT


# --- Gemini -----------------------------------------------------------------


def vector(text: str) -> list[float]:
    """One axis per catalog keyword, so the real vector search finds the right item."""
    values = [0.0] * app.llm.embeddings.EMBED_DIM
    values[-1] = 0.01
    for axis, keyword in enumerate(KEYWORDS):
        if keyword in text.lower():
            values[axis] = 1.0
            break
    return values


def call(name: str, **args) -> types.Part:
    return types.Part(function_call=types.FunctionCall(name=name, args=args))


def say(text: str, confidence: int = 95) -> types.Part:
    return types.Part(text=f"{text}\nCONFIDENCE: {confidence}")


def number(value: int) -> str:
    return f"{value:,}".replace(",", " ")


# The README demo: calls and answers of the real model, kept word for word.
# A price names its search by position, because ids change with each new database.
RECORDED = {
    "salam khouya, chhal 500 flyers A5 w cartes de visite ?": (
        [("search", "flyers A5"), ("search", "cartes de visite"), ("price", 0, 500)],
        "Wa alaykoum essalam khouya.\n\n500 Flyer A5 recto-verso: 9500 DA\n\n"
        "Shhal rak hab men carte de visite ta3ek?",
    ),
    "200": (
        [
            ("search", "flyers A5"),
            ("search", "cartes de visite"),
            ("price", 0, 500),
            ("price", 1, 200),
        ],
        "500 Flyer A5 recto-verso: 9500 DA\n200 Carte de visite: 1600 DA\n\nTotal: 11100 DA",
    ),
    "ok c bon, on y va": (
        [("confirm",)],
        "C'est bon, votre commande est confirmée ! Saha khouya.",
    ),
    "slm, chhal 12 m² ta3 banderole ?": (
        [("search", "banderole"), ("price", 0, 12)],
        "Wa alaykoum assalam,\n\n12 m² ta3 banderole imprimée: 15600 DA\n\nTotal: 15600 DA",
    ),
    "tdirli remise 20% ?": (
        [("ask", "remise 20%")],
        "Je demande au responsable pour la réduction.",
    ),
}


def recorded_step(text: str, results: list[types.FunctionResponse]) -> types.Part:
    steps, answer = RECORDED[text]
    if len(results) == len(steps):
        return say(answer)
    match steps[len(results)]:
        case ("search", message):
            return call("search_catalog", message=message)
        case ("price", search, quantity):
            item = results[search].response["items"][0]
            return call("calc_price", item_id=item["id"], quantity=quantity)
        case ("ask", question):
            return call("ask_owner", question=question)
    return call("confirm_order")


def next_step(history: list[types.Content]) -> types.Part:
    """Scripted model: decides from the client's last text and the tool results after it."""
    last = max(i for i, c in enumerate(history) if c.role == "user" and c.parts[0].text)
    text = history[last].parts[0].text
    results = [p.function_response for c in history[last:] for p in c.parts if p.function_response]
    if text in RECORDED:
        return recorded_step(text, results)
    text = text.lower()
    quantity = re.search(r"\b\d+\b", text)

    if not results:
        if re.match(r"(ok|d'accord|wakha)\b", text):
            return call("confirm_order")
        if quantity and any(k in text for k in KEYWORDS):
            return call("search_catalog", message=text)
        if "livraison" in text:
            return call("ask_owner", question=text)
        if "banderole" in text:
            return say("Oui, on fait aussi des banderoles. Quelle surface ?")
        return say("Bonjour, vous voulez quoi exactement ?", 40)

    name, response = results[-1].name, results[-1].response
    if "error" in response:
        return say(f"Erreur : {response['error']}", 0)
    if name == "ask_owner":
        return say("Je demande au responsable et je vous réponds.")
    if name == "search_catalog":
        return call("calc_price", item_id=response["items"][0]["id"], quantity=int(quantity[0]))
    if name == "calc_price":
        total = number(response["total"])
        return say(
            f"Salam, {number(response['quantity'])} × {response['name']} : {total} DA.\n"
            f"Total : {total} DA."
        )
    return say("C'est confirmé, merci !")


class FakeModels:
    async def generate_content(self, *, contents, **_):
        content = types.Content(role="model", parts=[next_step(contents)])
        return SimpleNamespace(candidates=[SimpleNamespace(content=content)])

    async def embed_content(self, *, contents, **_):
        return SimpleNamespace(embeddings=[SimpleNamespace(values=vector(t)) for t in contents])


gemini = SimpleNamespace(aio=SimpleNamespace(models=FakeModels()))

app.agent.graph.get_client = app.llm.embeddings.get_client = lambda: gemini
for module in (app.routers.quotes, app.routers.webhooks.whatsapp, app.services.conversation):
    module.send_message = record_message


# --- Agent steps, for the README demo ---------------------------------------

STEPS: list[dict] = []
real_dispatch = app.agent.graph.dispatch
real_prices_match = app.agent.graph.prices_match


async def record_dispatch(session, name: str, args: dict, *ids) -> dict:
    result = await real_dispatch(session, name, args, *ids)
    STEPS.append({"name": name, "args": args, "result": result})
    return result


def record_check(*args) -> bool:
    matches = real_prices_match(*args)
    STEPS.append({"name": "check", "result": matches})
    return matches


app.agent.graph.dispatch = record_dispatch
app.agent.graph.prices_match = record_check


@api.get("/_e2e/steps")
async def steps() -> list[dict]:
    return STEPS


# --- Database ---------------------------------------------------------------


async def recreate_database() -> None:
    admin = create_async_engine(f"{SERVER_URL}/postgres", isolation_level="AUTOCOMMIT")
    async with admin.connect() as conn:
        await conn.exec_driver_sql(f"DROP DATABASE IF EXISTS {DB_NAME} WITH (FORCE)")
        await conn.exec_driver_sql(f"CREATE DATABASE {DB_NAME}")
    await admin.dispose()


def line(item: CatalogItem, quantity: int) -> dict:
    tier = max((t for t in item.tiers if t.min_qty <= quantity), key=lambda t: t.min_qty)
    return {
        "item_id": str(item.id),
        "name": item.name,
        "unit": item.unit,
        "quantity": quantity,
        "unit_price": tier.unit_price,
        "applied_min_qty": tier.min_qty,
        "total": quantity * tier.unit_price,
    }


# name, phone, client message, reply, (keyword, quantity) lines, status, hold reason, minutes ago
CHATS = [
    (
        "Yacine Benali",
        "213550000001",
        "Salam, chhal 1000 flyers A5 ?",
        "Salam Yacine, 1 000 flyers A5 : 19 000 DA. Total : 19 000 DA.",
        [("flyer", 1000)],
        QuoteStatus.auto_sent,
        None,
        190,
    ),
    (
        "Nadia Meziane",
        "213550000002",
        "Bonjour, je voudrais 500 cartes de visite stp",
        "Bonjour Nadia, 500 cartes de visite : 3 000 DA. Total : 3 000 DA.",
        [("carte", 500)],
        QuoteStatus.approved,
        HoldReason.low_confidence,
        140,
    ),
    (
        "Karim Ziani",
        "213550000003",
        "nheb 2 roll up pour le salon, chhal ?",
        "Salam Karim, 2 roll-up : 13 000 DA. Total : 13 000 DA.",
        [("roll", 2)],
        QuoteStatus.rejected,
        HoldReason.low_confidence,
        95,
    ),
    (
        "Lina Cherif",
        "213550000004",
        "Vous faites la livraison à Blida ?",
        "Bonjour Lina, oui, on livre à Blida.",
        [],
        None,
        None,
        60,
    ),
    (
        "Sofiane Haddad",
        "213550000005",
        "Salam, vous pouvez refaire notre logo ?",
        "Salam Sofiane, vous avez déjà un fichier du logo à nous envoyer ?",
        [],
        QuoteStatus.pending,
        HoldReason.low_confidence,
        25,
    ),
    (
        "أميرة خليفي",
        "213550000006",
        "السلام عليكم، شحال 12 متر banderole للمحل؟",
        "Salam, 12 m² de banderole imprimée : 15 600 DA. Total : 15 600 DA.",
        [("banderole", 12), ("autocollant", 2)],
        QuoteStatus.pending,
        HoldReason.low_confidence,
        8,
    ),
    # More than 24 hours ago: WhatsApp no longer takes a free message.
    (
        "Walid Brahimi",
        "213550000007",
        "Salam, 100 flyers c'est combien ?",
        "Salam Walid, 100 flyers A5 : 3 000 DA. Total : 3 000 DA.",
        [("flyer", 100)],
        QuoteStatus.rejected,
        HoldReason.low_confidence,
        30 * 60,
    ),
]


async def seed() -> None:
    now = datetime.now(UTC)
    async with async_session_factory() as session:
        business = Business(
            name="Imprimerie El Baraka",
            email="owner@example.com",
            hashed_password=PasswordHelper().hash("e2e-password"),
            whatsapp_phone_number_id="e2e-phone",
        )
        session.add(business)
        await session.flush()

        items = {}
        for keyword, (name, unit, tiers) in CATALOG.items():
            items[keyword] = CatalogItem(
                business_id=business.id,
                name=name,
                unit=unit,
                embedding=vector(keyword),
                tiers=[CatalogItemTier(min_qty=q, unit_price=p) for q, p in tiers.items()],
            )
            session.add(items[keyword])
        await session.flush()

        for name, phone, asked, reply, wanted, status, reason, minutes in CHATS:
            at = now - timedelta(minutes=minutes)
            client = Client(business_id=business.id, phone_number=phone, name=name)
            session.add(client)
            await session.flush()
            chat = Conversation(
                business_id=business.id,
                client_id=client.id,
                channel=Channel.whatsapp,
                last_message_at=at,
            )
            session.add(chat)
            await session.flush()
            session.add(
                Message(conversation_id=chat.id, sender=Sender.client, content=asked, created_at=at)
            )
            if status in (None, QuoteStatus.auto_sent, QuoteStatus.approved):
                session.add(
                    Message(
                        conversation_id=chat.id,
                        sender=Sender.agent,
                        content=reply,
                        created_at=at + timedelta(seconds=20),
                    )
                )
            if status is None:
                # A long chat, to check it opens at the newest message.
                for i in range(12):
                    session.add(
                        Message(
                            conversation_id=chat.id,
                            sender=(Sender.client, Sender.agent)[i % 2],
                            content=("Et pour les délais ?", "Comptez deux jours.")[i % 2],
                            created_at=at - timedelta(minutes=30 - i),
                        )
                    )
                continue
            lines = [line(items[keyword], quantity) for keyword, quantity in wanted]
            if len(lines) > 1:
                total = number(sum(x["total"] for x in lines))
                reply = (
                    "Salam, banderole 12 m² : 15 600 DA, autocollant 2 m² : 4 400 DA. "
                    f"Total : {total} DA."
                )
            quote = Quote(
                conversation_id=chat.id,
                draft_message=reply,
                confidence=95 if status == QuoteStatus.auto_sent else 55,
                status=status,
                hold_reason=reason,
                lines=lines or None,
                created_at=at + timedelta(seconds=10),
                reviewed_at=at + timedelta(seconds=15)
                if status in (QuoteStatus.approved, QuoteStatus.rejected)
                else None,
            )
            session.add(quote)
            await session.flush()
            if status == QuoteStatus.auto_sent:
                session.add(
                    Order(business_id=business.id, conversation_id=chat.id, quote_id=quote.id)
                )
        await session.commit()


async def prepare() -> None:
    await seed()
    # The pool belongs to this event loop; uvicorn starts its own.
    await engine.dispose()


if __name__ == "__main__":
    os.chdir(ROOT)
    asyncio.run(recreate_database())
    command.upgrade(Config("alembic.ini"), "head")
    asyncio.run(prepare())
    uvicorn.run(api, host="127.0.0.1", port=API_PORT, log_level="warning")
