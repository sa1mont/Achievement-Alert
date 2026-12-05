from sqlalchemy import func, select

from database import SessionLocal
from models import AchievementHistory


async def record_achievement(
    achievement_id: str,
    data: dict
) -> None:

    async with SessionLocal.begin() as session:
        session.add(
            AchievementHistory(
                achievement_id=achievement_id,
                **data
            )
        )

async def get_history(
    rarity: str | None = None,
    limit: int = 100
) -> dict:

    stmt = (
        select(
            AchievementHistory,

            func.count().over().label("total_count"),

            func.sum(
                AchievementHistory.reward
            ).over().label("total_xp"),

            func.count().filter(
                AchievementHistory.rarity == "legendary"
            ).over().label("legendary_count")
        )
        .order_by(AchievementHistory.id.desc())
        .limit(limit)
    )

    if rarity:
        stmt = stmt.where(
            AchievementHistory.rarity == rarity
        )

    async with SessionLocal() as session:
        result = await session.execute(stmt)
        rows = result.all()

    stats = {
        "total_count": rows[0][1] if rows else 0,
        "total_xp": rows[0][2] if rows else 0,
        "legendary_count": rows[0][3] if rows else 0
    }

    items = [
        {
            "id": item.id,
            "achievement_id": item.achievement_id,
            "title": item.title,
            "description": item.description,
            "icon": item.icon,
            "rarity": item.rarity,
            "reward": item.reward,
            "created_at": item.created_at.isoformat()
        }

        for item, *_ in rows
    ]

    return {
        "stats": stats,
        "items": items
    }