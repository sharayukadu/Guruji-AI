import re
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.catalog import BOARDS, LANGUAGES, MEDIUMS

Role = Literal["student", "teacher", "parent"]
_PHONE = re.compile(r"^\+?[0-9][0-9 \-]{6,18}$")


def _clean(v: str | None) -> str | None:
    if v is None:
        return None
    v = " ".join(v.split())
    return v or None


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ProfileFields(_Strict):
    """Role-specific fields shared by signup (required) and profile edit (optional)."""
    board: str | None = None
    class_level: int | None = Field(default=None, ge=1, le=12)
    medium: str | None = None
    preferred_subjects: list[str] | None = Field(default=None, max_length=15)
    learning_preferences: str | None = Field(default=None, max_length=500)
    teaching_classes: list[int] | None = Field(default=None, max_length=12)

    @field_validator("board")
    @classmethod
    def _board(cls, v):
        if v is not None and v not in BOARDS:
            raise ValueError(f"board must be one of: {', '.join(BOARDS)}")
        return v

    @field_validator("medium")
    @classmethod
    def _medium(cls, v):
        if v is not None and v not in MEDIUMS:
            raise ValueError(f"medium must be one of: {', '.join(MEDIUMS)}")
        return v

    @field_validator("preferred_subjects")
    @classmethod
    def _subjects(cls, v):
        if v is None:
            return v
        out = [s for s in (_clean(x) for x in v) if s]
        if any(len(s) > 60 for s in out):
            raise ValueError("Each preferred subject must be 60 characters or fewer.")
        return list(dict.fromkeys(out))

    @field_validator("learning_preferences")
    @classmethod
    def _lp(cls, v):
        return _clean(v)

    @field_validator("teaching_classes")
    @classmethod
    def _tc(cls, v):
        if v is None:
            return v
        if any(not 1 <= c <= 12 for c in v):
            raise ValueError("Teaching classes must be between 1 and 12.")
        return sorted(set(v))


class SignupRequest(ProfileFields):
    role: Role
    name: str = Field(min_length=1, max_length=100)
    nickname: str | None = Field(default=None, max_length=50)
    email: EmailStr
    phone: str | None = None
    password: str = Field(min_length=8, max_length=128)
    response_language: Literal["en", "hi", "mr"] | None = None
    consent_accepted: bool

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        v = _clean(v)
        if not v:
            raise ValueError("Please enter your name.")
        return v

    @field_validator("nickname")
    @classmethod
    def _nick(cls, v):
        return _clean(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        v = _clean(v)
        if v and not _PHONE.match(v):
            raise ValueError("Please enter a valid phone number.")
        return v

    @field_validator("password")
    @classmethod
    def _pw(cls, v):
        if not (re.search(r"[A-Za-z]", v) and re.search(r"[0-9]", v)):
            raise ValueError("Password must contain at least one letter and one number.")
        return v

    @field_validator("consent_accepted")
    @classmethod
    def _consent(cls, v):
        if v is not True:
            raise ValueError("You must accept the privacy notice to create an account.")
        return v

    @model_validator(mode="after")
    def _role_fields(self):
        r = self.role
        if r == "student":
            missing = [f for f in ("board", "class_level", "medium") if getattr(self, f) is None]
            if missing:
                raise ValueError(f"Students must provide: {', '.join(missing)}.")
            if self.teaching_classes is not None:
                raise ValueError("teaching_classes is only for teachers.")
        elif r == "teacher":
            if self.board is None:
                raise ValueError("Teachers must select a board.")
            bad = [f for f in ("class_level", "medium", "preferred_subjects", "learning_preferences") if getattr(self, f) is not None]
            if bad:
                raise ValueError(f"Not applicable to teachers: {', '.join(bad)}.")
        else:  # parent
            bad = [f for f in ProfileFields.model_fields if getattr(self, f) is not None]
            if bad:
                raise ValueError("Parent accounts only need name, email and optional phone.")
        return self



class LoginRequest(_Strict):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    role: Role
    account_id: uuid.UUID | None = None  # only needed if several accounts share an email+password


class StudentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    board: str
    class_level: int
    medium: str
    preferred_subjects: list[str]
    learning_preferences: str | None


class TeacherOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    board: str
    teaching_classes: list[int]


class UserOut(BaseModel):
    id: uuid.UUID
    role: Role
    avatar: Role  # which built-in illustration the frontend must show (always == role)
    name: str
    nickname: str | None
    email: str
    phone: str | None
    student: StudentOut | None = None
    teacher: TeacherOut | None = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class ProfileUpdate(ProfileFields):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    nickname: str | None = Field(default=None, max_length=50)
    email: EmailStr | None = None
    phone: str | None = None

    @field_validator("name", "nickname")
    @classmethod
    def _names(cls, v):
        return _clean(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        v = _clean(v)
        if v and not _PHONE.match(v):
            raise ValueError("Please enter a valid phone number.")
        return v


class PasswordChange(_Strict):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _pw(cls, v):
        if not (re.search(r"[A-Za-z]", v) and re.search(r"[0-9]", v)):
            raise ValueError("Password must contain at least one letter and one number.")
        return v


class AccountDelete(_Strict):
    password: str


class SettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    response_language: str
    voice_en: str
    voice_hi: str
    voice_mr: str
    speaking_speed: float
    theme: str


class SettingsUpdate(_Strict):
    response_language: Literal["en", "hi", "mr"] | None = None
    voice_en: str | None = None
    voice_hi: str | None = None
    voice_mr: str | None = None
    speaking_speed: float | None = Field(default=None, ge=0.7, le=1.3)
    theme: Literal["light", "dark"] | None = None
