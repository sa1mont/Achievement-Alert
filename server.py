import asyncio
import json
import logging
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy.exc import SQLAlchemyError

from history import get_history, record_achievement

logger = logging.getLogger(__name__)

app = FastAPI(title="Achievement Alert")

DEFAULT_ACHIEVEMENTS = {
    "first_commit": {
        "title": "Первый коммит",
        "description": "Начать разработку проекта",
        "icon": "🏅",
        "rarity": "common",
        "reward": 50
    },

    "bug_hunter": {
        "title": "Охотник за багами",
        "description": "Исправить сложную ошибку",
        "icon": "🎯",
        "rarity": "rare",
        "reward": 150
    },

    "creator": {
        "title": "Создатель",
        "description": "Завершить собственный проект",
        "icon": "💎",
        "rarity": "epic",
        "reward": 500
    },

    "master": {
        "title": "Мастер своего дела",
        "description": "Достичь великой цели",
        "icon": "👑",
        "rarity": "legendary",
        "reward": 1000
    }
}

WEB_DIR = Path(__file__).resolve().parent / "web"

overlays: set[WebSocket] = set()

latest_settings: dict | None = None

state_lock = asyncio.Lock()

allowed_origins = {
    "http://127.0.0.1:8000",
    "http://localhost:8000"
}


async def broadcast(message: dict):
    for client in tuple(overlays):
        try:
            await client.send_json(message)

        except (WebSocketDisconnect, RuntimeError, OSError):
            overlays.discard(client)
            

class AchievementData(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    title: str = Field(min_length=1, max_length=80)
    description: str = Field(max_length=160)
    icon: str = Field(min_length=1, max_length=24)

    rarity: Literal[
        "common",
        "rare",
        "epic",
        "legendary"
    ]

    reward: int = Field(ge=0, le=100000, strict=True)


@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    role: str = ""
):
    global latest_settings

    if (
        role not in {"control", "overlay"}
        or websocket.headers.get("origin") not in allowed_origins
    ):
        await websocket.close(code=1008)
        return

    await websocket.accept()

    try:
        if role == "overlay":
            async with state_lock:
                overlays.add(websocket)

                if latest_settings is not None:
                    await websocket.send_json({
                        "type": "settings",
                        "settings": latest_settings
                    })

        while True:
            try:
                message = json.loads(
                    await websocket.receive_text()
                )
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

            event = {
                "type": event_type,
                "settings": settings
            }

            if event_type == "unlock":
                achievement_id = message.get("id")

                if (
                    not isinstance(achievement_id, str)
                    or not 1 <= len(achievement_id) <= 100
                ):
                    continue

                if "achievement" in message:
                    try:
                        achievement = AchievementData.model_validate(
                            message["achievement"]
                        )

                        data = achievement.model_dump()

                    except ValidationError:
                        continue

                else:
                    data = DEFAULT_ACHIEVEMENTS.get(achievement_id)

                    if data is None:
                        continue

                event["id"] = achievement_id
                event["achievement"] = data

            async with state_lock:
                if event_type == "unlock":
                    try:
                        await record_achievement(
                            event["id"],
                            event["achievement"]
                        )

                    except SQLAlchemyError:
                        logger.exception("Failed to record achievement")

                        await websocket.send_json({
                            "type": "history_error",
                            "message": "Не удалось сохранить событие"
                        })

                        continue

                latest_settings = settings

                await broadcast(event)

            if event_type == "unlock":
                await websocket.send_json({
                    "type": "history_updated"
                })

    except WebSocketDisconnect:
        pass

    finally:
        overlays.discard(websocket)


@app.get("/api/history")
async def history_endpoint(
    rarity: Literal[
        "common",
        "rare",
        "epic",
        "legendary"
    ] | None = None,

    limit: int = Query(
        default=100,
        ge=1,
        le=500
    )
):
    return await get_history(rarity, limit)


app.mount(
    "/",
    StaticFiles(directory=WEB_DIR, html=True),
    name="web"
)