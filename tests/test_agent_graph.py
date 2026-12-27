import pytest
from google.genai import types
from pydantic import ValidationError
from sqlalchemy import select

from app.agent.graph import (
    MAX_TURNS,
    AgentState,
    _extract_confidence,
    call_model,
    messages_to_history,
    run_agent,
    run_tools,
    user_message,
)
from app.core.exceptions import AgentTurnLimitExceeded
from app.models.conversation import Channel, Message, Sender
from app.models.order import Order
from app.models.quote import QuoteStatus
from app.schemas.agent import AgentReply
from app.schemas.pricing import PriceBreakdown
from app.services.conversation import get_or_create_client, get_or_create_conversation
from app.services.quotes import save_quote
from tests.conftest import (
    FLYER_ID,
    GraphFakeClient,
    graph_text_content,
    graph_tool_call_content,
    make_business,
    seed_flyer,
)


def test_agent_reply_defaults_to_empty_lines():
    reply = AgentReply(status="needs_info", message="what quantity?")
    assert reply.lines == []


def test_agent_reply_rejects_unknown_status():
    with pytest.raises(ValidationError):
        AgentReply(status="something_else", message="hi")


# --- call_model ------------------------------------------------------------


async def test_call_model_appends_response_to_history(monkeypatch):
    client_double = GraphFakeClient([graph_text_content("bonjour")])
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)
    state: AgentState = {
        "history": [types.Content(role="user", parts=[types.Part(text="salut")])],
        "lines": [],
    }

    result = await call_model(state, config={})

    assert result["history"] == [graph_text_content("bonjour")]


# --- run_tools ---------------------------------------------------------


async def test_run_tools_dispatches_calc_price_and_records_line(session):
    business = await seed_flyer(session)
    state: AgentState = {
        "history": [
            graph_tool_call_content("calc_price", {"item_id": str(FLYER_ID), "quantity": 500})
        ],
        "lines": [],
    }
    config = {"configurable": {"session": session, "business_id": business.id}}

    result = await run_tools(state, config)

    assert result["lines"][0].total == 9500
    assert len(result["history"]) == 1
    response_part = result["history"][0].parts[0].function_response
    assert response_part.name == "calc_price"


async def test_run_tools_below_minimum_returns_error_no_line(session):
    await seed_flyer(session)
    state: AgentState = {
        "history": [
            graph_tool_call_content("calc_price", {"item_id": str(FLYER_ID), "quantity": 50})
        ],
        "lines": [],
    }
    config = {"configurable": {"session": session}}

    result = await run_tools(state, config)

    assert result["lines"] == []
    response_part = result["history"][0].parts[0].function_response
    assert "error" in response_part.response


# --- run_agent -----------------------------------------------------------


async def test_run_agent_prices_item_and_returns_quote_ready(session, monkeypatch):
    business = await seed_flyer(session)
    responses = [
        graph_tool_call_content("calc_price", {"item_id": str(FLYER_ID), "quantity": 500}),
        graph_text_content("500 flyers A5 recto-verso : 9500 DA."),
    ]
    client_double = GraphFakeClient(responses)
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)

    reply = await run_agent(
        session, [user_message("500 flyers A5 recto verso, chhal?")], business_id=business.id
    )

    assert reply.status == "quote_ready"
    assert reply.lines[0].total == 9500
    assert reply.message == "500 flyers A5 recto-verso : 9500 DA."


async def test_run_agent_no_tool_calls_returns_needs_info(session, monkeypatch):
    responses = [graph_text_content("Quelle quantité voulez-vous ?")]
    client_double = GraphFakeClient(responses)
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)

    reply = await run_agent(session, [user_message("svp le prix des flyers")])

    assert reply.status == "needs_info"
    assert reply.lines == []
    assert reply.message == "Quelle quantité voulez-vous ?"


async def test_run_agent_below_minimum_continues_without_crashing(session, monkeypatch):
    business = await seed_flyer(session)
    responses = [
        graph_tool_call_content("calc_price", {"item_id": str(FLYER_ID), "quantity": 50}),
        graph_text_content("Le minimum pour cet article est 100."),
    ]
    client_double = GraphFakeClient(responses)
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)

    reply = await run_agent(
        session, [user_message("50 flyers A5 recto verso")], business_id=business.id
    )

    assert reply.status == "needs_info"
    assert reply.lines == []
    assert reply.message == "Le minimum pour cet article est 100."


async def test_run_agent_raises_after_max_turns(session, monkeypatch):
    business = await seed_flyer(session)
    always_calls = graph_tool_call_content(
        "calc_price", {"item_id": str(FLYER_ID), "quantity": 500}
    )
    responses = [always_calls] * MAX_TURNS
    client_double = GraphFakeClient(responses)
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)

    with pytest.raises(AgentTurnLimitExceeded):
        await run_agent(session, [user_message("500 flyers")], business_id=business.id)


# --- _extract_confidence ----------------------------------------------------


def test_extract_confidence_strips_trailing_line():
    text = "500 flyers A5 recto-verso : 9500 DA.\nCONFIDENCE: 92"
    clean, confidence = _extract_confidence(text)
    assert clean == "500 flyers A5 recto-verso : 9500 DA."
    assert confidence == 92


def test_extract_confidence_returns_none_when_missing():
    clean, confidence = _extract_confidence("Quelle quantité voulez-vous ?")
    assert clean == "Quelle quantité voulez-vous ?"
    assert confidence is None


def test_extract_confidence_returns_none_when_out_of_range():
    text = "9500 DA.\nCONFIDENCE: 150"
    clean, confidence = _extract_confidence(text)
    assert clean == "9500 DA."
    assert confidence is None


@pytest.mark.parametrize(
    "line",
    [
        "CONF",
        "C",
        "**CONFIDENCE",
        "CONFIDENCE:",
        "CONFIDENCE: high",
        "Confidence : très sûr",
        "CONFIDENCE: 95.5",
        "CONFIDENCE: 1000",
        "CONFIDENCE: 90\nCONFIDENCE: 95",
    ],
)
def test_broken_confidence_line_is_removed_and_not_trusted(line):
    assert _extract_confidence(f"**Total : 9500 DA.**\n\n{line}") == (
        "**Total : 9500 DA.**",
        None,
    )


@pytest.mark.parametrize(
    "line", ["**CONFIDENCE: 95**", "Confidence : 95%", "CONFIDENCE: 95/100", "CONFIDENCE:\n95\n"]
)
def test_confidence_line_in_another_style_is_read(line):
    assert _extract_confidence(f"9500 DA.\n{line}") == ("9500 DA.", 95)


def test_normal_words_are_not_a_confidence_line():
    text = "Merci pour votre confidence. Option C"
    assert _extract_confidence(f"{text}\nCONFIDENCE: 95") == (text, 95)


async def test_run_agent_sets_confidence_from_final_reply(session, monkeypatch):
    responses = [graph_text_content("9500 DA.\nCONFIDENCE: 88")]
    monkeypatch.setattr("app.agent.graph.get_client", lambda: GraphFakeClient(responses))

    reply = await run_agent(session, [user_message("chhal 500 flyers?")])

    assert reply.message == "9500 DA."
    assert reply.confidence == 88


async def test_run_agent_confidence_none_when_agent_omits_it(session, monkeypatch):
    responses = [graph_text_content("Quelle quantité voulez-vous ?")]
    monkeypatch.setattr("app.agent.graph.get_client", lambda: GraphFakeClient(responses))

    reply = await run_agent(session, [user_message("svp le prix")])

    assert reply.confidence is None


async def test_run_agent_confirm_order_creates_order_row(session, monkeypatch):
    business = await make_business(session)
    wa_client = await get_or_create_client(session, business.id, "+213555000000")
    conversation = await get_or_create_conversation(
        session, business.id, wa_client.id, Channel.whatsapp
    )
    line = PriceBreakdown(
        item_id=FLYER_ID, name="Flyer A5", unit="flyer",
        quantity=500, unit_price=19, applied_min_qty=500, total=9500,
    )
    await save_quote(session, conversation.id, "9500 DA", 95, [line], QuoteStatus.auto_sent)

    responses = [
        graph_tool_call_content("confirm_order", {}),
        graph_text_content("Votre commande est confirmée."),
    ]
    client_double = GraphFakeClient(responses)
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)

    reply = await run_agent(
        session, [user_message("oui c'est bon")], conversation_id=conversation.id
    )

    assert reply.message == "Votre commande est confirmée."
    result = await session.execute(select(Order).where(Order.conversation_id == conversation.id))
    assert result.scalar_one_or_none() is not None


async def test_run_agent_confirm_order_without_conversation_id_returns_error_gracefully(
    session, monkeypatch
):
    responses = [
        graph_tool_call_content("confirm_order", {}),
        graph_text_content("Je n'ai pas de devis à confirmer."),
    ]
    client_double = GraphFakeClient(responses)
    monkeypatch.setattr("app.agent.graph.get_client", lambda: client_double)

    reply = await run_agent(session, [user_message("oui c'est bon")])

    assert reply.message == "Je n'ai pas de devis à confirmer."


# --- messages_to_history ---------------------------------------------------


def test_messages_to_history_maps_sender_to_role():
    messages = [
        Message(sender=Sender.client, content="500 flyers, chhal?"),
        Message(sender=Sender.agent, content="9500 DA."),
        Message(sender=Sender.staff, content="je confirme le prix."),
    ]

    history = messages_to_history(messages)

    assert [c.role for c in history] == ["user", "model", "model"]
    assert [c.parts[0].text for c in history] == [
        "500 flyers, chhal?",
        "9500 DA.",
        "je confirme le prix.",
    ]
