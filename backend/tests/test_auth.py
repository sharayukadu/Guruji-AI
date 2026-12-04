import pytest

from tests.conftest import PARENT, PAYLOADS, STUDENT, TEACHER, db, signup


@pytest.mark.parametrize("role", ["student", "teacher", "parent"])
def test_signup_each_role_and_avatar_matches_role(client, role):
    r = client.post("/api/v1/auth/signup", json=PAYLOADS[role])
    assert r.status_code == 201
    u = r.json()["user"]
    assert u["role"] == role and u["avatar"] == role  # illustration is assigned from the chosen role
    assert (u["student"] is not None) == (role == "student")
    assert (u["teacher"] is not None) == (role == "teacher")
    assert "guruji_refresh" in r.cookies

def test_parent_signup_response_language_saved(client):
    h, _ = signup(client, "parent", response_language="mr")
    assert client.get("/api/v1/settings", headers=h).json()["response_language"] == "mr"

    
def test_password_is_hashed_with_argon2(client):
    signup(client)
    h = db("SELECT password_hash FROM users")[0][0]
    assert h.startswith("$argon2") and "Passw0rd" not in h


def test_student_missing_required_fields_rejected(client):
    bad = {k: v for k, v in STUDENT.items() if k != "class_level"}
    r = client.post("/api/v1/auth/signup", json=bad)
    assert r.status_code == 422 and "class_level" in r.json()["error"]["message"]


@pytest.mark.parametrize("role,extra", [("parent", {"board": "CBSE"}), ("teacher", {"class_level": 5}),
                                         ("student", {"teaching_classes": [5]})])
def test_fields_for_other_roles_rejected(client, role, extra):
    assert client.post("/api/v1/auth/signup", json={**PAYLOADS[role], **extra}).status_code == 422


def test_invalid_board_class_medium_rejected(client):
    for over in ({"board": "IB"}, {"class_level": 13}, {"class_level": 0}, {"medium": "Klingon"}):
        assert client.post("/api/v1/auth/signup", json={**STUDENT, **over}).status_code == 422


def test_consent_is_required(client):
    assert client.post("/api/v1/auth/signup", json={**PARENT, "consent_accepted": False}).status_code == 422
    body = {k: v for k, v in PARENT.items() if k != "consent_accepted"}
    assert client.post("/api/v1/auth/signup", json=body).status_code == 422
    signup(client, "parent")
    row = db("SELECT consent_version, consent_accepted_at FROM users")[0]
    assert row[0] and row[1]  # consent recorded with version + timestamp


def test_weak_password_and_bad_email_rejected(client):
    assert client.post("/api/v1/auth/signup", json={**PARENT, "password": "short1"}).status_code == 422
    assert client.post("/api/v1/auth/signup", json={**PARENT, "password": "onlyletters"}).status_code == 422
    assert client.post("/api/v1/auth/signup", json={**PARENT, "email": "nope"}).status_code == 422


def test_duplicate_account_conflict(client):
    signup(client)
    r = client.post("/api/v1/auth/signup", json=STUDENT)
    assert r.status_code == 409 and r.json()["error"]["code"] == "account_exists"


def test_student_can_use_parents_email_and_both_accounts_work(client):
    """Clarification 1: a student may sign up with a parent's email; role is chosen, never inferred."""
    signup(client, "parent", email="family@example.com")
    signup(client, "student", email="family@example.com", password="Another1pass")
    for role, pw in (("parent", PARENT["password"]), ("student", "Another1pass")):
        r = client.post("/api/v1/auth/login", json={"email": "family@example.com", "password": pw, "role": role})
        assert r.status_code == 200 and r.json()["user"]["role"] == role


def test_login_role_is_chosen_not_inferred(client):
    signup(client, "parent", email="family@example.com")
    r = client.post("/api/v1/auth/login", json={"email": "family@example.com", "password": PARENT["password"], "role": "student"})
    assert r.status_code == 401  # a parent's credentials cannot open a student account


def test_siblings_share_parent_email_and_are_disambiguated(client):
    a = signup(client, email="family@example.com", name="Asha", password="Samepass1")[1]
    b = signup(client, email="family@example.com", name="Arjun", password="Samepass1")[1]
    r = client.post("/api/v1/auth/login", json={"email": "family@example.com", "password": "Samepass1", "role": "student"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "multiple_accounts"
    assert {x["name"] for x in r.json()["error"]["details"]} == {"Asha", "Arjun"}
    r = client.post("/api/v1/auth/login", json={"email": "family@example.com", "password": "Samepass1", "role": "student", "account_id": b["id"]})
    assert r.status_code == 200 and r.json()["user"]["name"] == "Arjun"


def test_login_wrong_password_and_unknown_email_same_error(client):
    signup(client)
    r1 = client.post("/api/v1/auth/login", json={"email": STUDENT["email"], "password": "Wrong123456", "role": "student"})
    r2 = client.post("/api/v1/auth/login", json={"email": "ghost@example.com", "password": "Wrong123456", "role": "student"})
    assert r1.status_code == r2.status_code == 401
    assert r1.json()["error"]["message"] == r2.json()["error"]["message"]


def test_email_is_case_insensitive(client):
    signup(client)
    r = client.post("/api/v1/auth/login", json={"email": "ASHA@Example.COM", "password": STUDENT["password"], "role": "student"})
    assert r.status_code == 200


def test_protected_routes_need_valid_token(client):
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    assert client.get("/api/v1/chats").status_code == 401


def test_me_returns_profile(client):
    h, u = signup(client, "teacher")
    me = client.get("/api/v1/auth/me", headers=h).json()
    assert me["id"] == u["id"] and me["teacher"]["board"] == "ICSE" and me["teacher"]["teaching_classes"] == [6, 7]


def test_refresh_rotates_and_old_token_is_dead(client):
    signup(client)
    old = client.cookies.get("guruji_refresh")
    r = client.post("/api/v1/auth/refresh")
    assert r.status_code == 200 and r.json()["access_token"]
    new = client.cookies.get("guruji_refresh")
    assert new and new != old
    # replaying the OLD token = theft signal -> whole family revoked, even the new token
    client.cookies.clear()
    assert client.post("/api/v1/auth/refresh", headers={"Cookie": f"guruji_refresh={old}"}).status_code == 401
    client.cookies.clear()
    assert client.post("/api/v1/auth/refresh", headers={"Cookie": f"guruji_refresh={new}"}).status_code == 401


def test_refresh_without_cookie_401(client):
    assert client.post("/api/v1/auth/refresh").json()["error"]["code"] == "session_expired"


def test_logout_revokes_session(client):
    signup(client)
    tok = client.cookies.get("guruji_refresh")
    assert client.post("/api/v1/auth/logout").status_code == 204
    client.cookies.clear()
    assert client.post("/api/v1/auth/refresh", headers={"Cookie": f"guruji_refresh={tok}"}).status_code == 401


def test_two_accounts_are_isolated_on_one_device(client):
    h1, _ = signup(client, "student")
    h2, _ = signup(client, "parent")
    cid = client.post("/api/v1/chats", headers=h1).json()["id"]
    assert client.get(f"/api/v1/chats/{cid}", headers=h2).status_code == 404
    assert client.get("/api/v1/chats", headers=h2).json()["items"] == []


def test_login_rate_limited(client, settings_override):
    settings_override(auth_rate_limit_per_minute=3)
    codes = [client.post("/api/v1/auth/login", json={"email": "a@b.co", "password": "x", "role": "student"}).status_code for _ in range(5)]
    assert codes[:3] == [401] * 3 and 429 in codes[3:]


def test_validation_error_envelope(client):
    r = client.post("/api/v1/auth/signup", json={})
    e = r.json()["error"]
    assert r.status_code == 422 and e["code"] == "validation_error" and e["request_id"] and isinstance(e["details"], list)
