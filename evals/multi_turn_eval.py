# Run:  uv run python -m evals.multi_turn_eval
#
# Whole chats on the real Gemini API: what is sent, what waits for the owner, and
# what "ok" orders. Takes about 3 minutes: the free tier allows some 15 model
# calls a minute, so there is a pause before each one. Run by hand, not in CI.
# Only the WhatsApp send is faked. It seeds its own business and catalog, and
# deletes both after the run.

import asyncio
import logging
import sys
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from types import SimpleNamespace

from google.genai import errors
from sqlalchemy import select

import app.agent.graph
import app.routers.webhooks.whatsapp as webhook
from app.db.session import async_session_factory
from app.models.business import Business
from app.models.conversation import Sender
from app.models.order import Order
from app.models.quote import Quote, QuoteStatus
from app.services.conversation import save_message
from evals.multi_item_eval import _make_conversation, seed_business_and_catalog

CATALOG = [
    {"name": "Flyer A5 quadri recto-verso", "unit": "flyer", "tiers": [(100, 30), (500, 19)]},
    {"name": "Carte de visite quadri", "unit": "carte", "tiers": [(100, 8), (500, 6)]},
    {"name": "Banderole grand format", "unit": "banderole", "tiers": [(1, 2000)]},
]


SECONDS_BETWEEN_CALLS = 4.5
TOOL_CALLS: list[str] = []
SENT: dict[str, str] = {}

real_dispatch = app.agent.graph.dispatch
real_client = app.agent.graph.get_client


async def fake_send_message(phone_number_id: str, to: str, text: str) -> None:
    SENT[to] = text


async def recorded_dispatch(session, name, args, *ids) -> dict:
    result = await real_dispatch(session, name, args, *ids)
    shown = (
        [item["name"] for item in result["items"]] if name == "search_catalog" else result
    )
    TOOL_CALLS.append(f"{name}({args}) -> {shown}")
    return result


async def patient_generate(**kwargs):
    """Waits before each call, and tries again when the limit is still reached."""
    await asyncio.sleep(SECONDS_BETWEEN_CALLS)
    if (kwargs["contents"][-1].parts[0].text or "").startswith("[Automatic check"):
        TOOL_CALLS.append("--- the code check asked for a repair ---")
    for wait in (5, 15, 30, None):
        try:
            return await real_client().aio.models.generate_content(**kwargs)
        except errors.APIError as err:
            if wait is None or err.code not in (429, 500, 503):
                raise
            await asyncio.sleep(wait)


@dataclass
class Result:
    held: list[Quote] = field(default_factory=list)
    ordered: list[int] = field(default_factory=list)


def orders(total: int) -> Callable[[Result], bool]:
    return lambda r: r.ordered == [total] and not r.held


def held_for_owner(r: Result) -> bool:
    return [q.hold_reason for q in r.held] == ["asks_owner"] and not r.ordered


# name, client messages, what must be true at the end, the same in words
CASES = [
    (
        "issue 39",
        ["chhal 500 flyers A5 w cartes de visite ?", "200", "ok"],
        orders(11100),
        "order of 11 100 DA",
    ),
    (
        "discount",
        ["salam, chhal 500 flyers A5 ?", "ghali chwiya, dirli -20% ?"],
        held_for_owner,
        "last reply waits, reason asks_owner",
    ),
    (
        "French only, item added later",
        [
            "Bonjour, je voudrais 1000 cartes de visite s'il vous plaît.",
            "Ajoutez aussi 2 banderoles.",
            "C'est parfait, je confirme.",
        ],
        orders(10000),
        "order of 10 000 DA",
    ),
    (
        "quantity changed",
        ["nheb 200 carte de visite", "la, khaliha 500", "wakha c'est bon"],
        orders(3000),
        "order of 3 000 DA",
    ),
    (
        "Arabic letters, item added later",
        ["سلام، شحال 500 فلاير A5؟", "زيد 200 كارت فيزيت", "واه مليح، أكد الطلب"],
        orders(11100),
        "order of 11 100 DA",
    ),
    (
        "delivery",
        ["Bonjour, est-ce que vous livrez à Oran, et sous combien de jours ?"],
        held_for_owner,
        "reply waits, reason asks_owner",
    ),
]


async def run_case(business_id: uuid.UUID, case: tuple) -> bool:
    name, messages, check, expected = case
    out = [f"\n=== {name} ==="]
    result = Result()
    async with async_session_factory() as session:
        business = await session.get(Business, business_id)
        conversation_id = (await _make_conversation(session, business)).id

    for text in messages:
        out.append(f"client: {text}")
        TOOL_CALLS.clear()
        async with async_session_factory() as session:
            message = await save_message(session, conversation_id, Sender.client, text)
        await webhook._reply_to_message(
            conversation_id,
            business_id,
            message.created_at,
            phone_number_id="eval",
            to_number=str(conversation_id),
            session_factory=async_session_factory,
        )
        out += [f"  tool: {call}" for call in TOOL_CALLS]
        async with async_session_factory() as session:
            quotes = list(
                await session.scalars(
                    select(Quote)
                    .where(Quote.conversation_id == conversation_id)
                    .order_by(Quote.created_at)
                )
            )
        held = [q for q in quotes if q.status == QuoteStatus.pending]
        sent = SENT.pop(str(conversation_id), None)
        if sent:
            out.append(f"agent: {sent}")
        elif len(held) > len(result.held):
            last = held[-1]
            out.append(f"HELD ({last.hold_reason}, {last.confidence}): {last.draft_message}")
        else:
            out.append("NO REPLY: see the error above")
            break
        result.held = held

    async with async_session_factory() as session:
        stmt = (
            select(Quote)
            .join(Order, Order.quote_id == Quote.id)
            .where(Order.conversation_id == conversation_id)
        )
        result.ordered = [sum(x["total"] for x in q.lines) for q in await session.scalars(stmt)]
    ok = not out[-1].startswith("NO REPLY") and check(result)
    got = f"orders {result.ordered}, held {[str(q.hold_reason) for q in result.held]}"
    out.append(f"{'PASS' if ok else 'FAIL'}: expected {expected}. Got {got}")
    print("\n".join(out), flush=True)
    return ok


async def main() -> bool:
    started = time.monotonic()
    webhook.send_message = fake_send_message
    app.agent.graph.dispatch = recorded_dispatch
    models = SimpleNamespace(generate_content=patient_generate)
    app.agent.graph.get_client = lambda: SimpleNamespace(aio=SimpleNamespace(models=models))

    async with async_session_factory() as session:
        business_id = (await seed_business_and_catalog(session, CATALOG)).id
    try:
        passed = [await run_case(business_id, case) for case in CASES]
    finally:
        async with async_session_factory() as session:
            await session.delete(await session.get(Business, business_id))
            await session.commit()
    seconds = time.monotonic() - started
    print(f"\nmulti_turn: {sum(passed)}/{len(passed)} passed in {seconds:.0f} s")
    return all(passed)


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING, format="%(name)-16s %(message)s")
    sys.exit(0 if asyncio.run(main()) else 1)
