from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


class AchievementHistory(Base):
    __tablename__ = "achievement_history"

    __table_args__ = (
        CheckConstraint(
            "rarity IN ('common', 'rare', 'epic', 'legendary')",
            name="ck_history_rarity"
        ),
        CheckConstraint(
            "reward >= 0 AND reward <= 100000",
            name="ck_history_reward"
        ),
    )

    id: Mapped[int] = mapped_column(
        BigInteger,
        primary_key=True
    )

    achievement_id: Mapped[str] = mapped_column(
        String(100),
        index=True
    )

    title: Mapped[str] = mapped_column(String(80))

    description: Mapped[str] = mapped_column(String(160))

    icon: Mapped[str] = mapped_column(String(24))

    rarity: Mapped[str] = mapped_column(
        String(16),
        index=True
    )

    reward: Mapped[int] = mapped_column(Integer)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )