"""Per-user daily quotas (cost control). Stored in PostgreSQL so it works across workers."""
from datetime import datetime, timezone

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import too_many
from app.models import UsageCounter

LABELS = {"chat": "chat messages", "activity": "practice/quiz sets", "tts": "read-aloud requests", "voice": "voice minutes"}


async def consume(db: AsyncSession, user_id, kind: str, amount: int, limit: int) -> int:
    day = datetime.now(timezone.utc).date()
    stmt = (insert(UsageCounter).values(user_id=user_id, day=day, kind=kind, amount=amount)
            .on_conflict_do_update(index_elements=["user_id", "day", "kind"],
                                   set_={"amount": UsageCounter.amount + amount})
            .returning(UsageCounter.amount))
    total = (await db.execute(stmt)).scalar_one()
    if total > limit:
        await db.rollback()
        raise too_many(f"You've reached today's limit for {LABELS.get(kind, kind)}. Please try again tomorrow.", "daily_limit")
    await db.commit()
    return total


async def used(db: AsyncSession, user_id, kind: str) -> int:
    from sqlalchemy import select
    day = datetime.now(timezone.utc).date()
    r = await db.execute(select(UsageCounter.amount).where(UsageCounter.user_id == user_id, UsageCounter.day == day, UsageCounter.kind == kind))
    return r.scalar_one_or_none() or 0


async def refund(db: AsyncSession, user_id, kind: str, amount: int = 1) -> None:
    """Give quota back when the AI call failed - users must not pay for our errors."""
    from sqlalchemy import update
    day = datetime.now(timezone.utc).date()
    await db.execute(update(UsageCounter).where(UsageCounter.user_id == user_id, UsageCounter.day == day, UsageCounter.kind == kind)
                     .values(amount=UsageCounter.amount - amount))
    await db.commit()
