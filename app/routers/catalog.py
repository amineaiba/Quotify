import uuid

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, status
from google.genai.errors import APIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.users import current_active_business
from app.core.exceptions import BadImportFile
from app.db.session import get_session
from app.models.business import Business
from app.schemas.catalog import (
    CatalogItemDetail,
    CatalogItemOut,
    CatalogItemWrite,
    ImportPreview,
    ImportResult,
    SearchRequest,
)
from app.services.catalog import (
    create_item,
    delete_item,
    get_item,
    list_items,
    search_catalog,
    update_item,
)
from app.services.catalog_csv import MAX_BYTES, compare_csv, export_csv, import_csv

router = APIRouter()


@router.post("/search", response_model=list[CatalogItemOut])
async def search(
    body: SearchRequest,
    session: AsyncSession = Depends(get_session),
    business: Business = Depends(current_active_business),
) -> list[CatalogItemOut]:
    items = await search_catalog(session, business.id, body.message, body.k)
    return [CatalogItemOut.model_validate(item) for item in items]


@router.get("/items", response_model=list[CatalogItemDetail])
async def list_catalog_items(
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> list[CatalogItemDetail]:
    items = await list_items(session, business.id)
    return [CatalogItemDetail.model_validate(item) for item in items]


@router.get("/items/{item_id}", response_model=CatalogItemDetail)
async def get_catalog_item(
    item_id: uuid.UUID,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> CatalogItemDetail:
    item = await get_item(session, business.id, item_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return CatalogItemDetail.model_validate(item)


@router.post("/items", response_model=CatalogItemDetail, status_code=status.HTTP_201_CREATED)
async def create_catalog_item(
    body: CatalogItemWrite,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> CatalogItemDetail:
    item = await create_item(session, business.id, body)
    return CatalogItemDetail.model_validate(item)


@router.put("/items/{item_id}", response_model=CatalogItemDetail)
async def update_catalog_item(
    item_id: uuid.UUID,
    body: CatalogItemWrite,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> CatalogItemDetail:
    item = await update_item(session, business.id, item_id, body)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return CatalogItemDetail.model_validate(item)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_catalog_item(
    item_id: uuid.UUID,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> None:
    deleted = await delete_item(session, business.id, item_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)


@router.get("/export")
async def export_catalog(
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> Response:
    return Response(
        await export_csv(session, business.id),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="prices.csv"'},
    )


@router.post("/import/preview", response_model=ImportPreview)
async def preview_import(
    file: UploadFile,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> ImportPreview:
    try:
        preview, _ = await compare_csv(session, business.id, await file.read(MAX_BYTES + 1))
    except BadImportFile as error:
        raise HTTPException(422, error.code) from error
    return preview


@router.post("/import", response_model=ImportResult)
async def save_import(
    file: UploadFile,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> ImportResult:
    try:
        return await import_csv(session, business.id, await file.read(MAX_BYTES + 1))
    except BadImportFile as error:
        raise HTTPException(422, error.code) from error
    except (APIError, httpx.HTTPError) as error:
        raise HTTPException(503, "embedding_failed") from error
