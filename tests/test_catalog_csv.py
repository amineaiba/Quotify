from types import SimpleNamespace

import httpx
import pytest
from sqlalchemy import select

from app.llm import embeddings
from app.models.catalog import CatalogItem
from app.services.catalog_csv import MAX_BYTES, MAX_ROWS
from tests.conftest import register_and_login
from tests.test_catalog_endpoint import fake_embed

HEADER = "name;unit;min_qty;unit_price\r\n"
FLYER = "Flyer A5;flyer;100;30\r\nFlyer A5;flyer;500;19\r\n"


@pytest.fixture
def embedded(monkeypatch):
    """Fakes the embedding API and records each batch of names."""
    batches = []

    async def record(texts, task_type):
        batches.append(texts)
        return await fake_embed(texts, task_type)

    monkeypatch.setattr("app.services.catalog.embed", fake_embed)
    monkeypatch.setattr("app.services.catalog_csv.embed", record)
    return batches


async def auth(client, email="owner@atelier.dz") -> dict:
    return {"Authorization": f"Bearer {await register_and_login(client, email)}"}


async def send(client, headers, content: str | bytes, path="/import/preview"):
    data = content.encode() if isinstance(content, str) else content
    return await client.post(
        f"/api/v1/catalog{path}", headers=headers, files={"file": ("p.csv", data, "text/csv")}
    )


async def items(client, headers) -> list[dict]:
    return (await client.get("/api/v1/catalog/items", headers=headers)).json()


def prices(item: dict) -> list[tuple[int, int]]:
    return [(t["min_qty"], t["unit_price"]) for t in item["tiers"]]


async def test_routes_require_auth(client, session):
    assert (await client.get("/api/v1/catalog/export")).status_code == 401
    for path in ("/import/preview", "/import"):
        assert (await send(client, {}, HEADER + FLYER, path)).status_code == 401


async def test_export_then_import_shows_no_change(client, session, embedded):
    headers = await auth(client)
    names = ["Bâche « été »", "لافتة 2×1", "=1+1", "-50% promo", "'@quoted", 'A;B, "C"\nD']
    for name in names:
        body = {"name": name, "unit": "m²", "tiers": [{"min_qty": 1, "unit_price": 1500}]}
        await client.post("/api/v1/catalog/items", headers=headers, json=body)

    response = await client.get("/api/v1/catalog/export", headers=headers)

    assert response.content.startswith(b"\xef\xbb\xbfname;unit;min_qty;unit_price\r\n")
    text = response.content.decode("utf-8-sig")
    assert "'=1+1;" in text and "'-50% promo;" in text and "''@quoted;" in text
    preview = (await send(client, headers, response.content)).json()
    assert preview == {"new": [], "changed": [], "unchanged": len(names), "errors": []}


@pytest.mark.parametrize(
    "content",
    [
        "name;unit;min_qty;unit_price\r\nPlâtre;m²;1;1 500\r\n".encode("utf-8-sig"),
        "name,unit,min_qty,unit_price\nPlâtre,m²,1,1\u00a0500\n".encode(),
        "Name; Unit ;MIN_QTY;unit_price\r\nPlâtre;m²;1;1\u202f500\r\n;;;\r\n".encode(),
        "unit_price;name;unit;min_qty\r\n1500;Plâtre;m²;1\r\n".encode("cp1252"),
    ],
)
async def test_reads_what_spreadsheets_write(client, session, embedded, content):
    preview = (await send(client, await auth(client), content)).json()
    assert preview["errors"] == []
    [item] = preview["new"]
    assert (item["name"], item["unit"]) == ("Plâtre", "m²")
    assert item["tiers"] == [{"min_qty": 1, "unit_price": 1500}]


async def test_preview_shows_new_changed_unchanged_and_saves_nothing(client, session, embedded):
    headers = await auth(client)
    await send(client, headers, HEADER + FLYER + "Banner;m²;1;900\r\n", "/import")

    file = HEADER + " flyer a5 ;flyer;100;35\r\nBanner;m²;1;900\r\nPoster;piece;1;400\r\n"
    preview = (await send(client, headers, file)).json()

    assert [i["name"] for i in preview["new"]] == ["Poster"]
    [change] = preview["changed"]
    assert change["name"] == "flyer a5"
    assert change["before"]["name"] == "Flyer A5"
    assert change["before"]["tiers"][0]["unit_price"] == 30
    assert preview["unchanged"] == 1
    assert len(await items(client, headers)) == 2


async def test_bad_rows_have_line_numbers_and_block_the_save(client, session, embedded):
    headers = await auth(client)
    file = HEADER + "\r\n".join(
        [
            "Good;piece;1;100",
            ";piece;1;100",
            "A;;1;100",
            "B;piece;0;100",
            "C;piece;1;12,5",
            "D;piece;1;-3",
            "E;piece;1;100",
            "E;box;2;100",
            "E;piece;1;90",
            "F;piece;1;1 5",
            "G;piece;1;3000000000",
        ]
    )

    preview = (await send(client, headers, file)).json()

    assert [(e["line"], e["code"]) for e in preview["errors"]] == [
        (3, "name_missing"),
        (4, "unit_missing"),
        (5, "bad_min_qty"),
        (6, "bad_price"),
        (7, "bad_price"),
        (9, "unit_differs"),
        (10, "same_min_qty"),
        (11, "bad_price"),
        (12, "bad_price"),
    ]
    assert [i["name"] for i in preview["new"]] == ["Good"]
    saved = await send(client, headers, file, "/import")
    assert (saved.status_code, saved.json()["detail"]) == (422, "has_errors")
    assert await items(client, headers) == []
    assert embedded == []


async def test_a_name_two_items_share_is_ambiguous(client, session, embedded):
    headers = await auth(client)
    for name in ("Flyer", "flyer "):
        body = {"name": name, "unit": "u", "tiers": [{"min_qty": 1, "unit_price": 1}]}
        await client.post("/api/v1/catalog/items", headers=headers, json=body)

    preview = (await send(client, headers, HEADER + "FLYER;u;1;2\r\n")).json()

    assert preview["errors"] == [{"line": 2, "code": "ambiguous_name"}]


async def test_import_saves_and_never_deletes(client, session, embedded):
    headers = await auth(client)
    await send(client, headers, HEADER + FLYER + "Kept;u;1;5\r\n", "/import")
    embedded.clear()

    file = HEADER + "FLYER A5;flyer;100;35\r\nPoster;piece;1;400\r\n"
    response = await send(client, headers, file, "/import")

    assert response.json() == {"added": 1, "changed": 1}
    assert embedded == [["FLYER A5", "Poster"]]  # one batch: the renamed and the new
    stored = {i["name"]: prices(i) for i in await items(client, headers)}
    assert stored == {"FLYER A5": [(100, 35)], "Kept": [(1, 5)], "Poster": [(1, 400)]}


async def test_a_price_change_needs_no_embedding(client, session, embedded):
    headers = await auth(client)
    await send(client, headers, HEADER + FLYER, "/import")
    embedded.clear()

    await send(client, headers, HEADER + "Flyer A5;flyer;100;31\r\n", "/import")

    assert embedded == []
    assert prices((await items(client, headers))[0]) == [(100, 31)]


async def test_nothing_is_saved_when_embedding_fails(client, session, embedded, monkeypatch):
    headers = await auth(client)
    await send(client, headers, HEADER + FLYER, "/import")

    async def fail(texts, task_type):
        raise httpx.ConnectError("down")

    monkeypatch.setattr("app.services.catalog_csv.embed", fail)
    file = HEADER + "Flyer A5;flyer;100;99\r\nPoster;piece;1;400\r\n"
    response = await send(client, headers, file, "/import")

    assert (response.status_code, response.json()["detail"]) == (503, "embedding_failed")
    [item] = await items(client, headers)
    assert prices(item) == [(100, 30), (500, 19)]


@pytest.mark.parametrize(
    ("content", "code"),
    [
        (b"x" * (MAX_BYTES + 1), "file_too_large"),
        (HEADER + "a;u;1;1\r\n" * (MAX_ROWS + 1), "too_many_rows"),
        ("nom;prix\r\na;1\r\n", "bad_header"),
        (HEADER, "no_rows"),
        (HEADER.encode("utf-16"), "not_csv"),
    ],
)
async def test_refused_files(client, session, content, code):
    response = await send(client, await auth(client), content)
    assert (response.status_code, response.json()["detail"]) == (422, code)


async def test_a_business_never_sees_or_changes_another(client, session, embedded):
    first = await auth(client)
    second = await auth(client, "other@atelier.dz")
    await send(client, first, HEADER + FLYER, "/import")

    export = await client.get("/api/v1/catalog/export", headers=second)
    assert "Flyer" not in export.content.decode("utf-8-sig")
    changed = HEADER + "Flyer A5;flyer;100;1\r\n"
    assert len((await send(client, second, changed)).json()["new"]) == 1
    await send(client, second, changed, "/import")

    [item] = await items(client, first)
    assert prices(item) == [(100, 30), (500, 19)]
    assert len((await session.execute(select(CatalogItem))).scalars().all()) == 2


async def test_embed_sends_at_most_a_hundred_texts_at_a_time(monkeypatch):
    sizes = []

    class Models:
        async def embed_content(self, *, contents, **_):
            sizes.append(len(contents))
            return SimpleNamespace(embeddings=[SimpleNamespace(values=[1.0])] * len(contents))

    fake = SimpleNamespace(aio=SimpleNamespace(models=Models()))
    monkeypatch.setattr(embeddings, "get_client", lambda: fake)

    assert len(await embeddings.embed(["a"] * 250, "RETRIEVAL_DOCUMENT")) == 250
    assert sizes == [100, 100, 50]


def test_csv_escape_handles_leading_whitespace_and_tabs():
    from app.services.catalog_csv import _escape, _unescape

    for risky in ("=1+1", " =1+1", "\tfoo", "\r=cmd"):
        escaped = _escape(risky)
        assert escaped.startswith("'")
        assert _unescape(escaped) == risky
