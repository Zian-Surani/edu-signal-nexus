from __future__ import annotations


def test_login_with_seed_credentials(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@edu.ai", "password": "password123"},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["access_token"]
    assert payload["user"]["email"] == "admin@edu.ai"
