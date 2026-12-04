"""
GradeProfile — structured, class-aware teaching parameters.

This is the mechanism that makes Guruji answer *differently* per class,
instead of just tweaking vocabulary inline in a prompt string. Each class
level maps to a GradeProfile that the Teacher Engine turns into explicit
instructions for the LLM.
"""
from dataclasses import dataclass
from enum import Enum


class ExplanationDepth(str, Enum):
    VERY_SIMPLE = "very_simple"
    SIMPLE = "simple"
    MODERATE = "moderate"
    DETAILED = "detailed"
    ADVANCED = "advanced"


class ReasoningLevel(str, Enum):
    NONE = "none"
    BASIC = "basic"
    STEP_BY_STEP = "step_by_step"
    ANALYTICAL = "analytical"
    ADVANCED = "advanced"


@dataclass(frozen=True)
class GradeProfile:
    class_level: int
    age_range: str
    vocabulary_level: str
    explanation_depth: ExplanationDepth
    response_length: str
    example_style: str
    reasoning_level: ReasoningLevel
    allowed_complexity: str
    quiz_difficulty: str
    curriculum_level: str


# One profile per band, per the spec's Class 1-2 / 3-5 / 6-8 / 9-10 / 11-12 bands.
_BAND_TEMPLATES: dict[tuple[int, int], GradeProfile] = {
    (1, 2): GradeProfile(
        class_level=0,
        age_range="6-7",
        vocabulary_level="very_simple",
        explanation_depth=ExplanationDepth.VERY_SIMPLE,
        response_length="2-3 short sentences",
        example_style="familiar objects, simple stories",
        reasoning_level=ReasoningLevel.NONE,
        allowed_complexity="single idea at a time",
        quiz_difficulty="picture/one-word recall",
        curriculum_level="foundational",
    ),
    (3, 5): GradeProfile(
        class_level=0,
        age_range="8-10",
        vocabulary_level="simple",
        explanation_depth=ExplanationDepth.SIMPLE,
        response_length="3-5 sentences",
        example_style="everyday examples, small activities",
        reasoning_level=ReasoningLevel.BASIC,
        allowed_complexity="one concept, one example",
        quiz_difficulty="simple recall + basic why",
        curriculum_level="primary",
    ),
    (6, 8): GradeProfile(
        class_level=0,
        age_range="11-13",
        vocabulary_level="moderate",
        explanation_depth=ExplanationDepth.MODERATE,
        response_length="1-2 short paragraphs",
        example_style="real-life examples, step-by-step",
        reasoning_level=ReasoningLevel.STEP_BY_STEP,
        allowed_complexity="concept + reasoning",
        quiz_difficulty="why/how questions",
        curriculum_level="middle_school",
    ),
    (9, 10): GradeProfile(
        class_level=0,
        age_range="14-15",
        vocabulary_level="exam_oriented",
        explanation_depth=ExplanationDepth.DETAILED,
        response_length="2-3 paragraphs with definitions",
        example_style="board-exam style examples",
        reasoning_level=ReasoningLevel.ANALYTICAL,
        allowed_complexity="definitions + reasoning + examples",
        quiz_difficulty="board-exam style practice questions",
        curriculum_level="secondary",
    ),
    (11, 12): GradeProfile(
        class_level=0,
        age_range="16-18",
        vocabulary_level="subject_specific",
        explanation_depth=ExplanationDepth.ADVANCED,
        response_length="detailed, multi-paragraph where needed",
        example_style="numericals, problem-solving, exam prep",
        reasoning_level=ReasoningLevel.ADVANCED,
        allowed_complexity="full conceptual depth",
        quiz_difficulty="exam-level problem sets",
        curriculum_level="higher_secondary",
    ),
}


def get_grade_profile(class_level: int) -> GradeProfile:
    """Return the GradeProfile for a given class (1-12), stamped with the exact class_level."""
    if not 1 <= class_level <= 12:
        raise ValueError(f"class_level must be between 1 and 12, got {class_level}")

    for (low, high), template in _BAND_TEMPLATES.items():
        if low <= class_level <= high:
            # dataclasses are frozen, so build a copy with the real class_level filled in
            return GradeProfile(
                class_level=class_level,
                age_range=template.age_range,
                vocabulary_level=template.vocabulary_level,
                explanation_depth=template.explanation_depth,
                response_length=template.response_length,
                example_style=template.example_style,
                reasoning_level=template.reasoning_level,
                allowed_complexity=template.allowed_complexity,
                quiz_difficulty=template.quiz_difficulty,
                curriculum_level=template.curriculum_level,
            )

    raise ValueError(f"No grade band found for class_level {class_level}")
