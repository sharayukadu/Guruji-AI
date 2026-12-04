"""Static product options shared by validation and /meta/options."""
from dataclasses import dataclass

BOARDS = ["Maharashtra State Board", "CBSE", "ICSE"]
MEDIUMS = ["English", "Marathi", "Hindi", "Semi-English", "Urdu"]
ROLES = ["student", "teacher", "parent"]
# AI response language is a SEPARATE setting from academic medium.
SUBJECTS = ["English", "Hindi", "Marathi", "Mathematics", "Science", "Physics", "Chemistry", "Biology", "Social Science",
            "History", "Geography", "Civics", "Environmental Studies", "Computer Science", "General Knowledge"]
LANGUAGES = {"en": "English", "hi": "Hindi", "mr": "Marathi"}
DIFFICULTIES = ["easy", "medium", "hard"]
THEMES = ["light", "dark"]


@dataclass(frozen=True)
class Voice:
    id: str            # public id (what the frontend sees)
    name: str          # friendly display name
    language: str      # en | hi | mr
    description: str
    provider_voice: str  # Gemini prebuilt voice - NEVER exposed to clients


# Six curated voices (2 per language). Gemini prebuilt voices are multilingual; the
# pairing below is a PROVISIONAL choice and must be confirmed with a listening test
# (see docs/VOICE_LISTENING_CHECKLIST.md) because voice quality per language can't be judged here.
VOICES: list[Voice] = [
    Voice("en_aria", "Aria", "en", "Warm and clear", "Kore"),
    Voice("en_dev", "Dev", "en", "Friendly and upbeat", "Puck"),
    Voice("hi_meera", "Meera", "hi", "Soft and patient", "Leda"),
    Voice("hi_arjun", "Arjun", "hi", "Calm and steady", "Orus"),
    Voice("mr_gauri", "Gauri", "mr", "Gentle and bright", "Aoede"),
    Voice("mr_sahil", "Sahil", "mr", "Clear and kind", "Charon"),
]
VOICE_BY_ID = {v.id: v for v in VOICES}
DEFAULT_VOICE = {"en": "en_aria", "hi": "hi_meera", "mr": "mr_gauri"}

# Verify these at build time before showing them to users.
HELPLINES = "Tele-MANAS 14416 (free, 24x7 mental-health support) or CHILDLINE 1098"
