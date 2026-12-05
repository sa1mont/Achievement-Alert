"""Achievement Alert application — HTTP, WebSocket and static frontend."""

import json
import logging
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from api import router as api_router
from events import AchievementData, event_service, resolve_achievement
from history import get_history


logger = logging.getLogger(__name__)

app = FastAPI(
    title="Achievement Alert",
    version="0.14.0",
)

WEB_DIR = Path(__file__).resolve().parent / "web"

allowed_origins = {
    "http://127.0.0.1:8000",
    "http://localhost:8000",
}

app.include_router(api_router)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, role: str = ""):
    if (
        role not in {"control", "overlay"}
        or websocket.headers.get("origin") not in allowed_origins
    ):
        await websocket.close(code=1008)
        return

    await websocket.accept()

    try:
        await event_service.register(websocket, role)

        while True:
            try:
                message = json.loads(await websocket.receive_text())

            except json.JSONDecodeError:
                continue

            if role != "control" or not isinstance(message, dict):
                continue

            event_type = message.get("type")
            settings = message.get("settings")

            if (
                event_type not in ("settings", "unlock")
                or not isinstance(settings, dict)
            ):
                continue

            if event_type == "settings":
                await event_service.update_settings(settings)
                continue

            achievement_id = message.get("id")

            if (
                not isinstance(achievement_id, str)
                or not 1 <= len(achievement_id) <= 100
            ):
                continue

            payload = None

            if "achievement" in message:
                try:
                    payload = AchievementData.model_validate(
                        message["achievement"]
                    )

                except ValidationError:
                    continue

            data = resolve_achievement(achievement_id, payload)

            if data is None:
                continue

            try:
                await event_service.unlock(
                    achievement_id,
                    data,
                    settings,
                )

            except SQLAlchemyError:
                logger.exception("Failed to persist WebSocket achievement event")
                await event_service.send_history_error(websocket)

    except WebSocketDisconnect:
        pass

    finally:
        event_service.unregister(websocket)


@app.get("/api/history", tags=["History"])
async def history_endpoint(
    rarity: Literal["common", "rare", "epic", "legendary"] | None = None,
    limit: int = Query(default=100, ge=1, le=500),
):
    return await get_history(rarity, limit)


# Keep static mounting last so API and WebSocket routes remain reachable.
app.mount(
    "/",
    StaticFiles(directory=WEB_DIR, html=True),
    name="web",
)
