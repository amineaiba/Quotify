import logging
import operator
import re
import unicodedata
import uuid
from typing import Annotated, TypedDict

from google.genai import types
from langchain_core.runnables import RunnableConfig
from langgraph.errors import GraphRecursionError
from langgraph.graph import END, StateGraph
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.prompts.system import SYSTEM_PROMPT
from app.agent.tools import TOOLS, dispatch
from app.core.config import get_settings
from app.core.exceptions import AgentTurnLimitExceeded
from app.llm.client import get_client
from app.models.conversation import Message, Sender
from app.schemas.agent import AgentReply
from app.schemas.pricing import PriceBreakdown
from app.services.quotes import gives_price, prices_match, sent_quotes

logger = logging.getLogger(__name__)

MAX_TURNS = 8

_CONFIDENCE_RE = re.compile(
    r"\s*[*_]*CONFIDENCE\W*(\d{1,3})(?:\s*/\s*100)?\W*$", re.IGNORECASE
)
# What is left of that line when it is malformed, or cut anywhere ("CONF" at the end).
_BROKEN_CONFIDENCE_RE = re.compile(
    r"\s*[*_]*(?:CONFIDENCE.*|(?i:confidence)[\s*_]*[:=].*)"
    r"|(?:(?:^|\n)[\s*_]*(?:C|CO|CON)|\s[*_]*CONF[IDENC]*)\s*$"
)


def _extract_confidence(text: str) -> tuple[str, int | None]:
    """Splits the reply from the "CONFIDENCE: <0-100>" line the system prompt asks for.

    None, which holds the reply, when the line is missing or malformed, or no text is left.
    """
    match = _CONFIDENCE_RE.search(text)
    value = int(match.group(1)) if match else None
    clean, broken = _BROKEN_CONFIDENCE_RE.subn("", text[: match.start()] if match else text)
    clean = clean.strip()
    if not clean or broken or value is None or value > 100:
        return clean, None
    return clean, value


def _is_garbled(text: str) -> bool:
    """A glitch of the model: letters of another script, or a leaked "_thought" marker."""
    return "_thought" in text.lower() or any(
        c.isalpha()
        and c not in "ºªµʼ"
        and not re.search("LATIN|ARABIC", unicodedata.name(c, ""))
        for c in text
    )


class AgentState(TypedDict):
    history: Annotated[list[types.Content], operator.add]
    lines: Annotated[list[PriceBreakdown], operator.add]


def _function_calls(content: types.Content) -> list[types.FunctionCall]:
    return [part.function_call for part in content.parts or [] if part.function_call]


def _text(content: types.Content) -> str:
    """Gemini can split one answer over several parts."""
    return "".join(p.text for p in content.parts or [] if p.text and not p.thought)


def user_message(text: str) -> types.Content:
    """A single one-off turn — used when there's no conversation to load history from."""
    return types.Content(role="user", parts=[types.Part(text=text)])


def messages_to_history(messages: list[Message]) -> list[types.Content]:
    """Converts saved conversation turns into Gemini's history format. The owner and
    the agent both speak for the business, so both map to "model"."""
    role = {Sender.client: "user", Sender.staff: "model", Sender.agent: "model"}
    return [
        types.Content(role=role[m.sender], parts=[types.Part(text=m.content)]) for m in messages
    ]


async def call_model(state: AgentState, config: RunnableConfig) -> dict:
    response = await get_client().aio.models.generate_content(
        model=get_settings().agent_model,
        contents=state["history"],
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            tools=[TOOLS],
        ),
    )
    # A blocked or stopped answer can come without a candidate or without content.
    content = response.candidates[0].content if response.candidates else None
    return {"history": [content or types.Content(role="model", parts=[])]}


async def run_tools(state: AgentState, config: RunnableConfig) -> dict:
    session: AsyncSession = config["configurable"]["session"]
    conversation_id = config["configurable"].get("conversation_id")
    business_id = config["configurable"].get("business_id")
    last_message = state["history"][-1]
    new_history: list[types.Content] = []
    new_lines: list[PriceBreakdown] = []

    for call in _function_calls(last_message):
        logger.debug("calling %s(%s)", call.name, call.args)
        result = await dispatch(session, call.name, call.args, conversation_id, business_id)
        logger.debug("%s returned %s", call.name, result)
        if call.name == "calc_price" and "error" not in result:
            new_lines.append(PriceBreakdown(**result))
        new_history.append(
            types.Content(
                role="user",
                parts=[
                    types.Part(
                        function_response=types.FunctionResponse(name=call.name, response=result)
                    )
                ],
            )
        )

    return {"history": new_history, "lines": new_lines}


def has_tool_calls(state: AgentState) -> str:
    last_message = state["history"][-1]
    return "run_tools" if _function_calls(last_message) else END


graph = StateGraph(AgentState)
graph.add_node("call_model", call_model)
graph.add_node("run_tools", run_tools)
graph.set_entry_point("call_model")
graph.add_conditional_edges("call_model", has_tool_calls)
graph.add_edge("run_tools", "call_model")
COMPILED_GRAPH = graph.compile()


REPAIR_PROMPT = """[Automatic check, not from the client. Never mention it.]
Your reply was not sent: its amounts do not match the calculated prices.
Priced with calc_price in this turn: {priced}.
Last quote the client received: {last_sent}.
Call calc_price now for every item your reply names, also the ones priced in
earlier messages (use search_catalog to find their ids). Then write the whole
reply again with each price, one total in DA, and no other amount. If you
cannot price an item yet, ask about it without any amount for it."""


def _describe(lines: list[PriceBreakdown]) -> str:
    if not lines:
        return "nothing"
    items = ", ".join(f"{line.quantity} x {line.name} = {line.total} DA" for line in lines)
    return f"{items}, total {sum(line.total for line in lines)} DA"


def _to_reply(state: AgentState) -> AgentReply:
    # An item priced again replaces its first price: a corrected quantity must not count twice.
    lines = list({line.item_id: line for line in state["lines"]}.values())
    message, confidence = _extract_confidence(_text(state["history"][-1]))
    if _is_garbled(message):
        confidence = None
    # A reply without a price is not a quote, even if the model priced something.
    if message and not gives_price(message, lines):
        lines = []
    return AgentReply(
        status="quote_ready" if lines else "needs_info",
        message=message,
        lines=lines,
        confidence=confidence,
        # Saved messages hold no tool calls, so any call found here is from this run.
        asks_owner=any(
            call.name == "ask_owner"
            for content in state["history"]
            for call in _function_calls(content)
        ),
    )


async def run_agent(
    session: AsyncSession,
    history: list[types.Content],
    conversation_id: uuid.UUID | None = None,
    business_id: uuid.UUID | None = None,
) -> AgentReply:
    initial_state: AgentState = {
        "history": history,
        "lines": [],
    }
    config = {
        "configurable": {
            "session": session,
            "conversation_id": conversation_id,
            "business_id": business_id,
        },
        # each turn is 2 graph steps (call_model, run_tools), so double MAX_TURNS
        "recursion_limit": MAX_TURNS * 2,
    }
    try:
        state = await COMPILED_GRAPH.ainvoke(initial_state, config=config)
    except GraphRecursionError as err:
        raise AgentTurnLimitExceeded() from err
    reply = _to_reply(state)

    last_quote = await sent_quotes(session, conversation_id) if conversation_id else []
    last_sent = [PriceBreakdown(**line) for quote in last_quote for line in quote.lines]
    # No text: nothing to repair. It has no confidence, so it is held.
    if not reply.message or prices_match(reply.message, reply.lines, last_sent):
        return reply

    logger.info("reply does not match its prices, asking the model to repair it")
    repair = REPAIR_PROMPT.format(priced=_describe(reply.lines), last_sent=_describe(last_sent))
    state["history"].append(user_message(repair))
    try:
        repaired = _to_reply(await COMPILED_GRAPH.ainvoke(state, config=config))
        reply = repaired if repaired.message else reply
    except GraphRecursionError:
        logger.warning("the repair did not finish, the first reply is held")
    reply.price_mismatch = not prices_match(reply.message, reply.lines, last_sent)
    return reply
