import uuid

import pytest

from app.models.business import Business
from tests.conftest import register_and_login


async def test_register_creates_business(client, session):
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": "owner@atelier.dz", "password": "s3cret-pw", "name": "Atelier Print"},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "owner@atelier.dz"
    assert body["name"] == "Atelier Print"
    assert "password" not in body
    assert "hashed_password" not in body
    assert "api_key" not in body  # never exposed by the auth schemas


async def test_register_duplicate_email_rejected(client, session):
    payload = {"email": "dup@atelier.dz", "password": "s3cret-pw", "name": "A"}
    await client.post("/api/v1/auth/register", json=payload)

    response = await client.post("/api/v1/auth/register", json=payload)

    assert response.status_code == 400


async def test_login_returns_jwt_token(client, session):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "login@atelier.dz", "password": "s3cret-pw", "name": "A"},
    )

    response = await client.post(
        "/api/v1/auth/jwt/login",
        data={"username": "login@atelier.dz", "password": "s3cret-pw"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["refresh_token"]


async def test_refresh_rotates_tokens(client, session):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "refresh@atelier.dz", "password": "s3cret-pw", "name": "A"},
    )
    login = await client.post(
        "/api/v1/auth/jwt/login",
        data={"username": "refresh@atelier.dz", "password": "s3cret-pw"},
    )
    old_refresh_token = login.json()["refresh_token"]

    response = await client.post(
        "/api/v1/auth/jwt/refresh", json={"refresh_token": old_refresh_token}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["access_token"]
    assert body["refresh_token"] != old_refresh_token

    reuse = await client.post("/api/v1/auth/jwt/refresh", json={"refresh_token": old_refresh_token})
    assert reuse.status_code == 401  # rotation: old token is now revoked


async def test_refresh_rejects_unknown_token(client, session):
    response = await client.post(
        "/api/v1/auth/jwt/refresh", json={"refresh_token": "not-a-real-token"}
    )

    assert response.status_code == 401


async def test_logout_revokes_refresh_token(client, session):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "logout@atelier.dz", "password": "s3cret-pw", "name": "A"},
    )
    login = await client.post(
        "/api/v1/auth/jwt/login",
        data={"username": "logout@atelier.dz", "password": "s3cret-pw"},
    )
    refresh_token = login.json()["refresh_token"]

    logout_response = await client.post(
        "/api/v1/auth/jwt/logout", json={"refresh_token": refresh_token}
    )
    assert logout_response.status_code == 204

    reuse = await client.post("/api/v1/auth/jwt/refresh", json={"refresh_token": refresh_token})
    assert reuse.status_code == 401


async def test_users_me_requires_auth(client, session):
    response = await client.get("/api/v1/auth/users/me")

    assert response.status_code == 401


async def test_users_me_returns_business(client, session):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "me@atelier.dz", "password": "s3cret-pw", "name": "Atelier Print"},
    )
    login = await client.post(
        "/api/v1/auth/jwt/login",
        data={"username": "me@atelier.dz", "password": "s3cret-pw"},
    )
    token = login.json()["access_token"]

    response = await client.get(
        "/api/v1/auth/users/me", headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 200
    assert response.json()["email"] == "me@atelier.dz"


async def test_update_me_saves_agent_settings(client, session):
    token = await register_and_login(client, "settings@atelier.dz")
    headers = {"Authorization": f"Bearer {token}"}

    before = (await client.get("/api/v1/auth/users/me", headers=headers)).json()
    assert (
        before["agent_enabled"],
        before["agent_mode"],
        before["max_auto_quote_total"],
    ) == (True, "balanced", None)

    response = await client.patch(
        "/api/v1/auth/users/me",
        headers=headers,
        json={
            "name": "  New Name ",
            "agent_enabled": False,
            "agent_mode": "careful",
            "max_auto_quote_total": 50000,
        },
    )

    assert response.status_code == 200
    after = (await client.get("/api/v1/auth/users/me", headers=headers)).json()
    assert after == response.json()
    assert (
        after["name"],
        after["agent_enabled"],
        after["agent_mode"],
        after["max_auto_quote_total"],
    ) == ("New Name", False, "careful", 50000)

    cleared = await client.patch(
        "/api/v1/auth/users/me", headers=headers, json={"max_auto_quote_total": None}
    )
    assert cleared.status_code == 200
    assert cleared.json()["max_auto_quote_total"] is None


async def test_update_me_ignores_privileged_fields(client, session):
    token = await register_and_login(client, "priv@atelier.dz")
    headers = {"Authorization": f"Bearer {token}"}
    me = (await client.get("/api/v1/auth/users/me", headers=headers)).json()
    business = await session.get(Business, uuid.UUID(me["id"]))
    api_key = business.api_key

    response = await client.patch(
        "/api/v1/auth/users/me",
        headers=headers,
        json={
            "is_superuser": True,
            "is_verified": True,
            "api_key": "stolen",
            "whatsapp_phone_number_id": "999",
        },
    )

    assert response.status_code == 200
    await session.refresh(business)
    assert (business.is_superuser, business.is_verified) == (False, False)
    assert (business.api_key, business.whatsapp_phone_number_id) == (api_key, None)


@pytest.mark.parametrize(
    "body",
    [
        {"name": "   "},
        {"name": None},
        {"agent_enabled": None},
        {"agent_mode": None},
        {"agent_mode": "never"},
        {"max_auto_quote_total": 0},
        {"max_auto_quote_total": -100},
        {"max_auto_quote_total": 2_147_483_648},
    ],
)
async def test_update_me_rejects_bad_values(client, session, body):
    token = await register_and_login(client, "bad@atelier.dz")

    response = await client.patch(
        "/api/v1/auth/users/me", headers={"Authorization": f"Bearer {token}"}, json=body
    )

    assert response.status_code == 422


async def test_refresh_rejects_inactive_business(client, session):
    await client.post(
        "/api/v1/auth/register",
        json={"name": "Inactive Co", "email": "inactive@atelier.dz", "password": "secret-password"},
    )
    login = await client.post(
        "/api/v1/auth/jwt/login",
        data={"username": "inactive@atelier.dz", "password": "secret-password"},
    )
    refresh_token = login.json()["refresh_token"]
    me = (
        await client.get(
            "/api/v1/auth/users/me",
            headers={"Authorization": f"Bearer {login.json()['access_token']}"},
        )
    ).json()
    business = await session.get(Business, uuid.UUID(me["id"]))
    business.is_active = False
    await session.commit()

    response = await client.post("/api/v1/auth/jwt/refresh", json={"refresh_token": refresh_token})
    assert response.status_code == 401
