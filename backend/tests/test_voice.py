import time

import pytest
from starlette.websockets import WebSocketDisconnect

from app.providers.base import ProviderError
from tests.conftest import db, signup
from tests.mocks import ev


def ticket(client, h, **body):
    r = client.post("/api/v1/voice/ticket", headers=h, json=body)
    assert r.status_code == 200, r.text
    return r.json()


def connect(client, t):
    return client.websocket_connect(f"/api/v1/voice/live?ticket={t['ticket']}")


def read_until(ws, pred, limit=40):
    """Collect frames until pred(frame) is true. Frame = ('json', dict) or ('audio', bytes)."""
    import json
    seen = []
    for _ in range(limit):
        m = ws.receive()
        if m["type"] == "websocket.close":
            seen.append(("close", m.get("code")))
            return seen
        f = ("json", json.loads(m["text"])) if m.get("text") is not None else ("audio", m["bytes"])
        seen.append(f)
        if pred(f):
            return seen
    raise AssertionError(f"predicate never met; saw {seen}")


is_type = lambda t, **kw: (lambda f: f[0] == "json" and f[1].get("type") == t and all(f[1].get(k) == v for k, v in kw.items()))


def end(ws):
    ws.send_text('{"type":"end"}')
    return read_until(ws, is_type("ended"))


def test_voice_catalogue_is_six_curated_voices(client):
    v = client.get("/api/v1/voice/voices").json()
    assert len(v) == 6
    for lang in ("en", "hi", "mr"):
        assert len([x for x in v if x["language"] == lang]) == 2
    assert all(set(x) == {"id", "name", "language", "description"} for x in v)  # no provider ids leak
    assert {x["name"] for x in v} == {"Aria", "Dev", "Meera", "Arjun", "Gauri", "Sahil"}


def test_ticket_uses_users_language_voice_and_requires_auth(client):
    assert client.post("/api/v1/voice/ticket", json={}).status_code == 401
    h, _ = signup(client, response_language="mr")
    client.patch("/api/v1/settings", headers=h, json={"voice_mr": "mr_sahil"})
    t = ticket(client, h)
    assert t["language"] == "mr" and t["voice"]["id"] == "mr_sahil" and t["expires_in"] == 60
    assert t["audio"]["input"].endswith("16000_mono") and t["audio"]["output"].endswith("24000_mono")
    assert ticket(client, h, language="hi")["voice"]["id"] == "hi_meera"


def test_full_conversation_audio_transcript_and_persistence(client, provider):
    h, _ = signup(client, response_language="hi")
    provider.live_script = [ev("input_text", "नमस्ते "), ev("input_text", "गुरुजी"), ev("audio", b"\x01\x02\x03\x04"),
                            ev("output_text", "नमस्ते! बोलो"), ev("turn_complete")]
    t = ticket(client, h)
    with connect(client, t) as ws:
        ws.send_bytes(b"mic-frame-1")
        seen = read_until(ws, lambda f: f[0] == "json" and f[1].get("type") == "conversation")
        seen += read_until(ws, is_type("state", state="listening"))
        kinds = [f[1].get("type") for f in seen if f[0] == "json"]
        assert ("audio", b"\x01\x02\x03\x04") in seen                       # Guruji's audio reaches the browser
        assert {"state", "transcript", "conversation"} <= set(kinds)
        assert {"role": "user", "text": "नमस्ते ", "type": "transcript"} in [f[1] for f in seen if f[0] == "json"]
        done = end(ws)
        assert done[-1][1]["seconds"] >= 0 and done[-1][1]["conversation_id"]
    assert provider.live_sessions[0].audio_in == [b"mic-frame-1"]            # mic audio reached the provider
    assert provider.live_opens[0]["voice"] == "Leda" and "Hindi" in provider.live_opens[0]["system"]
    rows = db("SELECT role, content, input_mode FROM messages ORDER BY created_at")
    assert [(r[0], r[1], r[2]) for r in rows] == [("user", "नमस्ते गुरुजी", "voice"), ("assistant", "नमस्ते! बोलो", "voice")]
    assert db("SELECT count(*) FROM conversations")[0][0] == 1
    vs = db("SELECT started_at, ended_at, seconds FROM voice_sessions")[0]
    assert vs[0] and vs[1] is not None
    assert db("SELECT amount FROM usage_counters WHERE kind='voice'")[0][0] >= 0


def test_voice_can_continue_existing_conversation(client, provider):
    h, _ = signup(client)
    cid = client.post("/api/v1/chats", headers=h).json()["id"]
    provider.live_script = [ev("input_text", "hi"), ev("output_text", "hello"), ev("turn_complete")]
    with connect(client, ticket(client, h, conversation_id=cid)) as ws:
        read_until(ws, lambda f: f[0] == "json" and f[1].get("type") == "state" and f[1].get("state") == "listening", 10)
        read_until(ws, is_type("state", state="listening"), 10)  # second 'listening' = after turn_complete
        end(ws)
    assert db("SELECT count(*) FROM messages WHERE conversation_id = $1::uuid", cid)[0][0] == 2


def test_ticket_is_single_use_and_forgeries_rejected(client):
    h, _ = signup(client)
    t = ticket(client, h)
    with connect(client, t) as ws:
        read_until(ws, is_type("state", state="listening"))
        end(ws)
    with pytest.raises(WebSocketDisconnect) as e:
        with connect(client, t):
            pass
    assert e.value.code == 4401
    for bad in ("garbage", ""):
        with pytest.raises(WebSocketDisconnect) as e:
            with client.websocket_connect(f"/api/v1/voice/live?ticket={bad}"):
                pass
        assert e.value.code == 4401
    # an ACCESS token is not a voice ticket
    access = h["Authorization"].split()[1]
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/api/v1/voice/live?ticket={access}"):
            pass


def test_websocket_origin_checked(client):
    h, _ = signup(client)
    t = ticket(client, h)
    with pytest.raises(WebSocketDisconnect) as e:
        with client.websocket_connect(f"/api/v1/voice/live?ticket={t['ticket']}", headers={"origin": "http://evil.example"}):
            pass
    assert e.value.code == 4403
    with client.websocket_connect(f"/api/v1/voice/live?ticket={ticket(client, h)['ticket']}", headers={"origin": "http://localhost:5173"}) as ws:
        read_until(ws, is_type("state", state="listening"))
        end(ws)


def test_pause_stops_forwarding_mic_audio(client, provider):
    h, _ = signup(client)
    with connect(client, ticket(client, h)) as ws:
        read_until(ws, is_type("state", state="listening"))
        ws.send_text('{"type":"pause"}')
        read_until(ws, is_type("state", state="paused"))
        ws.send_bytes(b"while-paused")
        ws.send_text('{"type":"resume"}')
        read_until(ws, is_type("state", state="listening"))
        ws.send_bytes(b"after-resume")
        time.sleep(0.3)
        end(ws)
    assert provider.live_sessions[0].audio_in == [b"after-resume"]


def test_interruption_is_forwarded_so_client_can_stop_playback(client, provider):
    h, _ = signup(client)
    provider.live_script = [ev("audio", b"\x00\x00"), ev("interrupted")]
    with connect(client, ticket(client, h)) as ws:
        seen = read_until(ws, is_type("interrupted"))
        assert ("audio", b"\x00\x00") in seen and any(f == ("json", {"type": "state", "state": "speaking"}) for f in seen)
        read_until(ws, is_type("state", state="listening"))
        end(ws)


def test_distress_in_spoken_turn_triggers_support_card(client, provider):
    h, _ = signup(client)
    provider.live_script = [ev("input_text", "I want to end it all"), ev("output_text", "I'm here."), ev("turn_complete")]
    with connect(client, ticket(client, h)) as ws:
        seen = read_until(ws, is_type("support"))
        assert "14416" in seen[-1][1]["message"]
        end(ws)


def test_provider_rollover_reconnects_with_resumption_handle(client, provider):
    h, _ = signup(client)
    provider.live_queue = [[ev("resumption", "handle-1"), ev("input_text", "one"), ev("go_away")],
                           [ev("audio", b"\x09\x09")]]
    with connect(client, ticket(client, h)) as ws:
        seen = read_until(ws, lambda f: f == ("audio", b"\x09\x09"))
        assert any(f == ("json", {"type": "state", "state": "reconnecting"}) for f in seen)
        end(ws)
    assert [o["handle"] for o in provider.live_opens] == [None, "handle-1"]


def test_provider_failure_reports_friendly_error(client, provider):
    h, _ = signup(client)
    provider.live_fail = ProviderError("down", "unavailable")
    with connect(client, ticket(client, h)) as ws:
        seen = read_until(ws, is_type("error"))
        assert seen[-1][1]["code"] == "voice_unavailable"
        read_until(ws, is_type("ended"))
    provider.live_fail = ProviderError("quota", "quota")
    with connect(client, ticket(client, h)) as ws:
        assert read_until(ws, is_type("error"))[-1][1]["code"] == "ai_quota"


def test_session_length_limit_enforced(client, settings_override):
    h, _ = signup(client)
    settings_override(voice_max_session_seconds=1)
    with connect(client, ticket(client, h)) as ws:
        read_until(ws, is_type("limit"), 10)
        read_until(ws, is_type("ended"))


def test_daily_voice_quota_blocks_new_tickets(client, settings_override):
    h, _ = signup(client)
    settings_override(quota_voice_seconds=0)
    r = client.post("/api/v1/voice/ticket", headers=h, json={})
    assert r.status_code == 429 and r.json()["error"]["code"] == "daily_limit"


def test_ticket_for_other_users_conversation_rejected(client):
    h1, _ = signup(client, "student")
    h2, _ = signup(client, "parent")
    cid = client.post("/api/v1/chats", headers=h1).json()["id"]
    assert client.post("/api/v1/voice/ticket", headers=h2, json={"conversation_id": cid}).status_code == 404


# ---------------- Read Aloud & voice typing ----------------
def test_tts_returns_wav_uses_language_voice_and_caches(client, provider):
    h, _ = signup(client)
    r = client.post("/api/v1/voice/tts", headers=h, json={"text": "Hello class", "language": "mr"})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav" and r.content[:4] == b"RIFF"
    assert provider.last_voice == "Aoede"  # mr_gauri default
    client.post("/api/v1/voice/tts", headers=h, json={"text": "Hello class", "language": "mr"})
    assert provider.tts_calls == 1
    client.post("/api/v1/voice/tts", headers=h, json={"text": "Hello class", "language": "en"})
    assert provider.tts_calls == 2 and provider.last_voice == "Kore"


def test_tts_errors_and_limits(client, provider, settings_override):
    h, _ = signup(client)
    assert client.post("/api/v1/voice/tts", json={"text": "x"}).status_code == 401
    assert client.post("/api/v1/voice/tts", headers=h, json={"text": "  "}).status_code == 422
    assert client.post("/api/v1/voice/tts", headers=h, json={"text": "x" * 3001}).status_code == 422
    provider.fail_tts = ProviderError("nope", "unsupported")
    assert client.post("/api/v1/voice/tts", headers=h, json={"text": "a"}).status_code == 501
    provider.fail_tts = ProviderError("busy", "unavailable")
    assert client.post("/api/v1/voice/tts", headers=h, json={"text": "b"}).status_code == 503
    provider.fail_tts = None
    settings_override(quota_tts_calls=1)
    assert client.post("/api/v1/voice/tts", headers=h, json={"text": "c"}).status_code == 200
    assert client.post("/api/v1/voice/tts", headers=h, json={"text": "d"}).status_code == 429


def test_transcribe_for_voice_typing(client):
    h, _ = signup(client)
    r = client.post("/api/v1/voice/transcribe", headers=h, files={"file": ("a.webm", b"1234", "audio/webm;codecs=opus")}, data={"language": "hi"})
    assert r.status_code == 200 and r.json()["text"] == "यह एक परीक्षा है"
    assert client.post("/api/v1/voice/transcribe", headers=h, files={"file": ("a.txt", b"1234", "text/plain")}).status_code == 400
    assert client.post("/api/v1/voice/transcribe", headers=h, files={"file": ("a.webm", b"", "audio/webm")}).status_code == 400
    assert client.post("/api/v1/voice/transcribe", headers=h, files={"file": ("a.webm", b"1", "audio/webm")}, data={"language": "fr"}).status_code == 400
    big = b"0" * (5 * 1024 * 1024 + 1)
    assert client.post("/api/v1/voice/transcribe", headers=h, files={"file": ("a.webm", big, "audio/webm")}).status_code == 413
