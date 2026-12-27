from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.users import current_active_business
from app.db.session import get_session
from app.models.business import Business
from app.schemas.summary import SummaryOut
from app.services.summary import get_summary

router = APIRouter()


@router.get("", response_model=SummaryOut)
async def get_summary_endpoint(
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> SummaryOut:
    return await get_summary(session, business.id)
