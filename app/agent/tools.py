import uuid

from google.genai import types
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    BelowMinimumQuantity,
    EarlierQuoteLeftOut,
    ItemNotFound,
    NoConfirmableQuote,
    OrderAlreadyExists,
)
from app.models.quote import Quote
from app.schemas.catalog import CatalogItemOut
from app.services.catalog import search_catalog
from app.services.orders import confirm_order
from app.services.pricing import calc_price

# describing the tools :
TOOLS = types.Tool(
    function_declarations=[
        types.FunctionDeclaration(
            name="search_catalog",
            description="Find catalog items closest in meaning to a client's message.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "message": {"type": "string"},
                    "k": {"type": "integer"},
                },
                "required": ["message"],
            },
        ),
        types.FunctionDeclaration(
            name="calc_price",
            description="Price a specific catalog item at a given quantity.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "item_id": {"type": "string", "format": "uuid"},
                    "quantity": {"type": "integer"},
                },
                "required": ["item_id", "quantity"],
            },
        ),
        types.FunctionDeclaration(
            name="confirm_order",
            description=(
                "Create an order from the conversation's most recently sent quote. "
                "Call this only when the client has clearly confirmed they want to go "
                "ahead with that quote — not for a new request."
            ),
            parameters_json_schema={"type": "object", "properties": {}},
        ),
        types.FunctionDeclaration(
            name="ask_owner",
            description=(
                "Hand a question about the business to its owner: discount, delivery, "
                "deadline, payment, or any rule or fact that is not in the catalog. "
                "The owner reads your reply before the client gets it."
            ),
            parameters_json_schema={
                "type": "object",
                "properties": {"question": {"type": "string"}},
                "required": ["question"],
            },
        ),
    ]
)


def _as_int(value: object) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return None


async def dispatch(
    session: AsyncSession,
    name: str,
    args: dict | None,
    conversation_id: uuid.UUID | None = None,
    business_id: uuid.UUID | None = None,
) -> dict:
    args = args or {}
    try:
        if name == "search_catalog":
            message = args.get("message")
            if not isinstance(message, str) or not message.strip():
                return {"error": "InvalidArgs"}
            raw_k = args.get("k")
            if raw_k is None:
                k = 3
            else:
                parsed_k = _as_int(raw_k)
                if parsed_k is None:
                    return {"error": "InvalidArgs"}
                k = max(1, min(parsed_k, 20))
            items = await search_catalog(session, business_id, message, k=k)
            return {
                "items": [CatalogItemOut.model_validate(i).model_dump(mode="json") for i in items]
            }
        if name == "calc_price":
            raw_id = args.get("item_id")
            quantity = _as_int(args.get("quantity"))
            if not isinstance(raw_id, str) or quantity is None or quantity <= 0:
                return {"error": "InvalidArgs"}
            # item_id arrives as a string — the LLM only speaks JSON.
            try:
                item_id = uuid.UUID(raw_id)
            except ValueError:
                return {"error": "ItemNotFound", "item_id": raw_id}
            return (await calc_price(session, business_id, item_id, quantity)).model_dump(
                mode="json"
            )
        if name == "confirm_order":
            if conversation_id is None:
                return {"error": "NoConfirmableQuote"}
            order = await confirm_order(session, conversation_id)
            quote = await session.get(Quote, order.quote_id)
            total = sum(line["total"] for line in quote.lines)
            return {"status": order.status.value, "total": total}
        if name == "ask_owner":
            # Nothing to do here: run_agent sees the call and the reply is held.
            return {
                "status": "The owner will answer. Tell the client in one short sentence that "
                "you are asking, without guessing the answer."
            }
        return {"error": "UnknownTool", "name": name}
    except ItemNotFound as e:
        return {"error": "ItemNotFound", "item_id": str(e.item_id)}
    except BelowMinimumQuantity as e:
        return {"error": "BelowMinimumQuantity", "min_qty": e.min_qty}
    except NoConfirmableQuote:
        return {"error": "NoConfirmableQuote"}
    except EarlierQuoteLeftOut as e:
        return {
            "error": "EarlierQuoteLeftOut",
            "items": e.items,
            "hint": "No order was created. The last quote does not include these items from the "
            "quote before it. Price again everything the client still wants, give one total, "
            "and ask them to confirm it.",
        }
    except OrderAlreadyExists:
        return {"error": "AlreadyConfirmed"}
