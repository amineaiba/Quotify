"""What the client gets, and what "ok" orders, when the model's text and prices differ."""

import hashlib
import hmac
import json
import uuid
from types import SimpleNamespace

import pytest
from google.genai import types
from sqlalchemy import select

from app.core.config import get_settings
from app.llm.embeddings import EMBED_DIM
from app.models.business import AgentMode
from app.models.catalog import CatalogItem, CatalogItemTier
from app.models.order import Order
from app.models.quote import HoldReason, Quote, QuoteStatus
from app.schemas.pricing import PriceBreakdown
from app.services.quotes import prices_match
from tests.conftest import (
    FLYER_ID,
    GraphFakeClient,
    graph_text_content,
    graph_tool_call_content,
    make_business,
    seed_flyer,
)

CARD_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")
FLYERS = "500 flyers A5 : 9 500 DA."
CARDS = "200 cartes : 1 600 DA."
BOTH = f"{FLYERS}\n{CARDS}\nTotal : 11 100 DA."


def price(item_id, quantity):
    return graph_tool_call_content("calc_price", {"item_id": str(item_id), "quantity": quantity})


def say(text):
    return graph_text_content(text)


OK = graph_tool_call_content("confirm_order", {})
ASK_OWNER = graph_tool_call_content("ask_owner", {"question": "Remise de 20% ?"})


@pytest.fixture
async def chat(client, session, monkeypatch):
    business = await make_business(session, whatsapp_phone_number_id="123456")
    await seed_flyer(session, business)
    session.add(
        CatalogItem(
            id=CARD_ID,
            business_id=business.id,
            name="Carte de visite",
            unit="carte",
            tiers=[CatalogItemTier(min_qty=100, unit_price=8)],
            embedding=[0.0] * EMBED_DIM,
        )
    )
    await session.commit()
    sent = []

    async def fake_send_message(phone_number_id, to, text):
        sent.append(text)

    async def not_limited(conversation_id):
        return False

    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.is_rate_limited", not_limited)

    async def write(text, *answers):
        """The client writes `text`, and the model gives `answers` one by one."""
        gemini = GraphFakeClient(list(answers))
        monkeypatch.setattr("app.agent.graph.get_client", lambda: gemini)
        message = {
            "id": f"wamid.{uuid.uuid4()}",
            "from": "213555000000",
            "type": "text",
            "text": {"body": text},
        }
        value = {
            "metadata": {"phone_number_id": "123456"},
            "contacts": [{"profile": {"name": "Yacine"}, "wa_id": "213555000000"}],
            "messages": [message],
        }
        body = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode()
        digest = hmac.new(get_settings().meta_app_secret.encode(), body, hashlib.sha256)
        response = await client.post(
            "/api/v1/webhooks/whatsapp",
            content=body,
            headers={"X-Hub-Signature-256": f"sha256={digest.hexdigest()}"},
        )
        assert response.status_code == 200
        assert next(gemini.aio.models._responses, None) is None, "the model was not asked enough"

    async def quotes():
        return list(await session.scalars(select(Quote).order_by(Quote.created_at)))

    async def ordered():
        """The total of each order."""
        stmt = select(Quote).join(Order, Order.quote_id == Quote.id).order_by(Order.created_at)
        return [sum(x["total"] for x in q.lines) for q in await session.scalars(stmt)]

    return SimpleNamespace(
        write=write, sent=sent, quotes=quotes, ordered=ordered, business=business
    )


def total(quote):
    return sum(line["total"] for line in quote.lines)


async def test_quote_over_two_messages_orders_the_total_the_client_read(chat):
    first = f"{FLYERS} Total : 9 500 DA. Combien de cartes ?"
    await chat.write("chhal 500 flyers A5 w cartes ?", price(FLYER_ID, 500), say(first))
    # Only the cards are priced, and their price is in the text too.
    await chat.write(
        "200", price(CARD_ID, 200), say(BOTH), price(FLYER_ID, 500), price(CARD_ID, 200), say(BOTH)
    )
    await chat.write("ok", OK, say("C'est confirmé, merci !"))

    assert chat.sent == [first, BOTH, "C'est confirmé, merci !"]
    assert [total(q) for q in await chat.quotes()] == [9500, 11100]
    assert await chat.ordered() == [11100]


async def test_reply_is_held_when_the_repair_fails(chat):
    await chat.write("200", price(CARD_ID, 200), say(BOTH), say(BOTH))

    (quote,) = await chat.quotes()
    assert chat.sent == []
    assert (quote.status, quote.hold_reason) == (QuoteStatus.pending, HoldReason.price_mismatch)


async def test_reply_is_held_when_the_repair_never_ends(chat, monkeypatch):
    monkeypatch.setattr("app.agent.graph.MAX_TURNS", 2)
    await chat.write(
        "200", price(CARD_ID, 200), say(BOTH), price(CARD_ID, 200), price(CARD_ID, 200)
    )

    (quote,) = await chat.quotes()
    assert chat.sent == []
    assert (quote.draft_message, quote.hold_reason) == (BOTH, HoldReason.price_mismatch)


async def test_owner_sees_the_wrong_total_even_when_every_reply_waits(chat, session):
    chat.business.agent_mode = AgentMode.ask_always
    await session.commit()
    await chat.write("200", price(CARD_ID, 200), say(BOTH), say(BOTH))

    assert (await chat.quotes())[0].hold_reason == HoldReason.price_mismatch


@pytest.mark.parametrize("first_quantity", [500, 1000])
async def test_item_priced_again_counts_once(chat, first_quantity):
    await chat.write(
        "500 flyers", price(FLYER_ID, first_quantity), price(FLYER_ID, 500), say(FLYERS)
    )

    (quote,) = await chat.quotes()
    assert chat.sent == [FLYERS]
    assert [line["quantity"] for line in quote.lines] == [500]


async def test_two_quantities_of_one_item_are_held(chat):
    text = "500 flyers : 9 500 DA, 1000 flyers : 19 000 DA."
    await chat.write(
        "500 wella 1000 ?", price(FLYER_ID, 500), price(FLYER_ID, 1000), say(text), say(text)
    )

    assert chat.sent == []
    assert (await chat.quotes())[0].hold_reason == HoldReason.price_mismatch


async def test_question_without_the_price_it_calculated_is_sent_as_a_message(chat):
    text = "Chhal men carte de visite rak hab? 200 wella 500?"
    await chat.write("chhal 500 flyers w cartes ?", price(FLYER_ID, 500), say(text))

    assert chat.sent == [text]
    assert await chat.quotes() == []


@pytest.mark.parametrize("number", ["9 500", "11 100"], ids=["line_total", "larger"])
async def test_price_without_a_currency_is_still_checked(chat, number):
    text = f"Flyers {number}. Chhal men carte ?"
    await chat.write("chhal 500 flyers w cartes ?", price(FLYER_ID, 500), say(text), say(text))

    assert chat.sent == []
    assert (await chat.quotes())[0].hold_reason == HoldReason.price_mismatch


async def test_new_amount_without_a_price_line_is_held(chat):
    await chat.write("500 flyers", price(FLYER_ID, 500), say(FLYERS))
    text = "D'accord, je vous le fais à 8 000 DA."
    await chat.write("ghali bezaf", say(text), say(text))

    assert chat.sent == [FLYERS]
    assert (await chat.quotes())[-1].hold_reason == HoldReason.price_mismatch


async def test_last_quote_can_be_repeated_with_its_total(chat):
    await chat.write("les deux", price(FLYER_ID, 500), price(CARD_ID, 200), say(BOTH))
    await chat.write("chhal déjà ?", say("Le total est de 11 100 DA."))
    # One line alone is not what "ok" would order.
    await chat.write("w les cartes ?", say(CARDS), say(CARDS))

    assert chat.sent == [BOTH, "Le total est de 11 100 DA."]
    assert [q.hold_reason for q in await chat.quotes()] == [None, HoldReason.price_mismatch]


async def test_ok_after_two_partial_quotes_asks_again_with_one_total(chat):
    await chat.write("500 flyers", price(FLYER_ID, 500), say(FLYERS))
    await chat.write("w 200 cartes", price(CARD_ID, 200), say(CARDS))
    await chat.write("ok", OK, price(FLYER_ID, 500), price(CARD_ID, 200), say(BOTH))
    assert chat.sent == [FLYERS, CARDS, BOTH]
    assert await chat.ordered() == []

    await chat.write("ok", OK, say("C'est confirmé !"))
    assert await chat.ordered() == [11100]


async def test_client_who_changed_items_confirms_once_more(chat):
    await chat.write("500 flyers", price(FLYER_ID, 500), say(FLYERS))
    await chat.write("non, juste 200 cartes", price(CARD_ID, 200), say(CARDS))
    await chat.write("ok", OK, price(CARD_ID, 200), say(CARDS))
    await chat.write("ok", OK, say("C'est confirmé !"))

    assert await chat.ordered() == [1600]


async def test_new_quote_after_an_order_is_confirmed_at_once(chat):
    await chat.write("500 flyers", price(FLYER_ID, 500), say(FLYERS))
    await chat.write("ok", OK, say("C'est confirmé !"))
    await chat.write("200 cartes", price(CARD_ID, 200), say(CARDS))
    await chat.write("ok", OK, say("C'est confirmé !"))

    assert await chat.ordered() == [9500, 1600]


@pytest.mark.parametrize("pricing", [[], [price(FLYER_ID, 500)]], ids=["alone", "with_a_price"])
async def test_question_for_the_owner_is_held(chat, pricing):
    text = f"{FLYERS if pricing else ''} Pour la remise, je demande au responsable."
    await chat.write("-20% possible ?", ASK_OWNER, *pricing, say(text))

    (quote,) = await chat.quotes()
    assert chat.sent == []
    assert (quote.status, quote.hold_reason) == (QuoteStatus.pending, HoldReason.asks_owner)


def parts(*texts):
    return types.Content(role="model", parts=[types.Part(text=text) for text in texts])


async def test_reply_split_over_parts_is_sent_whole(chat):
    answer = parts("500 flyers A5 :", " 9 500", " DA.")
    answer.parts.insert(0, types.Part(text="The client wants flyers.", thought=True))
    await chat.write("500 flyers", price(FLYER_ID, 500), answer)

    assert chat.sent == [FLYERS]


@pytest.mark.parametrize(
    "answer",
    [
        None,
        types.Content(role="model"),
        parts(),
        types.Content(role="model", parts=[types.Part(text="Hmm", thought=True)]),
    ],
    ids=["no_content", "no_parts", "empty_parts", "only_thought"],
)
@pytest.mark.parametrize("pricing", [[], [price(FLYER_ID, 500)]], ids=["alone", "with_a_price"])
async def test_answer_without_text_is_held(chat, answer, pricing):
    await chat.write("500 flyers", *pricing, answer)

    (quote,) = await chat.quotes()
    assert chat.sent == []
    assert (quote.draft_message, quote.hold_reason) == ("", HoldReason.bad_reply)


@pytest.mark.parametrize(
    ("text", "sent"),
    [
        ("ого_thought\nSalam, chhal men carte ?", False),
        ("_thought\nSalam, chhal men carte ?", False),
        ("Salam, сhhal men carte ?", False),  # a Cyrillic letter
        ("您好, chhal men carte ?", False),
        ("Ça va 👍🏽 ! L’œuvre fait 3 × 2 m², n° 4, nº 5 — d'accord ?", True),
        ("أهلًا، شحال من كَارْت تحتاج؟ ٢٠٠ ولا ٥٠٠ ـ پ ڨ", True),
    ],
)
async def test_garbled_reply_is_held(chat, text, sent):
    await chat.write("salam", say(text))

    assert chat.sent == ([text] if sent else [])
    assert [q.hold_reason for q in await chat.quotes()] == ([] if sent else [HoldReason.bad_reply])


async def test_repair_without_text_keeps_the_first_draft(chat):
    await chat.write("200", price(CARD_ID, 200), say(BOTH), None)

    (quote,) = await chat.quotes()
    assert (quote.draft_message, quote.hold_reason) == (BOTH, HoldReason.price_mismatch)


async def test_repair_returning_garbled_text_is_held_as_bad_reply(chat):
    await chat.write("200", price(CARD_ID, 200), say(BOTH), say("ого_thought\n1 600 DA"))

    (quote,) = await chat.quotes()
    assert chat.sent == []
    assert quote.hold_reason == HoldReason.bad_reply


async def test_cut_reply_is_held_as_bad_reply(chat):
    cut = types.Candidate(
        content=say("Salam, pour 500 flyers le prix est"),
        finish_reason=types.FinishReason.MAX_TOKENS,
    )
    await chat.write("500 flyers", cut)

    (quote,) = await chat.quotes()
    assert chat.sent == []
    assert quote.hold_reason == HoldReason.bad_reply


def _line(quantity, unit_price):
    return PriceBreakdown(
        item_id=uuid.uuid4(),
        name="x",
        unit="x",
        quantity=quantity,
        unit_price=unit_price,
        applied_min_qty=1,
        total=quantity * unit_price,
    )


@pytest.mark.parametrize(
    ("message", "matches"),
    [
        ("500 × 19 DA = 9 500 DA, 200 × 8 DA = 1.600 DA. **Total : 11 100 DA**", True),
        ("Total 700 pièces : 11\u202f100,00 DZD", True),
        ("المجموع: 11 100 دج", True),
        ("Total : 11 100", True),
        ("Flyers 9 500 DA, cartes 1 600 DA.", False),  # no total
        ("Total : 11 100 DA, livraison 500 DA", False),
        ("Sous-total 11 100 DA. Total : 12 000", False),
        ("C'est noté.", False),
    ],
)
def test_prices_match(message, matches):
    assert prices_match(message, [_line(500, 19), _line(200, 8)], []) is matches


def test_reply_without_any_price_matches():
    assert prices_match("Combien de cartes ? 200 ou 500 ?", [], [])
