"""Local HTTP API for external achievement integrations."""

import logging
import os
import secrets
from pathlib import Path
from typing import Annotated

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Security, status
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import SQLAlchemyError

from events import (
    AchievementData,
    DEFAULT_ACHIEVEMENTS,
    event_service,
    resolve_achievement,
)


load_dotenv(Path(__file__).resolve().parent / ".env")

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Achievements"])

api_key_header = APIKeyHeader(
    name="X-API-Key",
    scheme_name="AchievementApiKey",
    auto_error=False,
)


def require_api_key(
    provided: Annotated[str | None, Security(api_key_header)],
) -> None:
    expected = os.getenv("ACHIEVEMENT_API_KEY")

    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Achievement API key is not configured",
        )

    if not provided or not secrets.compare_digest(
        provided.encode("utf-8"),
        expected.encode("utf-8"),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing API key",
        )


class UnlockRequest(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid",
    )

    id: str = Field(min_length=1, max_length=100)
    achievement: AchievementData | None = None


class UnlockResponse(BaseModel):
    status: str = "accepted"
    id: str
    overlays_notified: int


@router.get("/achievements/defaults")
def list_default_achievements():
    return {
        "items": [
            {"id": achievement_id, **achievement}
            for achievement_id, achievement
            in DEFAULT_ACHIEVEMENTS.items()
        ]
    }


@router.post(
    "/achievements/unlock",
    response_model=UnlockResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(require_api_key)],
)
async def unlock_achievement(request: UnlockRequest):
    data = resolve_achievement(request.id, request.achievement)

    if data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unknown achievement ID; provide a custom achievement payload",
        )

    try:
        notified = await event_service.unlock(request.id, data)

    except SQLAlchemyError as error:
        logger.exception("Failed to persist REST achievement event")

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save achievement event",
        ) from error

    return UnlockResponse(
        id=request.id,
        overlays_notified=notified,
    )
