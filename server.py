import asyncio
import json
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, ValidationError

app = FastAPI(title="Achievement Alert")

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

                event["id"] = achievement_id

                if "achievement" in message:
                    try:
                        achievement = AchievementData.model_validate(
                            message["achievement"]
                        )

                        event["achievement"] = achievement.model_dump()

                    except ValidationError:
                        print("Invalid achievement payload")
                        continue

            async with state_lock:
                latest_settings = settings
                await broadcast(event)

    except WebSocketDisconnect:
        pass

    finally:
        overlays.discard(websocket)


app.mount(
    "/",
    StaticFiles(directory=WEB_DIR, html=True),
    name="web"
)