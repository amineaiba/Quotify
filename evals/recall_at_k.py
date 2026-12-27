# Run:  docker compose exec api python evals/recall_at_k.py  [-v]
#
# Costs real Gemini embedding calls, run by hand, not in CI. Seeds its own
# throwaway business with the print-shop catalog, cleans it up after the run.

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

DATASET_PATH = Path(__file__).parent / "datasets" / "messages.json"
CATALOG_PATH = Path(__file__).parent.parent / "data" / "catalog.json"

MESSAGES = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
SCORABLE = [m for m in MESSAGES if m["gold"] is not None]  # gold=None has no answer to score
CATALOG = [
    {**item, "tiers": [(t["min_qty"], t["unit_price"]) for t in item["tiers"]]}
    for item in json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
]


async def recall_at_k(session: AsyncSession, business: Business, k: int) -> float:
    hits = 0
    for m in SCORABLE:
        top = [item.name for item in await search_catalog(session, business.id, m["text"], k)]
        hit = m["gold"] in top
        hits += 1 if hit else 0
        mark = "HIT " if hit else "MISS"
        logger.debug("%s wanted %s, got %s   %s", mark, m["gold"], top, m["text"][:52])
    score = hits / len(SCORABLE)
    logger.info("recall@%d = %.2f   (%d/%d)", k, score, hits, len(SCORABLE))
    return score


async def main() -> None:
    async with async_session_factory() as session:
        business = await seed_business_and_catalog(session, CATALOG)
        try:
            for k in (1, 3):
                await recall_at_k(session, business, k)
        finally:
            business = await session.get(Business, business.id)
            await session.delete(business)
            await session.commit()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("-v", "--verbose", action="store_true", help="show per-message hit/miss")
    args = parser.parse_args()

    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, format="%(message)s")
    for noisy in ("httpx", "httpcore", "google_genai", "urllib3"):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    asyncio.run(main())
