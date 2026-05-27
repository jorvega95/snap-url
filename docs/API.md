# Snap — API Reference

Base URL: `http://localhost:3000`

Authenticated endpoints require a `Bearer` token in the `Authorization` header:

```
Authorization: Bearer <token>
```

---

## Auth

### POST /auth/register

Registers a new user.

**Body**

| Field      | Type   | Required | Notes                      |
|------------|--------|----------|----------------------------|
| `email`    | string | yes      | Must be a valid email      |
| `password` | string | yes      | Minimum 6 characters       |
| `name`     | string | yes      | Non-empty                  |

**Responses**

| Status | Description                          |
|--------|--------------------------------------|
| 201    | User created — returns `{ token }`   |
| 422    | Validation error                     |
| 409    | Email already registered             |

**Example**

```json
POST /auth/register
{
  "email": "user@example.com",
  "password": "secret123",
  "name": "Alice"
}

→ 201
{ "token": "eyJ..." }
```

---

### POST /auth/login

Authenticates an existing user.

**Body**

| Field      | Type   | Required |
|------------|--------|----------|
| `email`    | string | yes      |
| `password` | string | yes      |

**Responses**

| Status | Description                           |
|--------|---------------------------------------|
| 200    | Login successful — returns `{ token }`|
| 401    | Invalid credentials                   |
| 422    | Validation error                      |

---

## URLs

### POST /urls

Creates a new short URL. Requires authentication.

**Body**

| Field | Type   | Required | Notes             |
|-------|--------|----------|-------------------|
| `url` | string | yes      | Must be a valid URL |

**Responses**

| Status | Description              |
|--------|--------------------------|
| 201    | Short URL created        |
| 401    | Missing or invalid token |
| 422    | Validation error         |

**Example**

```json
POST /urls
Authorization: Bearer <token>
{ "url": "https://example.com/very/long/path" }

→ 201
{
  "id": 1,
  "code": "ohvrQw",
  "original_url": "https://example.com/very/long/path",
  "user_id": 1,
  "created_at": "2026-05-20 04:23:22"
}
```

---

### GET /urls

Returns all short URLs. Public endpoint.

**Responses**

| Status | Description          |
|--------|----------------------|
| 200    | Array of URL records |

---

### DELETE /urls/:id

Deletes a short URL owned by the authenticated user.

**Responses**

| Status | Description                          |
|--------|--------------------------------------|
| 204    | Deleted successfully                 |
| 401    | Missing or invalid token             |
| 403    | URL belongs to another user          |
| 404    | URL not found                        |

---

### GET /:code

Redirects to the original URL and records a click.

**Responses**

| Status | Description                   |
|--------|-------------------------------|
| 301    | Redirect to original URL      |
| 404    | Code not found                |

---

## Dashboard

### GET /dashboard

Returns a summary of the authenticated user's URLs and click activity. Requires authentication.

**Responses**

| Status | Description              |
|--------|--------------------------|
| 200    | Dashboard data           |
| 401    | Missing or invalid token |

**Response body**

```json
{
  "summary": {
    "total_urls": 5,
    "total_clicks": 142
  },
  "urls": [
    {
      "id": 1,
      "code": "ohvrQw",
      "original_url": "https://example.com",
      "created_at": "2026-05-20 04:23:22",
      "total_clicks": 37
    }
  ],
  "trends": {
    "urls_by_week": [
      { "week": "2026-W20", "created": 2 },
      { "week": "2026-W21", "created": 3 }
    ],
    "clicks_by_day": [
      { "day": "2026-05-20", "clicks": 10 },
      { "day": "2026-05-21", "clicks": 8 }
    ]
  }
}
```

**Notes**

- `urls` is ordered by `created_at` descending.
- `urls_by_week` covers the last 8 weeks; only weeks with at least one URL are included.
- `clicks_by_day` covers the last 30 days; only days with at least one click are included.

---

## Health

### GET /health

Returns service status.

**Responses**

| Status | Description |
|--------|-------------|
| 200    | `{ "status": "ok", "timestamp": "<ISO 8601>" }` |
