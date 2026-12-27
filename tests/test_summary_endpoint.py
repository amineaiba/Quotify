from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.models.business import Business
from app.models.conversation import Channel
from app.models.order import OrderStatus
from app.models.quote import QuoteStatus
from app.schemas.pricing import PriceBreakdown
from app.services.conversation import get_or_create_client, get_or_create_conversation
from app.services.orders import confirm_order
from app.services.quotes import approve_quote, save_quote
from tests.conftest import register_and_login

URL = "/api/v1/summary"
_LINE = PriceBreakdown(
    item_id="11111111-1111-1111-1111-111111111111", name="Flyer A5", unit="flyer",
    quantity=500, unit_price=19, applied_min_qty=500, total=9500,
)


async def _business(client, session, email):
    headers = {"Authorization": f"Bearer {await register_and_login(client, email)}"}
    business = (await session.execute(select(Business).where(Business.email == email))).scalar_one()
    cl = await get_or_create_client(session, business.id, "+213555000000")
    conv = await get_or_create_conversation(session, business.id, cl.id, Channel.whatsapp)
    return headers, conv


async def test_summary_requires_auth(client, session):
    assert (await client.get(URL)).status_code == 401


async def test_summary_counts_today_in_algiers_for_one_business(client, session):
    headers, conv = await _business(client, session, "a@atelier.dz")
    other_headers, _ = await _business(client, session, "b@atelier.dz")
    midnight = datetime.now(ZoneInfo("Africa/Algiers")).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    yesterday = midnight - timedelta(seconds=1)

    old = await save_quote(session, conv.id, "old", 95, [_LINE], QuoteStatus.auto_sent)
    old.created_at = yesterday
    held_yesterday = await save_quote(session, conv.id, "late", 40, [_LINE], QuoteStatus.pending)
    held_yesterday.created_at = yesterday
    await session.commit()
    await approve_quote(session, held_yesterday, "9500 DA")
    await save_quote(session, conv.id, "sent", 95, [_LINE], QuoteStatus.auto_sent)
    await save_quote(session, conv.id, "no price", 95, [], QuoteStatus.auto_sent)
    await save_quote(session, conv.id, "held", 40, [], QuoteStatus.pending)
    await confirm_order(session, conv.id)

    response = await client.get(URL, headers=headers)
    other = await client.get(URL, headers=other_headers)

    assert response.json() == {
        "held_count": 1,
        "quotes_sent_today": 2,
        "orders_confirmed_today": 1,
    }
    assert other.json() == {
        "held_count": 0,
        "quotes_sent_today": 0,
        "orders_confirmed_today": 0,
    }


async def test_orders_today_counts_done_but_not_cancelled(client, session):
    headers, conv = await _business(client, session, "c@atelier.dz")
    await save_quote(session, conv.id, "sent", 95, [_LINE], QuoteStatus.auto_sent)
    order = await confirm_order(session, conv.id)

    async def counted(status):
        order.status = status
        await session.commit()
        return (await client.get(URL, headers=headers)).json()["orders_confirmed_today"]

    assert await counted(OrderStatus.done) == 1
    assert await counted(OrderStatus.cancelled) == 0
