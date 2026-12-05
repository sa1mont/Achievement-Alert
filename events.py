"""Shared event delivery service for WebSocket and HTTP integrations."""

import asyncio
from typing import Literal

from fastapi import WebSocket, WebSocketDisconnect
from pydantic import BaseModel, ConfigDict, Field

from history import record_achievement


class AchievementData(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid",
    )

    title: str = Field(min_length=1, max_length=80)
    description: str = Field(max_length=160)
    icon: str = Field(min_length=1, max_length=24)
    rarity: Literal["common", "rare", "epic", "legendary"]
    reward: int = Field(ge=0, le=100000, strict=True)


DEFAULT_ACHIEVEMENTS = {
    "first_commit": {
        "title": "Первый коммит",
        "description": "Начать разработку проекта",
        "icon": "🏅",
        "rarity": "common",
        "reward": 50,
    },
    "bug_hunter": {
        "title": "Охотник за багами",
        "description": "Исправить сложную ошибку",
        "icon": "🎯",
        "rarity": "rare",
        "reward": 150,
    },
    "creator": {
        "title": "Создатель",
        "description": "Завершить собственный проект",
        "icon": "💎",
        "rarity": "epic",
        "reward": 500,
    },
    "master": {
        "title": "Мастер своего дела",
        "description": "Достичь великой цели",
        "icon": "👑",
        "rarity": "legendary",
        "reward": 1000,
    },
}

DEFAULT_WIDGET_SETTINGS = {
    "volume": 50,
    "duration": 4,
    "particles": 100,
    "position": "top-right",
    "theme": "default",
}


def resolve_achievement(
    achievement_id: str,
    achievement: AchievementData | None = None,
) -> dict | None:
    """Use a validated custom payload, otherwise resolve a built-in ID."""
    if achievement is not None:
        return achievement.model_dump()

    return DEFAULT_ACHIEVEMENTS.get(achievement_id)


class EventService:
    """Single-process registry of active sockets and current settings."""

    def __init__(self):
        self.overlays: set[WebSocket] = set()
        self.controllers: set[WebSocket] = set()
        self.latest_settings: dict | None = None
        self.lock = asyncio.Lock()

    async def register(self, websocket: WebSocket, role: str) -> None:
        async with self.lock:
            if role == "overlay":
                self.overlays.add(websocket)

                if self.latest_settings is not None:
                    await websocket.send_json({
                        "type": "settings",
                        "settings": self.latest_settings,
                    })
            elif role == "control":
                self.controllers.add(websocket)

    def unregister(self, websocket: WebSocket) -> None:
        self.overlays.discard(websocket)
        self.controllers.discard(websocket)

    async def _broadcast(
        self,
        clients: set[WebSocket],
        message: dict,
    ) -> int:
        notified = 0

        for client in tuple(clients):
            try:
                await client.send_json(message)
                notified += 1

            except (WebSocketDisconnect, RuntimeError, OSError):
                clients.discard(client)

        return notified

    async def update_settings(self, settings: dict) -> None:
        async with self.lock:
            self.latest_settings = dict(settings)

            await self._broadcast(
                self.overlays,
                {
                    "type": "settings",
                    "settings": self.latest_settings,
                },
            )

    async def unlock(
        self,
        achievement_id: str,
        data: dict,
        settings: dict | None = None,
    ) -> int:
        """Commit history first, then send the event to connected overlays."""
        async with self.lock:
            current_settings = dict(
                settings if settings is not None
                else (self.latest_settings or DEFAULT_WIDGET_SETTINGS)
            )

            # A database failure must not produce an unrecorded alert.
            await record_achievement(achievement_id, data)

            self.latest_settings = current_settings

            notified = await self._broadcast(
                self.overlays,
                {
                    "type": "unlock",
                    "id": achievement_id,
                    "achievement": data,
                    "settings": current_settings,
                },
            )

            # All open control panels can refresh, including for REST events.
            await self._broadcast(
                self.controllers,
                {"type": "history_updated"},
            )

            return notified

    async def send_history_error(self, websocket: WebSocket) -> None:
        async with self.lock:
            await websocket.send_json({
                "type": "history_error",
                "message": "Не удалось сохранить событие",
            })


event_service = EventService()
