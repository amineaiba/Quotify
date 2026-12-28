import asyncio
import logging
import uuid

import redis.asyncio as redis
from redis.exceptions import RedisError

from app.core.config import get_settings

logger = logging.getLogger(__name__)

RATE_LIMIT_WINDOW_SECONDS = 3600

_client: redis.Redis | None = None
_client_loop: asyncio.AbstractEventLoop | None = None


def get_redis_client() -> redis.Redis:
    global _client, _client_loop
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None
    if _client is None or _client_loop is not loop:
        _client = redis.from_url(get_settings().redis_url)
        _client_loop = loop
    return _client


async def close_redis_client() -> None:
    global _client, _client_loop
    client, loop = _client, _client_loop
    _client = None
    _client_loop = None
    if client is not None and (loop is None or not loop.is_closed()):
        await client.aclose()


async def is_rate_limited(conversation_id: uuid.UUID) -> bool:
    key = f"ratelimit:conversation:{conversation_id}"
    try:
        client = get_redis_client()
        count = await client.incr(key)
        if count == 1:
            await client.expire(key, RATE_LIMIT_WINDOW_SECONDS)
        return count > get_settings().rate_limit_max_per_hour
    except RedisError:
        logger.warning("redis unreachable — rate limiting disabled for this check", exc_info=True)
        return False
