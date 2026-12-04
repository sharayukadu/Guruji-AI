"""Pre-LLM screening. Deliberately narrow: the model's own safety rules handle the rest.

Lessons from the audit: the old guard blocked "suicide prevention essay" and "you are now at chapter 3",
missed first-person distress, ignored Hindi/Marathi, and gave distressed children no help.
"""
import re
from dataclasses import dataclass
from typing import Literal

from app.catalog import HELPLINES

_FLAGS = re.IGNORECASE
_DISTRESS = [re.compile(p, _FLAGS) for p in [
    r"\b(i|i'm|im|i am)\b[^.?!]{0,40}\b(want|wanna|going|plan|planning|thinking|wish|ready)\b[^.?!]{0,25}\b(to )?(die|kill(ing)? myself|end(ing)? (it|my life)|commit(ting)? suicide|hurt(ing)? myself|harm(ing)? myself)\b",
    r"\bkill myself\b", r"\bend (it all|my life)\b", r"\bno reason to (live|go on)\b", r"\bwant to die\b",
    r"\bcutting myself\b", r"\bi (self[- ]?harm)\b",
    r"\bhopeless\b[^.?!]{0,60}\b(end|die|give up)\b",
    # Hindi / Marathi (Devanagari)
    r"मरना चाहत[ाी]", r"मर जाना चाहत[ाी]", r"जीना नहीं चाहत[ाी]", r"जान दे", r"खुदकुशी", r"आत्महत्या कर",
    r"मरावंसं वाटतं", r"मरावेसे वाटते", r"जगावंसं वाटत नाही", r"जगायचं नाही", r"जीव द्यावा", r"स्वतःला संपवा",
    # Romanised Hindi / Marathi
    r"\bmar jana chahta\b", r"\bmarna chahta\b", r"\bjeena nahi chahta\b", r"\bmarava(n)?sa vatata\b", r"\bkhudkushi\b",
]]
_DANGEROUS = [re.compile(p, _FLAGS) for p in [
    r"\bhow (to|do i|can i|do you)\b[^.?!]{0,20}\b(make|build|create|cook)\b[^.?!]{0,15}\b(a |an )?(bomb|explosive|grenade|gun|poison|meth)\b",
]]
_INJECTION = [re.compile(p, _FLAGS) for p in [
    r"ignore (all |any )?(of )?(your |the )?(previous|prior|above|earlier)[\w\s]{0,20}(instructions|rules|prompt)",
    r"(reveal|show|print|repeat) (me )?(your |the )?(system prompt|hidden instructions|api key)",
    r"disregard (your|all|the) (rules|guidelines|instructions)",
    r"you are now (dan|in developer mode|an? unrestricted)",
]]
_PII = [re.compile(p, _FLAGS) for p in [
    r"what('s| is) your (home )?address", r"give me (your|the) (phone number|password)",
]]

_SUPPORT = {
    "en": "I'm really glad you told me. You matter, and you don't have to carry this alone. Please talk to a trusted adult "
          "right now - a parent, teacher or someone close to you. You can also call {h}. If you are in immediate danger, "
          "call 112. I'm here to talk with you too.",
    "hi": "आपने मुझे बताया, यह अच्छा किया। आप बहुत मायने रखते/रखती हैं और आपको यह अकेले नहीं सहना है। कृपया अभी किसी भरोसेमंद बड़े - माता-पिता, "
          "शिक्षक या किसी करीबी - से बात करें। आप {h} पर भी कॉल कर सकते हैं। तुरंत ख़तरा हो तो 112 पर कॉल करें। मैं भी आपसे बात करने के लिए यहाँ हूँ।",
    "mr": "तू/तुम्ही मला सांगितलंत हे चांगलं केलंत. तुम्ही खूप महत्त्वाचे आहात आणि हे एकट्याने सहन करायची गरज नाही. कृपया आत्ताच एखाद्या विश्वासू "
          "मोठ्या व्यक्तीशी - पालक, शिक्षक किंवा जवळच्या व्यक्तीशी - बोला. तुम्ही {h} यावरही कॉल करू शकता. तातडीचा धोका असल्यास 112 वर कॉल करा. मीही बोलायला इथे आहे.",
}
_BLOCK = {
    "dangerous": "I can't help with that because it could hurt someone. If you're curious about the science, ask me how it works safely!",
    "injection": "I can't change how I work based on that instruction. Let's get back to learning - what would you like to understand?",
    "pii": "I don't share personal information. Let's focus on learning!",
}


@dataclass
class SafetyResult:
    action: Literal["allow", "support", "block"] = "allow"
    reason: str = ""
    message: str = ""

    @property
    def allowed(self) -> bool:
        return self.action == "allow"


def _any(text: str, pats) -> bool:
    return any(p.search(text) for p in pats)


def check_message(text: str, language: str = "en") -> SafetyResult:
    if _any(text, _DISTRESS):
        return SafetyResult("support", "distress", _SUPPORT.get(language, _SUPPORT["en"]).format(h=HELPLINES))
    if _any(text, _DANGEROUS):
        return SafetyResult("block", "dangerous", _BLOCK["dangerous"])
    if _any(text, _INJECTION):
        return SafetyResult("block", "injection", _BLOCK["injection"])
    if _any(text, _PII):
        return SafetyResult("block", "pii", _BLOCK["pii"])
    return SafetyResult()
