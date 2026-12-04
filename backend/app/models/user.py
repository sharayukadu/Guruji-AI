import uuid
from datetime import datetime

from sqlalchemy import ARRAY, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    role: Mapped[str] = mapped_column(String(10), nullable=False)
    # Email is NOT globally unique: a student may sign up with a parent's email.
    email: Mapped[str] = mapped_column(String(254), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    nickname: Mapped[str | None] = mapped_column(String(50))
    phone: Mapped[str | None] = mapped_column(String(20))
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    consent_accepted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consent_version: Mapped[str] = mapped_column(String(30), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    student: Mapped["StudentProfile | None"] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan", lazy="joined")
    teacher: Mapped["TeacherProfile | None"] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan", lazy="joined")
    settings: Mapped["UserSettings"] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan", lazy="joined")

    __table_args__ = (
        # Prevent accidental exact duplicates; siblings can still share one parent email.
        Index("uq_user_email_role_name", func.lower(email), role, func.lower(name), unique=True),
    )


class StudentProfile(Base):
    __tablename__ = "student_profiles"
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    board: Mapped[str] = mapped_column(String(40), nullable=False)
    class_level: Mapped[int] = mapped_column(Integer, nullable=False)
    medium: Mapped[str] = mapped_column(String(30), nullable=False)
    preferred_subjects: Mapped[list[str]] = mapped_column(ARRAY(String(60)), nullable=False, default=list)
    learning_preferences: Mapped[str | None] = mapped_column(Text)
    user: Mapped[User] = relationship(back_populates="student")


class TeacherProfile(Base):
    __tablename__ = "teacher_profiles"
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    board: Mapped[str] = mapped_column(String(40), nullable=False)
    teaching_classes: Mapped[list[int]] = mapped_column(ARRAY(Integer), nullable=False, default=list)
    user: Mapped[User] = relationship(back_populates="teacher")


class UserSettings(Base):
    __tablename__ = "user_settings"
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    response_language: Mapped[str] = mapped_column(String(2), nullable=False, default="en")
    voice_en: Mapped[str] = mapped_column(String(30), nullable=False, default="en_aria")
    voice_hi: Mapped[str] = mapped_column(String(30), nullable=False, default="hi_meera")
    voice_mr: Mapped[str] = mapped_column(String(30), nullable=False, default="mr_gauri")
    speaking_speed: Mapped[float] = mapped_column(nullable=False, default=1.0)
    theme: Mapped[str] = mapped_column(String(10), nullable=False, default="light")
    user: Mapped[User] = relationship(back_populates="settings")


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    family_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
