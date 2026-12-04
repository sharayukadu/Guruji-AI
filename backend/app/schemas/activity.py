import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

Difficulty = Literal["easy", "medium", "hard"]


class ActivityRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    topic: str = Field(min_length=1, max_length=200)
    difficulty: Difficulty
    num_questions: int = Field(ge=1, le=20)
    # Students: ignored (their saved class is used). Teachers/Parents: optional (decision D3).
    class_level: int | None = Field(default=None, ge=1, le=12)

    @field_validator("subject", "topic")
    @classmethod
    def _clean(cls, v):
        v = " ".join(v.split())
        if not v:
            raise ValueError("This field cannot be empty.")
        return v


class GeneratedQuestion(BaseModel):
    question: str = Field(min_length=3)
    options: list[str] = Field(min_length=4, max_length=4)
    correct_index: int = Field(ge=0, le=3)
    explanation: str = Field(min_length=1)

    @model_validator(mode="after")
    def _distinct(self):
        if len({o.strip().lower() for o in self.options}) != 4 or any(not o.strip() for o in self.options):
            raise ValueError("options must be 4 distinct non-empty strings")
        return self


class PracticeQuestion(GeneratedQuestion):
    index: int


class PublicQuestion(BaseModel):
    index: int
    question: str
    options: list[str]


class PracticeOut(BaseModel):
    id: uuid.UUID
    subject: str
    topic: str
    difficulty: Difficulty
    class_level: int | None
    questions: list[PracticeQuestion]


class QuizOut(BaseModel):
    id: uuid.UUID
    subject: str
    topic: str
    difficulty: Difficulty
    class_level: int | None
    submitted: bool = False
    questions: list[PublicQuestion]


class QuizSubmit(BaseModel):
    answers: list[int | None] = Field(max_length=20)

    @field_validator("answers")
    @classmethod
    def _range(cls, v):
        if any(a is not None and not 0 <= a <= 3 for a in v):
            raise ValueError("Each answer must be an option number 0-3, or null to skip.")
        return v


class ReviewItem(BaseModel):
    index: int
    question: str
    options: list[str]
    selected: int | None
    correct_index: int
    correct: bool
    explanation: str


class QuizResult(BaseModel):
    quiz_id: uuid.UUID
    score: int
    total: int
    percentage: float
    submitted_at: datetime
    review: list[ReviewItem]
