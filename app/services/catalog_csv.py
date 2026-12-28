"""The catalog as a CSV file: one row for each price, rows with the same name are one item."""

import csv
import io
import re
import unicodedata
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadImportFile
from app.llm.embeddings import embed
from app.models.catalog import CatalogItem, CatalogItemTier
from app.schemas.catalog import (
    CatalogItemTierIn,
    CatalogItemWrite,
    ImportChange,
    ImportItem,
    ImportPreview,
    ImportResult,
    ImportRowError,
)
from app.services.catalog import apply_write, list_items

COLUMNS = ["name", "unit", "min_qty", "unit_price"]
MAX_BYTES = 512 * 1024
MAX_ROWS = 1000
MAX_NUMBER = 2**31 - 1  # the database column
# A spreadsheet runs a cell that starts with one of these as a formula.
FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")
# "1500" or "1 500", with any kind of space.
NUMBER = re.compile(r"[0-9]+|[0-9]{1,3}(\s[0-9]{3})+")

# (item to write, the catalog item it replaces or None)
Write = tuple[CatalogItemWrite, CatalogItem | None]


def _clean(text: str) -> str:
    return unicodedata.normalize("NFC", text).strip()


def _needs_escape(cell: str) -> bool:
    return cell.lstrip("'").startswith(FORMULA_STARTS) or cell.lstrip("' \t\r\n").startswith(
        FORMULA_STARTS
    )


def _escape(cell: str) -> str:
    return f"'{cell}" if _needs_escape(cell) else cell


def _unescape(cell: str) -> str:
    """Exactly undoes `_escape`, so an exported file imports with no change."""
    escaped = cell.startswith("'") and _needs_escape(cell)
    return cell[1:] if escaped else cell


async def export_csv(session: AsyncSession, business_id: uuid.UUID) -> bytes:
    out = io.StringIO()
    # Semicolons, because that is what Excel splits on with French or Algerian settings.
    writer = csv.writer(out, delimiter=";")
    writer.writerow(COLUMNS)
    for item in await list_items(session, business_id):
        for tier in item.tiers:
            writer.writerow([_escape(item.name), _escape(item.unit), tier.min_qty, tier.unit_price])
    return out.getvalue().encode("utf-8-sig")


def _rows(data: bytes) -> list[tuple[int, list[str]]]:
    """The filled rows below the header, each with its line number, cells in COLUMNS order."""
    if len(data) > MAX_BYTES:
        raise BadImportFile("file_too_large")
    try:
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = data.decode("cp1252")
        if "\x00" in text:
            raise BadImportFile("not_csv")
        first_line = text.partition("\n")[0]
        delimiter = ";" if first_line.count(";") > first_line.count(",") else ","
        reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
        header = [cell.strip().lower() for cell in next(reader, [])]
        if not set(COLUMNS) <= set(header):
            raise BadImportFile("bad_header")
        places = [header.index(column) for column in COLUMNS]
        rows = []
        line = reader.line_num + 1
        for cells in reader:
            picked = [cells[i].strip() if i < len(cells) else "" for i in places]
            if any(picked):
                rows.append((line, picked))
            line = reader.line_num + 1
    except (UnicodeDecodeError, csv.Error) as error:
        raise BadImportFile("not_csv") from error
    if not rows:
        raise BadImportFile("no_rows")
    if len(rows) > MAX_ROWS:
        raise BadImportFile("too_many_rows")
    return rows


def _number(cell: str) -> int | None:
    if not NUMBER.fullmatch(cell):
        return None
    value = int("".join(cell.split()))
    return value if 0 < value <= MAX_NUMBER else None


def _as_import(item: CatalogItem | CatalogItemWrite) -> ImportItem:
    tiers = sorted(item.tiers, key=lambda tier: tier.min_qty)
    return ImportItem(
        name=item.name,
        unit=item.unit,
        tiers=[CatalogItemTierIn(min_qty=t.min_qty, unit_price=t.unit_price) for t in tiers],
    )


def _same(old: ImportItem, new: ImportItem) -> bool:
    return _clean(old.name) == new.name and _clean(old.unit) == new.unit and old.tiers == new.tiers


async def compare_csv(
    session: AsyncSession, business_id: uuid.UUID, data: bytes
) -> tuple[ImportPreview, list[Write]]:
    """What the file would do to this business's catalog. Saves nothing."""
    rows = _rows(data)
    existing: dict[str, list[CatalogItem]] = {}
    for item in await list_items(session, business_id):
        existing.setdefault(_clean(item.name).casefold(), []).append(item)

    errors: list[ImportRowError] = []
    found: dict[str, dict] = {}
    broken: set[str] = set()
    for line, cells in rows:
        name, unit = (_clean(_unescape(cell)) for cell in cells[:2])
        min_qty, unit_price = (_number(cell) for cell in cells[2:])
        key = name.casefold()
        entry = found.setdefault(key, {"name": name, "unit": unit, "tiers": {}}) if name else None

        if not name:
            code = "name_missing"
        elif len(existing.get(key, [])) > 1:
            code = "ambiguous_name"
        elif not unit:
            code = "unit_missing"
        elif min_qty is None:
            code = "bad_min_qty"
        elif unit_price is None:
            code = "bad_price"
        elif unit != entry["unit"]:
            code = "unit_differs"
        elif min_qty in entry["tiers"]:
            code = "same_min_qty"
        else:
            entry["tiers"][min_qty] = unit_price
            continue
        errors.append(ImportRowError(line=line, code=code))
        broken.add(key)

    preview = ImportPreview(new=[], changed=[], unchanged=0, errors=errors)
    writes: list[Write] = []
    for key, entry in found.items():
        if key in broken:
            continue
        write = CatalogItemWrite(
            name=entry["name"],
            unit=entry["unit"],
            tiers=[{"min_qty": q, "unit_price": p} for q, p in entry["tiers"].items()],
        )
        new = _as_import(write)
        current = existing.get(key, [None])[0]
        if current is None:
            preview.new.append(new)
        elif _same(before := _as_import(current), new):
            preview.unchanged += 1
            continue
        else:
            preview.changed.append(ImportChange(**new.model_dump(), before=before))
        writes.append((write, current))
    return preview, writes


async def import_csv(session: AsyncSession, business_id: uuid.UUID, data: bytes) -> ImportResult:
    """Checks the file again, then saves all of it or nothing. Never deletes an item."""
    preview, writes = await compare_csv(session, business_id, data)
    if preview.errors:
        raise BadImportFile("has_errors")

    # Every new or renamed name in one go, before anything is written.
    names = [w.name for w, old in writes if old is None or _clean(old.name) != w.name]
    embedded = await embed(names, "RETRIEVAL_DOCUMENT") if names else []
    vectors = dict(zip(names, embedded, strict=True))

    for write, item in writes:
        if item is None:
            session.add(
                CatalogItem(
                    business_id=business_id,
                    name=write.name,
                    unit=write.unit,
                    embedding=vectors[write.name],
                    tiers=[CatalogItemTier(**t.model_dump()) for t in write.tiers],
                )
            )
        else:
            if write.name in vectors:
                item.embedding = vectors[write.name]
            await apply_write(session, item, write)
    await session.commit()
    return ImportResult(added=len(preview.new), changed=len(preview.changed))
