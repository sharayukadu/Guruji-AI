from tests.conftest import PARENT, db, signup


def test_student_edit_profile(client):
    h, _ = signup(client)
    r = client.patch("/api/v1/users/me", headers=h, json={"nickname": "Ash", "class_level": 8, "board": "ICSE", "medium": "Marathi",
                                                          "preferred_subjects": ["Maths", "Science", "Maths"], "phone": "+91 98765 43210"})
    assert r.status_code == 200
    u = r.json()
    assert u["nickname"] == "Ash" and u["student"]["class_level"] == 8 and u["student"]["board"] == "ICSE"
    assert u["student"]["preferred_subjects"] == ["Maths", "Science"] and u["phone"] == "+91 98765 43210"
    assert client.get("/api/v1/users/me", headers=h).json()["student"]["medium"] == "Marathi"  # persisted


def test_teacher_edit_profile(client):
    h, _ = signup(client, "teacher")
    r = client.patch("/api/v1/users/me", headers=h, json={"board": "Maharashtra State Board", "teaching_classes": [10, 9, 9]})
    assert r.json()["teacher"] == {"board": "Maharashtra State Board", "teaching_classes": [9, 10]}


def test_parent_edit_basic_only(client):
    h, _ = signup(client, "parent")
    assert client.patch("/api/v1/users/me", headers=h, json={"name": "Ravi K", "phone": "9876543210"}).status_code == 200
    r = client.patch("/api/v1/users/me", headers=h, json={"board": "CBSE"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "field_not_allowed"


def test_role_permission_on_profile_fields(client):
    hs, _ = signup(client, "student")
    ht, _ = signup(client, "teacher")
    assert client.patch("/api/v1/users/me", headers=hs, json={"teaching_classes": [3]}).status_code == 422
    assert client.patch("/api/v1/users/me", headers=ht, json={"class_level": 3}).status_code == 422
    assert client.patch("/api/v1/users/me", headers=hs, json={"role": "teacher"}).status_code == 422  # role is immutable


def test_cannot_blank_required_fields(client):
    h, _ = signup(client)
    assert client.patch("/api/v1/users/me", headers=h, json={"name": ""}).status_code == 422
    assert client.patch("/api/v1/users/me", headers=h, json={"board": None}).status_code == 422


def test_change_password_signs_out_other_sessions(client):
    h, _ = signup(client)
    assert client.post("/api/v1/users/me/password", headers=h, json={"current_password": "bad", "new_password": "NewPass123"}).status_code == 401
    assert client.post("/api/v1/users/me/password", headers=h, json={"current_password": "Passw0rd!x", "new_password": "NewPass123"}).status_code == 204
    assert client.post("/api/v1/auth/refresh").status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": "NewPass123", "role": "student"}).status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": "Passw0rd!x", "role": "student"}).status_code == 401


def test_delete_account_removes_everything(client, provider):
    h, u = signup(client)
    cid = client.post("/api/v1/chats", headers=h).json()["id"]
    client.post(f"/api/v1/chats/{cid}/messages", headers=h, json={"content": "hello"})
    client.post("/api/v1/quizzes", headers=h, json={"subject": "Maths", "topic": "Fractions", "difficulty": "easy", "num_questions": 3})
    assert client.request("DELETE", "/api/v1/users/me", headers=h, json={"password": "wrong"}).status_code == 401
    assert client.request("DELETE", "/api/v1/users/me", headers=h, json={"password": "Passw0rd!x"}).status_code == 204
    for t in ("users", "conversations", "messages", "quizzes", "student_profiles", "user_settings", "refresh_tokens", "usage_counters"):
        assert db(f"SELECT count(*) FROM {t}")[0][0] == 0, t
    assert client.get("/api/v1/auth/me", headers=h).status_code == 401


def test_settings_defaults_and_update_persist(client):
    h, _ = signup(client)
    s = client.get("/api/v1/settings", headers=h).json()
    assert s == {"response_language": "en", "voice_en": "en_aria", "voice_hi": "hi_meera", "voice_mr": "mr_gauri", "speaking_speed": 1.0, "theme": "light"}
    r = client.patch("/api/v1/settings", headers=h, json={"response_language": "mr", "voice_mr": "mr_sahil", "theme": "dark", "speaking_speed": 0.85})
    assert r.status_code == 200
    s = client.get("/api/v1/settings", headers=h).json()
    assert s["response_language"] == "mr" and s["voice_mr"] == "mr_sahil" and s["theme"] == "dark" and s["speaking_speed"] == 0.85


def test_settings_validation(client):
    h, _ = signup(client)
    assert client.patch("/api/v1/settings", headers=h, json={"voice_hi": "en_aria"}).status_code == 422  # wrong language voice
    assert client.patch("/api/v1/settings", headers=h, json={"voice_en": "Kore"}).status_code == 422     # provider ids never accepted
    assert client.patch("/api/v1/settings", headers=h, json={"theme": "neon"}).status_code == 422
    assert client.patch("/api/v1/settings", headers=h, json={"speaking_speed": 5}).status_code == 422
    assert client.patch("/api/v1/settings", headers=h, json={"response_language": "fr"}).status_code == 422


def test_parent_can_update_response_language(client):
    h, _ = signup(client, "parent")

    r = client.patch("/api/v1/settings", headers=h, json={"response_language": "hi"})
    assert r.status_code == 200
    assert client.get("/api/v1/settings", headers=h).json()["response_language"] == "hi"

    r = client.patch("/api/v1/settings", headers=h, json={"response_language": "mr"})
    assert r.status_code == 200
    assert client.get("/api/v1/settings", headers=h).json()["response_language"] == "mr"

    assert client.patch("/api/v1/settings", headers=h, json={"theme": "dark"}).status_code == 200


def test_teacher_signup_language_goes_to_settings(client):
    h, _ = signup(client, "teacher", response_language="hi")
    assert client.get("/api/v1/settings", headers=h).json()["response_language"] == "hi"


def test_meta_options_public(client):
    o = client.get("/api/v1/meta/options").json()
    assert o["boards"] == ["Maharashtra State Board", "CBSE", "ICSE"] and o["classes"] == list(range(1, 13))
    assert len(o["voices"]) == 6 and all("provider_voice" not in v for v in o["voices"])


def test_health_and_docs(client):
    assert client.get("/health").json()["database"] == "up"
    assert client.get("/openapi.json").status_code == 200
