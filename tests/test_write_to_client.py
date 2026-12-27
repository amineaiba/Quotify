"""The owner writes to a client, and pauses the agent for one conversation."""

import asyncio
import hashlib
import hmac
import json
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import httpx
import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import get_settings
from app.db.session import get_session
from app.main import app
from app.models.business import Business
from app.models.conversation import Channel, Message, Sender
from app.models.order import Order
from app.models.quote import Quote, QuoteStatus
from app.schemas.agent import AgentReply
from app.schemas.pricing import PriceBreakdown
from app.services.conversation import get_or_create_client, get_or_create_conversation, save_message
from app.services.quotes import save_quote
from tests.conftest import (
    GraphFakeClient,
    graph_text_content,
    graph_tool_call_content,
    register_and_login,
)

NUMBER = "213555000000"
_LINE = PriceBreakdown(
    item_id=uuid.uuid4(), name="Flyer A5", unit="flyer",
    quantity=500, unit_price=19, applied_min_qty=500, total=9500,
)


@pytest.fixture
def real_sessions(client, _test_db_engine):
    """One session per request, like in production, so two requests can really overlap."""
    factory = async_sessionmaker(_test_db_engine, expire_on_commit=False)

    async def own_session():
        async with factory() as s:
            yield s

    app.dependency_overrides[get_session] = own_session


@pytest.fixture
def whatsapp(monkeypatch):
    """What WhatsApp received. Set `error` to make it fail."""
    fake = SimpleNamespace(sent=[], error=None, sending=asyncio.Event())

    async def send(phone_number_id, to, text, attempts=3):
        fake.sending.set()
        await asyncio.sleep(0.05)
        if fake.error:
            raise fake.error
        fake.sent.append((phone_number_id, to, text))

    monkeypatch.setattr("app.services.conversation.send_message", send)
    monkeypatch.setattr("app.routers.webhooks.whatsapp.send_message", send)
    return fake


@pytest.fixture
async def chat(client, session, real_sessions, whatsapp):
    """A logged-in business and a client who wrote just now."""

    async def open_chat(email="owner@atelier.dz", number="phone-1"):
        headers = {"Authorization": f"Bearer {await register_and_login(client, email)}"}
        stmt = select(Business).where(Business.email == email)
        business = (await session.execute(stmt)).scalar_one()
        business.whatsapp_phone_number_id = number
        cl = await get_or_create_client(session, business.id, NUMBER, name="Yacine")
        conv = await get_or_create_conversation(session, business.id, cl.id, Channel.whatsapp)
        await save_message(session, conv.id, Sender.client, "salam")
        url = f"/api/v1/conversations/{conv.id}"

        async def write(content="Je m'en occupe", id=None, headers=headers):
            body = {"id": str(id or uuid.uuid4()), "content": content}
            return await client.post(f"{url}/messages", json=body, headers=headers)

        async def pause(paused):
            return await client.patch(url, json={"agent_paused": paused}, headers=headers)

        async def see():
            return (await client.get(url, headers=headers)).json()

        return SimpleNamespace(
            id=conv.id, url=url, headers=headers, write=write, pause=pause, see=see, number=number
        )

    return open_chat


async def client_writes(client, text, number="phone-1"):
    value = {
        "metadata": {"phone_number_id": number},
        "contacts": [{"profile": {"name": "Yacine"}, "wa_id": NUMBER}],
        "messages": [
            {"id": f"wamid.{uuid.uuid4()}", "from": NUMBER, "type": "text", "text": {"body": text}}
        ],
    }
    body = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode()
    secret = get_settings().meta_app_secret.encode()
    signature = hmac.new(secret, body, hashlib.sha256).hexdigest()
    response = await client.post(
        "/api/v1/webhooks/whatsapp",
        content=body,
        headers={"X-Hub-Signature-256": f"sha256={signature}"},
    )
    assert response.status_code == 200


@pytest.fixture
def agent(monkeypatch):
    """Answers "réponse". `during` runs while it prepares the reply."""
    fake = SimpleNamespace(histories=[], during=None)

    async def run(session, history, conversation_id=None, business_id=None):
        fake.histories.append([(c.role, c.parts[0].text) for c in history])
        if fake.during:
            await fake.during()
        return AgentReply(status="quote_ready", message="réponse", lines=[_LINE], confidence=95)

    monkeypatch.setattr("app.routers.webhooks.whatsapp.run_agent", run)
    return fake


def texts(seen):
    return [(m["sender"], m["content"]) for m in seen["messages"]]


async def test_writing_sends_stores_and_pauses(client, chat, whatsapp):
    c = await chat()
    before = await c.see()
    assert before["agent_paused"] is False

    response = await c.write("  Je m'en occupe \n")

    assert response.status_code == 200
    assert response.json()["sender"] == "staff"
    assert whatsapp.sent == [("phone-1", NUMBER, "Je m'en occupe")]
    seen = await c.see()
    assert texts(seen) == [("client", "salam"), ("staff", "Je m'en occupe")]
    assert seen["agent_paused"] is True
    [row] = (await client.get("/api/v1/conversations", headers=c.headers)).json()
    assert row["agent_paused"] is True
    assert row["last_message"]["content"] == "Je m'en occupe"


async def test_same_id_sends_once_also_at_the_same_time(chat, whatsapp):
    c = await chat()
    id = uuid.uuid4()

    responses = [*await asyncio.gather(c.write(id=id), c.write(id=id)), await c.write(id=id)]

    assert [r.status_code for r in responses] == [200, 200, 200]
    assert {r.json()["id"] for r in responses} == {str(id)}
    assert len(whatsapp.sent) == 1
    assert len(texts(await c.see())) == 2


@pytest.mark.parametrize(
    ("error", "code", "paused"),
    [
        (
            httpx.HTTPStatusError("no", request=None, response=httpx.Response(400)),
            "not_sent",
            False,
        ),
        (httpx.ConnectError("no route"), "not_sent", False),
        (httpx.ReadTimeout("no answer"), "maybe_sent", True),
        (
            httpx.HTTPStatusError("oops", request=None, response=httpx.Response(500)),
            "maybe_sent",
            True,
        ),
    ],
)
async def test_a_failed_send_is_never_shown_as_sent(chat, whatsapp, error, code, paused):
    c = await chat()
    id = uuid.uuid4()
    whatsapp.error = error

    response = await c.write(id=id)

    assert response.status_code == 502
    assert response.json()["detail"] == code
    seen = await c.see()
    assert texts(seen) == [("client", "salam")]
    # When the client may have read it, the agent must not talk over the owner.
    assert seen["agent_paused"] is paused

    whatsapp.error = None
    assert (await c.write(id=id)).status_code == 200
    assert len(whatsapp.sent) == 1


@pytest.mark.parametrize(
    ("content", "status"), [("", 422), (" \n ", 422), ("a" * 4096, 200), ("a" * 4097, 422)]
)
async def test_text_must_be_what_whatsapp_accepts(chat, whatsapp, content, status):
    c = await chat()
    assert (await c.write(content)).status_code == status
    assert len(whatsapp.sent) == (status == 200)


async def test_closed_24_hours_after_the_last_client_message(chat, session, whatsapp):
    c = await chat()
    asked = datetime.now(UTC) - timedelta(hours=24)
    await session.execute(update(Message).values(created_at=asked))
    # A message from the business does not open it again.
    await save_message(session, c.id, Sender.agent, "réponse")

    response = await c.write()

    assert response.status_code == 409
    assert response.json()["detail"] == "outside_24_hours"
    assert whatsapp.sent == []
    seen = await c.see()
    assert datetime.fromisoformat(seen["write_until"]) == asked + timedelta(hours=24)
    assert seen["agent_paused"] is False

    await save_message(session, c.id, Sender.client, "vous êtes là ?")
    assert (await c.write()).status_code == 200


async def test_business_without_whatsapp_number(chat, whatsapp):
    c = await chat(number=None)
    response = await c.write()
    assert response.status_code == 409
    assert response.json()["detail"] == "no_whatsapp_number"
    assert whatsapp.sent == []


async def test_another_business_cannot_write_or_pause(client, chat, whatsapp):
    mine = await chat()
    other = await chat("other@atelier.dz", "phone-2")
    id = uuid.uuid4()

    assert (await mine.write(headers=other.headers)).status_code == 404
    paused = await client.patch(mine.url, json={"agent_paused": True}, headers=other.headers)
    assert paused.status_code == 404
    assert (await client.post(f"{mine.url}/messages", json={})).status_code == 401
    assert (await client.patch(mine.url, json={})).status_code == 401
    assert whatsapp.sent == []
    assert (await mine.see())["agent_paused"] is False

    # An id already used elsewhere shows nothing of the other message.
    assert (await mine.write("secret", id=id)).status_code == 200
    taken = await other.write(id=id)
    assert (taken.status_code, taken.json()) == (409, {"detail": "message_id_taken"})
    assert len(whatsapp.sent) == 1


async def test_paused_agent_stays_quiet_then_answers_only_new_messages(
    client, chat, agent, whatsapp
):
    c = await chat()
    await c.write("Je m'en occupe")
    await client_writes(client, "merci")
    assert agent.histories == []

    assert (await c.pause(False)).json()["agent_paused"] is False
    assert agent.histories == []
    await client_writes(client, "500 flyers ?")

    assert agent.histories == [
        [
            ("user", "salam"),
            ("model", "Je m'en occupe"),
            ("user", "merci"),
            ("user", "500 flyers ?"),
        ]
    ]
    assert [text for *_, text in whatsapp.sent] == ["Je m'en occupe", "réponse"]


@pytest.mark.parametrize("then_resume", [False, True])
async def test_a_pause_during_the_reply_drops_it(
    client, session, chat, agent, whatsapp, then_resume
):
    c = await chat()

    async def pause():
        await c.pause(True)
        if then_resume:
            await c.pause(False)

    agent.during = pause
    await client_writes(client, "500 flyers ?")

    assert len(agent.histories) == 1
    assert whatsapp.sent == []
    assert texts(await c.see()) == [("client", "salam"), ("client", "500 flyers ?")]
    assert (await session.execute(select(Quote))).scalars().all() == []


async def test_reply_waits_for_a_message_being_sent(client, chat, agent, whatsapp):
    """The pause is not stored yet when the reply is ready, and still wins."""
    c = await chat()
    writing = []

    async def write():
        writing.append(asyncio.create_task(c.write("Je m'en occupe")))
        await whatsapp.sending.wait()
        assert whatsapp.sent == []

    agent.during = write
    await client_writes(client, "500 flyers ?")

    assert (await writing[0]).status_code == 200
    assert [text for *_, text in whatsapp.sent] == ["Je m'en occupe"]


async def test_resuming_a_running_agent_keeps_its_reply(client, chat, agent, whatsapp):
    c = await chat()
    agent.during = lambda: c.pause(False)
    await client_writes(client, "500 flyers ?")
    assert [text for *_, text in whatsapp.sent] == ["réponse"]


@pytest.mark.parametrize(
    ("paused", "model_fails", "orders"),
    [(True, False, 0), (True, True, 0), (False, True, 1), (False, False, 1)],
)
async def test_a_dropped_reply_leaves_no_order(
    client, session, chat, whatsapp, monkeypatch, paused, model_fails, orders
):
    c = await chat()
    await save_quote(session, c.id, "9500 DA", 95, [_LINE], QuoteStatus.auto_sent)
    model = GraphFakeClient(
        [graph_tool_call_content("confirm_order", {}), graph_text_content("C'est noté.")]
    )
    answer = model.aio.models.generate_content
    calls = []

    async def generate(**kwargs):
        calls.append(kwargs)
        if len(calls) == 2:  # the order is written, the reply is not
            if paused:
                await c.pause(True)
            if model_fails:
                raise RuntimeError("quota")
        return await answer(**kwargs)

    model.aio.models.generate_content = generate
    monkeypatch.setattr("app.agent.graph.get_client", lambda: model)
    await client_writes(client, "ok")

    assert len(calls) == 2
    assert len((await session.execute(select(Order))).scalars().all()) == orders


async def test_two_confirmations_at_once_make_one_order(client, session, chat, monkeypatch):
    c = await chat()
    await save_quote(session, c.id, "9500 DA", 95, [_LINE], QuoteStatus.auto_sent)
    results = []

    async def generate(*, contents, **_):
        await asyncio.sleep(0.05)
        response = contents[-1].parts[0].function_response
        if response:
            results.append(response.response)
        reply = (
            graph_text_content("C'est noté.\nCONFIDENCE: 95")
            if response
            else graph_tool_call_content("confirm_order", {})
        )
        return SimpleNamespace(candidates=[SimpleNamespace(content=reply)])

    models = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate)))
    monkeypatch.setattr("app.agent.graph.get_client", lambda: models)
    await asyncio.gather(client_writes(client, "ok"), client_writes(client, "oui"))

    assert len((await session.execute(select(Order))).scalars().all()) == 1
    assert {"error": "AlreadyConfirmed"} in results
    assert [sender for sender, _ in texts(await c.see())].count("agent") == 2


async def test_changes_notice_owner_messages_and_pauses(client, chat, whatsapp):
    c = await chat()

    async def changes():
        return (await client.get("/api/v1/summary/changes", headers=c.headers)).json()

    seen = [await changes()]
    for act in (lambda: c.pause(True), c.write, lambda: c.pause(False), lambda: c.pause(True)):
        await act()
        seen.append(await changes())

    assert len({s["messages"] for s in seen}) == len(seen)
    # Only a new held reply raises an alert.
    assert all({**s, "messages": ""} == {**seen[0], "messages": ""} for s in seen)
