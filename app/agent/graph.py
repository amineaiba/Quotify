import logging
import operator
import re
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

logger = logging.getLogger(__name__)

MAX_TURNS = 8

_CONFIDENCE_RE = re.compile(r"\n?CONFIDENCE:\s*(\d{1,3})\s*$")


def _extract_confidence(text: str) -> tuple[str, int | None]:
    """Pulls the trailing "CONFIDENCE: <0-100>" line the system prompt asks
    for off the agent's reply. Missing or out-of-range → (text, None) —
    callers treat that as "not confident", never as "somehow certain"."""
    match = _CONFIDENCE_RE.search(text)
    if not match:
        return text, None
    value = int(match.group(1))
    clean = _CONFIDENCE_RE.sub("", text).rstrip()
    if not (0 <= value <= 100):
        return clean, None
    return clean, value


class AgentState(TypedDict):
    history: Annotated[list[types.Content], operator.add]
    lines: Annotated[list[PriceBreakdown], operator.add]


def _function_calls(content: types.Content) -> list[types.FunctionCall]:
    return [part.function_call for part in content.parts if part.function_call]


def user_message(text: str) -> types.Content:
    """A single one-off turn — used when there's no conversation to load history from."""
    return types.Content(role="user", parts=[types.Part(text=text)])


def messages_to_history(messages: list[Message]) -> list[types.Content]:
    """Converts saved conversation turns into Gemini's history format. Client and
    staff messages are both a human talking to the model, so both map to "user"."""
    role = {Sender.client: "user", Sender.staff: "user", Sender.agent: "model"}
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
    return {"history": [response.candidates[0].content]}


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
        final_state = await COMPILED_GRAPH.ainvoke(initial_state, config=config)
    except GraphRecursionError as err:
        raise AgentTurnLimitExceeded() from err

    lines = final_state["lines"]
    status = "quote_ready" if lines else "needs_info"
    raw_text = final_state["history"][-1].parts[0].text
    message_text, confidence = _extract_confidence(raw_text)
    return AgentReply(status=status, message=message_text, lines=lines, confidence=confidence)
