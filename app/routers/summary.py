from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.users import current_active_business
from app.db.session import get_session
from app.models.business import Business
from app.schemas.summary import ChangesOut, SummaryOut
from app.services.summary import get_changes, get_summary

router = APIRouter()


@router.get("", response_model=SummaryOut)
async def get_summary_endpoint(
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> SummaryOut:
    return await get_summary(session, business.id)


@router.get("/changes", response_model=ChangesOut)
async def get_changes_endpoint(
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> ChangesOut:
    """Polled by the open dashboard to know what to fetch again."""
    return await get_changes(session, business.id)
