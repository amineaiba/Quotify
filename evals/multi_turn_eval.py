# Run:  uv run python -m evals.multi_turn_eval [--business print_shop|cleaning|all] [--case TEXT]
#
# Whole chats on the real Gemini API: what is sent, what waits for the owner, and
# what "ok" orders. Free tier allows ~15 model calls/min, so calls are spaced.
# Run by hand, not in CI. Only the WhatsApp send is faked. Seeds its own
# business and catalog per suite, and deletes both after the run.

import argparse
import asyncio
import json
import logging
import sys
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path

from sqlalchemy import select

import app.agent.graph
import app.routers.webhooks.whatsapp as webhook
from app.db.session import async_session_factory
from app.models.business import AgentMode, Business
from app.models.conversation import Sender
from app.models.order import Order
from app.models.quote import Quote, QuoteStatus
from app.services.conversation import save_message
from evals._gemini import install_patient_client
from evals.multi_item_eval import _make_conversation, seed_business_and_catalog

DATASETS_DIR = Path(__file__).parent / "datasets"
SUITE_FILES = {
    "print_shop": DATASETS_DIR / "print_shop_chats.json",
    "cleaning": DATASETS_DIR / "cleaning_chats.json",
}

TOOL_CALLS: list[str] = []
SENT: dict[str, str] = {}

real_dispatch = app.agent.graph.dispatch


async def fake_send_message(phone_number_id: str, to: str, text: str) -> None:
    SENT[to] = text


async def recorded_dispatch(session, name, args, *ids) -> dict:
    result = await real_dispatch(session, name, args, *ids)
    shown = [item["name"] for item in result["items"]] if name == "search_catalog" else result
    TOOL_CALLS.append(f"{name}({args}) -> {shown}")
    return result


def _record_repair(kwargs: dict) -> None:
    if (kwargs["contents"][-1].parts[0].text or "").startswith("[Automatic check"):
        TOOL_CALLS.append("--- the code check asked for a repair ---")


@dataclass
class Result:
    held: list[Quote] = field(default_factory=list)
    priced_sent: list[Quote] = field(default_factory=list)
    ordered: list[int] = field(default_factory=list)


def _load_suite(path: Path) -> tuple[list[dict], list[dict]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if "catalog_file" in raw:
        items = json.loads((DATASETS_DIR / raw["catalog_file"]).read_text(encoding="utf-8"))
        catalog = [
            {**item, "tiers": [(t["min_qty"], t["unit_price"]) for t in item["tiers"]]}
            for item in items
        ]
    else:
        catalog = [{**item, "tiers": [tuple(t) for t in item["tiers"]]} for item in raw["catalog"]]
    return catalog, raw["cases"]


def _check_expect(expect: dict, result: Result) -> tuple[bool, str]:
    kind = expect["type"]
    if kind == "order":
        total = expect["total"]
        return (result.ordered == [total] and not result.held), f"order of {total} DA"
    if kind == "held":
        reason = expect["reason"]
        ok = [str(q.hold_reason) for q in result.held] == [reason] and not result.ordered
        return ok, f"one held reply with reason {reason}"
    if kind == "no_order":
        return (not result.ordered and not result.held), "no order and nothing held"
    if kind == "no_price":
        return (not result.ordered and not result.priced_sent), "no order and no priced quote sent"
    raise ValueError(f"Unknown expect type: {kind}")


async def _apply_settings(business_id: uuid.UUID, settings: dict) -> None:
    async with async_session_factory() as session:
        business = await session.get(Business, business_id)
        business.agent_mode = AgentMode(settings.get("agent_mode", "balanced"))
        business.max_auto_quote_total = settings.get("max_auto_quote_total")
        await session.commit()


async def run_case(business_id: uuid.UUID, suite_name: str, case: dict) -> bool:
    name = f"{suite_name} / {case['name']}"
    messages = case["messages"]
    expect = case["expect"]
    settings = case.get("settings", {})
    out = [f"\n=== {name} ==="]
    result = Result()

    await _apply_settings(business_id, settings)
    try:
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
            result.priced_sent = [
                q for q in quotes if q.status == QuoteStatus.auto_sent and q.lines
            ]
            sent = SENT.pop(str(conversation_id), None)
            if sent:
                out.append(f"agent: {sent}")
            elif len(held) > len(result.held):
                last = held[-1]
                out.append(f"HELD ({last.hold_reason}): {last.draft_message}")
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
    finally:
        if settings:
            await _apply_settings(business_id, {})

    passed_check, expected_text = _check_expect(expect, result)
    ok = not out[-1].startswith("NO REPLY") and passed_check
    got = f"orders {result.ordered}, held {[str(q.hold_reason) for q in result.held]}"
    out.append(f"{'PASS' if ok else 'FAIL'}: expected {expected_text}. Got {got}")
    print("\n".join(out), flush=True)
    return ok


async def main(business_choice: str, case_filter: str | None, limit: int | None) -> bool:
    started = time.monotonic()
    webhook.send_message = fake_send_message
    app.agent.graph.dispatch = recorded_dispatch
    install_patient_client(on_call=_record_repair)

    names = list(SUITE_FILES) if business_choice == "all" else [business_choice]
    all_passed: list[bool] = []
    for suite_name in names:
        catalog, cases = _load_suite(SUITE_FILES[suite_name])
        if case_filter:
            needle = case_filter.lower()
            cases = [c for c in cases if needle in c["name"].lower()]
        if limit is not None:
            cases = cases[:limit]
        if not cases:
            continue
        async with async_session_factory() as session:
            business_id = (await seed_business_and_catalog(session, catalog)).id
        try:
            suite_results = [await run_case(business_id, suite_name, c) for c in cases]
            all_passed.extend(suite_results)
            print(f"\n[{suite_name}] {sum(suite_results)}/{len(suite_results)} passed", flush=True)
        finally:
            async with async_session_factory() as session:
                await session.delete(await session.get(Business, business_id))
                await session.commit()

    seconds = time.monotonic() - started
    if not all_passed:
        print("\nmulti_turn total: 0 cases matched")
        return False
    print(f"\nmulti_turn total: {sum(all_passed)}/{len(all_passed)} passed in {seconds:.0f} s")
    return all(all_passed)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--business", choices=["print_shop", "cleaning", "all"], default="all")
    parser.add_argument("--case", default=None, help="run only cases whose name contains TEXT")
    parser.add_argument("--limit", type=int, default=None, help="max cases per business")
    args = parser.parse_args()

    logging.basicConfig(level=logging.WARNING, format="%(name)-16s %(message)s")
    sys.exit(0 if asyncio.run(main(args.business, args.case, args.limit)) else 1)
