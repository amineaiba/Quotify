import hashlib
import hmac
import json
import logging
import uuid

import httpx
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.models.business import AgentMode
from app.models.conversation import Channel, Message, Sender
from app.models.order import Order
from app.models.quote import HoldReason, Quote, QuoteStatus
from app.routers.webhooks.whatsapp import pick_hold_reason
from app.schemas.agent import AgentReply
from app.schemas.pricing import PriceBreakdown
from app.services.conversation import get_or_create_client, get_or_create_conversation, save_message
from app.services.quotes import save_quote
from tests.conftest import (
    GraphFakeClient,
    graph_text_content,
    graph_tool_call_content,
    make_business,
)

PHONE_NUMBER_ID = "123456"
_LINE = PriceBreakdown(
    item_id=uuid.uuid4(),
    name="Flyer A5",
    unit="flyer",
    quantity=500,
    unit_price=19,
    applied_min_qty=500,
    total=9500,
)


def _payload(message_id: str = "wamid.1", text: str = "chhal 500 flyers?") -> dict:
    return {
        "entry": [
            {
                "changes": [
                    {
                        "value": {
                            "metadata": {"phone_number_id": PHONE_NUMBER_ID},
                            "contacts": [{"profile": {"name": "Yacine"}, "wa_id": "213555000000"}],
                            "messages": [
                                {
                                    "id": message_id,
                                    "from": "213555000000",
                                    "type": "text",
                                    "text": {"body": text},
                                }
                            ],
                        }
                    }
                ]
            }
        ]
    }


def _sign(body: bytes) -> str:
    secret = get_settings().meta_app_secret
    digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


async def test_get_handshake_returns_challenge_on_matching_token(client):
    token = get_settings().meta_verify_token
    response = await client.get(
        "/api/v1/webhooks/whatsapp",
        params={"hub.mode": "subscribe", "hub.verify_token": token, "hub.challenge": "abc123"},
    )
    assert response.status_code == 200
    assert response.text == "abc123"


async def test_get_handshake_rejects_wrong_token(client):
    response = await client.get(
        "/api/v1/webhooks/whatsapp",
        params={"hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "abc123"},
    )
    assert response.status_code == 403


async def test_get_handshake_rejects_wrong_mode(client):
    token = get_settings().meta_verify_token
    response = await client.get(
        "/api/v1/webhooks/whatsapp",
        params={"hub.mode": "unsubscribe", "hub.verify_token": token, "hub.challenge": "abc123"},
    )
    assert response.status_code == 403


async def test_get_handshake_rejects_non_ascii_token(client):
    response = await client.get(
        "/api/v1/webhooks/whatsapp",
        params={"hub.mode": "subscribe", "hub.verify_token": "é", "hub.challenge": "abc123"},
    )
    assert response.status_code == 403


async def test_post_ignores_malformed_payload_with_warning(client, caplog):
    body_bytes = b'{"entry": "not-a-list"}'
    with caplog.at_level(logging.WARNING):
        response = await client.post(
            "/api/v1/webhooks/whatsapp",
            content=body_bytes,
            headers={"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"},
        )
    assert response.status_code == 200
    assert response.json() == {"status": "ignored"}
    assert any("unexpected shape" in r.message for r in caplog.records)


async def test_post_rejects_bad_signature(client, session):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)
    body_bytes = json.dumps(_payload()).encode()

    response = await client.post(
        "/api/v1/webhooks/whatsapp",
        content=body_bytes,
        headers={"X-Hub-Signature-256": "sha256=deadbeef", "Content-Type": "application/json"},
    )

    assert response.status_code == 401
    result = await session.execute(select(Message))
    assert result.scalars().all() == []


async def test_post_saves_message_and_schedules_reply(client, session, monkeypatch):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    sent = {}

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="quote_ready", message="9500 DA", lines=[])

    async def fake_send_message(phone_number_id, to, text):
        sent["phone_number_id"] = phone_number_id
        sent["to"] = to
        sent["text"] = text

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload()).encode()
    response = await client.post(
        "/api/v1/webhooks/whatsapp",
        content=body_bytes,
        headers={
            "X-Hub-Signature-256": _sign(body_bytes),
            "Content-Type": "application/json",
        },
    )

    assert response.status_code == 200

    result = await session.execute(select(Message).order_by(Message.created_at))
    messages = result.scalars().all()
    assert [m.sender for m in messages] == [Sender.client, Sender.agent]
    assert messages[0].content == "chhal 500 flyers?"
    assert messages[1].content == "9500 DA"

    assert sent == {"phone_number_id": PHONE_NUMBER_ID, "to": "213555000000", "text": "9500 DA"}


async def test_failed_send_is_logged_with_quote_id(client, session, monkeypatch, caplog):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="quote_ready", message="9500 DA", lines=[_LINE])

    async def failing_send_message(phone_number_id, to, text):
        raise httpx.ConnectError("meta unreachable")

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", failing_send_message)

    body_bytes = json.dumps(_payload()).encode()
    with caplog.at_level(logging.ERROR):
        response = await client.post(
            "/api/v1/webhooks/whatsapp",
            content=body_bytes,
            headers={"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"},
        )

    assert response.status_code == 200
    quote = (await session.execute(select(Quote))).scalar_one()
    assert f"reply not delivered: quote_id={quote.id}" in caplog.text


async def test_post_deduplicates_repeated_delivery(client, session, monkeypatch):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="quote_ready", message="9500 DA", lines=[])

    async def fake_send_message(phone_number_id, to, text):
        pass

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload(message_id="wamid.dup")).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}

    await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)
    await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    result = await session.execute(
        select(Message).where(Message.whatsapp_message_id == "wamid.dup")
    )
    assert len(result.scalars().all()) == 1


async def test_post_survives_concurrent_duplicate(client, session, monkeypatch):
    """Two overlapping deliveries can both pass message_exists before either commits —
    the second must lose gracefully to the DB's unique constraint, not 500."""
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="quote_ready", message="9500 DA", lines=[])

    async def fake_send_message(phone_number_id, to, text):
        pass

    async def always_false(session, whatsapp_message_id):
        return False

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.message_exists", always_false)

    body_bytes = json.dumps(_payload(message_id="wamid.race")).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}

    first = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)
    second = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert first.status_code == 200
    assert second.status_code == 200  # not 500 — the race loser skips cleanly

    result = await session.execute(
        select(Message).where(Message.whatsapp_message_id == "wamid.race")
    )
    assert len(result.scalars().all()) == 1


async def test_post_passes_prior_history_to_agent(client, session, monkeypatch):
    business = await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)
    wa_client = await get_or_create_client(session, business.id, "213555000000", name="Yacine")
    conversation = await get_or_create_conversation(
        session, business.id, wa_client.id, Channel.whatsapp
    )
    await save_message(session, conversation.id, Sender.client, "salut, prix des flyers?")
    await save_message(session, conversation.id, Sender.agent, "quelle quantité ?")
    await session.commit()

    seen_history = {}

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        seen_history["value"] = history
        return AgentReply(status="quote_ready", message="9500 DA", lines=[])

    async def fake_send_message(phone_number_id, to, text):
        pass

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload(message_id="wamid.2", text="500 flyers")).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}

    response = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert response.status_code == 200
    history = seen_history["value"]
    assert [c.parts[0].text for c in history] == [
        "salut, prix des flyers?",
        "quelle quantité ?",
        "500 flyers",
    ]
    assert [c.role for c in history] == ["user", "model", "user"]


async def test_post_unknown_phone_number_id_returns_200_without_saving(client, session):
    body_bytes = json.dumps(_payload()).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}

    response = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert response.status_code == 200
    result = await session.execute(select(Message))
    assert result.scalars().all() == []


async def test_post_holds_bad_reply(client, session, monkeypatch):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="needs_info", message="ого_thought", lines=[], bad_reply=True)

    sent = {}

    async def fake_send_message(phone_number_id, to, text):
        sent["called"] = True

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload(text="ça va?")).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}
    response = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert response.status_code == 200
    assert "called" not in sent

    result = await session.execute(select(Message).where(Message.sender == Sender.agent))
    assert result.scalars().all() == []

    result = await session.execute(select(Quote))
    quotes = result.scalars().all()
    assert len(quotes) == 1
    assert quotes[0].status == QuoteStatus.pending
    assert quotes[0].hold_reason == HoldReason.bad_reply
    assert quotes[0].draft_message == "ого_thought"


async def test_post_holds_rate_limited_reply(client, session, monkeypatch):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="quote_ready", message="9500 DA", lines=[])

    async def always_rate_limited(conversation_id):
        return True

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.is_rate_limited", always_rate_limited)

    body_bytes = json.dumps(_payload()).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}
    response = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert response.status_code == 200

    result = await session.execute(select(Quote))
    quotes = result.scalars().all()
    assert len(quotes) == 1
    assert quotes[0].status == QuoteStatus.pending
    assert quotes[0].hold_reason == HoldReason.rate_limited


async def test_post_records_auto_sent_quote(client, session, monkeypatch):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="quote_ready", message="9500 DA", lines=[_LINE])

    async def fake_send_message(phone_number_id, to, text):
        pass

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload()).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}
    response = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert response.status_code == 200

    result = await session.execute(select(Quote))
    quotes = result.scalars().all()
    assert len(quotes) == 1
    assert quotes[0].status == QuoteStatus.auto_sent
    assert quotes[0].hold_reason is None


async def test_post_confirms_order_when_client_confirms(client, session, monkeypatch):
    business = await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)
    wa_client = await get_or_create_client(session, business.id, "213555000000", name="Yacine")
    conversation = await get_or_create_conversation(
        session, business.id, wa_client.id, Channel.whatsapp
    )
    await save_message(session, conversation.id, Sender.client, "500 flyers, chhal?")
    await save_message(session, conversation.id, Sender.agent, "9500 DA")
    await save_quote(session, conversation.id, "9500 DA", [_LINE], QuoteStatus.auto_sent)

    responses = [
        graph_tool_call_content("confirm_order", {}),
        graph_text_content("Votre commande est confirmée."),
    ]
    client_double = GraphFakeClient(responses)
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)

    async def fake_send_message(phone_number_id, to, text):
        pass

    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload(message_id="wamid.confirm", text="oui c'est bon")).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}

    response = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert response.status_code == 200
    result = await session.execute(select(Order))
    orders = result.scalars().all()
    assert len(orders) == 1
    assert orders[0].conversation_id == conversation.id


async def test_auto_sent_reply_without_price_is_only_a_message(client, session, monkeypatch):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID)

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(status="needs_info", message="salam !", lines=[])

    async def fake_send_message(phone_number_id, to, text):
        pass

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload()).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}
    await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    result = await session.execute(select(Message).where(Message.sender == Sender.agent))
    assert result.scalar_one().content == "salam !"
    assert (await session.execute(select(Quote))).scalars().all() == []


@pytest.mark.parametrize(
    ("mode", "lines", "hold_reason"),
    [
        (AgentMode.balanced, [_LINE], None),
        (AgentMode.careful, [_LINE], HoldReason.careful_mode),
        (AgentMode.careful, [], None),
        (AgentMode.ask_always, [_LINE], HoldReason.ask_always),
        (AgentMode.ask_always, [], HoldReason.ask_always),
    ],
)
async def test_agent_mode_decides_what_waits(
    client, session, monkeypatch, mode, lines, hold_reason
):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID, agent_mode=mode)
    await session.commit()
    sent = []

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(
            status="quote_ready" if lines else "needs_info",
            message="9500 DA" if lines else "Quelle quantité ?",
            lines=lines,
        )

    async def fake_send_message(phone_number_id, to, text):
        sent.append(text)

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload()).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}
    await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    quotes = (await session.execute(select(Quote))).scalars().all()
    if hold_reason or lines:
        assert len(quotes) == 1
        assert quotes[0].hold_reason == hold_reason
        assert quotes[0].status == (QuoteStatus.pending if hold_reason else QuoteStatus.auto_sent)
    else:
        assert quotes == []
    expected_text = "9500 DA" if lines else "Quelle quantité ?"
    assert sent == ([] if hold_reason else [expected_text])


_SECOND_LINE = PriceBreakdown(
    item_id=uuid.UUID("22222222-2222-2222-2222-222222222222"),
    name="Carte de visite",
    unit="carte",
    quantity=200,
    unit_price=8,
    applied_min_qty=100,
    total=1600,
)


@pytest.mark.parametrize(
    ("max_total", "lines", "hold_reason"),
    [
        (9500, [_LINE], None),
        (9499, [_LINE], HoldReason.total_too_high),
        (11100, [_LINE, _SECOND_LINE], None),
        (11000, [_LINE, _SECOND_LINE], HoldReason.total_too_high),
        (100, [], None),
    ],
)
async def test_max_auto_quote_total_holds_quotes_above_limit(
    client, session, monkeypatch, max_total, lines, hold_reason
):
    await make_business(
        session,
        whatsapp_phone_number_id=PHONE_NUMBER_ID,
        max_auto_quote_total=max_total,
    )
    await session.commit()
    sent = []

    async def fake_run_agent(session, history, conversation_id=None, business_id=None):
        return AgentReply(
            status="quote_ready" if lines else "needs_info",
            message="9500 DA" if lines else "Quelle quantité ?",
            lines=lines,
        )

    async def fake_send_message(phone_number_id, to, text):
        sent.append(text)

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", fake_run_agent)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", fake_send_message)

    body_bytes = json.dumps(_payload()).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}
    await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    quotes = (await session.execute(select(Quote))).scalars().all()
    if hold_reason or lines:
        assert len(quotes) == 1
        assert quotes[0].hold_reason == hold_reason
        assert quotes[0].status == (QuoteStatus.pending if hold_reason else QuoteStatus.auto_sent)
    else:
        assert quotes == []
    expected_text = "9500 DA" if lines else "Quelle quantité ?"
    assert sent == ([] if hold_reason else [expected_text])


def test_pick_hold_reason_precedence():
    base = dict(status="quote_ready", message="9500 DA", lines=[_LINE])
    assert (
        pick_hold_reason(
            AgentReply(**base, bad_reply=True, price_mismatch=True, asks_owner=True),
            mode=AgentMode.ask_always,
            max_auto_quote_total=100,
            rate_limited=True,
        )
        == HoldReason.bad_reply
    )
    assert (
        pick_hold_reason(
            AgentReply(**base, price_mismatch=True, asks_owner=True),
            mode=AgentMode.ask_always,
            max_auto_quote_total=100,
            rate_limited=True,
        )
        == HoldReason.price_mismatch
    )
    assert (
        pick_hold_reason(
            AgentReply(**base, asks_owner=True),
            mode=AgentMode.ask_always,
            max_auto_quote_total=100,
            rate_limited=True,
        )
        == HoldReason.asks_owner
    )
    assert (
        pick_hold_reason(
            AgentReply(**base),
            mode=AgentMode.ask_always,
            max_auto_quote_total=100,
            rate_limited=True,
        )
        == HoldReason.rate_limited
    )
    assert (
        pick_hold_reason(
            AgentReply(**base),
            mode=AgentMode.ask_always,
            max_auto_quote_total=100,
            rate_limited=False,
        )
        == HoldReason.ask_always
    )
    assert (
        pick_hold_reason(
            AgentReply(**base),
            mode=AgentMode.careful,
            max_auto_quote_total=100,
            rate_limited=False,
        )
        == HoldReason.careful_mode
    )
    assert (
        pick_hold_reason(
            AgentReply(**base),
            mode=AgentMode.balanced,
            max_auto_quote_total=100,
            rate_limited=False,
        )
        == HoldReason.total_too_high
    )


async def test_agent_off_only_saves_the_client_message(client, session, monkeypatch):
    await make_business(session, whatsapp_phone_number_id=PHONE_NUMBER_ID, agent_enabled=False)
    await session.commit()
    called = []

    async def must_not_run(*args, **kwargs):
        called.append(args)

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", must_not_run)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", must_not_run)

    body_bytes = json.dumps(_payload()).encode()
    headers = {"X-Hub-Signature-256": _sign(body_bytes), "Content-Type": "application/json"}
    response = await client.post("/api/v1/webhooks/whatsapp", content=body_bytes, headers=headers)

    assert response.status_code == 200
    assert called == []
    assert (await session.execute(select(Message))).scalar_one().sender == Sender.client
    assert (await session.execute(select(Quote))).scalars().all() == []
