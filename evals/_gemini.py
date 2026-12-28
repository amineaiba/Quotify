import asyncio
from collections.abc import Callable
from types import SimpleNamespace

import httpx
from google.genai import errors

import app.agent.graph

SECONDS_BETWEEN_CALLS = 4.5


def install_patient_client(on_call: Callable[[dict], None] | None = None) -> None:
    """Spaces Gemini calls for the free-tier limit and retries transient 429/500/503 errors."""
    real_client = app.agent.graph.get_client

    async def patient_generate(**kwargs):
        await asyncio.sleep(SECONDS_BETWEEN_CALLS)
        if on_call is not None:
            on_call(kwargs)
        for wait in (5, 15, 30, None):
            try:
                return await real_client().aio.models.generate_content(**kwargs)
            except errors.APIError as err:
                if wait is None or err.code not in (429, 500, 503):
                    raise
                await asyncio.sleep(wait)
            except httpx.HTTPError:
                if wait is None:
                    raise
                await asyncio.sleep(wait)

    models = SimpleNamespace(generate_content=patient_generate)
    app.agent.graph.get_client = lambda: SimpleNamespace(aio=SimpleNamespace(models=models))
