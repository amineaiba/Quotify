# Run:  uv run python -m evals.recall_at_k [--business print_shop|cleaning|all] [-v]
#
# Costs real Gemini embedding calls, run by hand, not in CI. Seeds its own
# throwaway business per catalog, cleans it up after the run.

import argparse
import asyncio
import json
import logging
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import async_session_factory
from app.models.business import Business
from app.services.catalog import search_catalog
from evals.multi_item_eval import seed_business_and_catalog

logger = logging.getLogger(__name__)

DATASETS_DIR = Path(__file__).parent / "datasets"
PRINT_CATALOG_PATH = Path(__file__).parent.parent / "data" / "catalog.json"

SUITES = {
    "print_shop": (PRINT_CATALOG_PATH, DATASETS_DIR / "messages.json"),
    "cleaning": (DATASETS_DIR / "cleaning_catalog.json", DATASETS_DIR / "cleaning_messages.json"),
}


def _load_catalog(path: Path) -> list[dict]:
    return [
        {**item, "tiers": [(t["min_qty"], t["unit_price"]) for t in item["tiers"]]}
        for item in json.loads(path.read_text(encoding="utf-8"))
    ]


async def recall_at_k(
    session: AsyncSession, business: Business, messages: list[dict], k: int, label: str
) -> float:
    scorable = [m for m in messages if m["gold"] is not None]
    hits = 0
    for m in scorable:
        top = [item.name for item in await search_catalog(session, business.id, m["text"], k)]
        hit = m["gold"] in top
        hits += 1 if hit else 0
        mark = "HIT " if hit else "MISS"
        logger.debug("%s wanted %s, got %s   %s", mark, m["gold"], top, m["text"][:52])
    score = hits / len(scorable)
    logger.info("[%s] recall@%d = %.2f   (%d/%d)", label, k, score, hits, len(scorable))
    return score


async def main(business_choice: str) -> None:
    names = list(SUITES) if business_choice == "all" else [business_choice]
    async with async_session_factory() as session:
        for name in names:
            catalog_path, messages_path = SUITES[name]
            catalog = _load_catalog(catalog_path)
            messages = json.loads(messages_path.read_text(encoding="utf-8"))
            business = await seed_business_and_catalog(session, catalog)
            try:
                for k in (1, 3):
                    await recall_at_k(session, business, messages, k, name)
            finally:
                business = await session.get(Business, business.id)
                await session.delete(business)
                await session.commit()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--business", choices=["print_shop", "cleaning", "all"], default="all")
    parser.add_argument("-v", "--verbose", action="store_true", help="show per-message hit/miss")
    args = parser.parse_args()

    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, format="%(message)s")
    for noisy in ("httpx", "httpcore", "google_genai", "urllib3"):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    asyncio.run(main(args.business))
