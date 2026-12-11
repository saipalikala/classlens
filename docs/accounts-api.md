# Accounts: what the server must provide

The routes behind signing in. The server side lives in `server/src/auth.js` (sign-in, sessions, `/api/me`)
and `server/src/classes.js` (classes, students and notes linked to accounts). Every route keeps working for people who are **not** signed in, exactly as today.

"Signed in" means the request carries a valid session cookie. The server finds the user from the cookie; it never
trusts a user id sent by the browser.

## Round 1: sign in and out

| Route | Request | Response |
|---|---|---|
| `GET /api/auth/me` | | `200 { user: { id, name, email, picture } }`, or `{ user: null }` when signed out |
| `POST /api/auth/google` | `{ credential }`, the ID token from Google's button | `200 { user }` and set the session cookie, or `401 { error }` |
| `POST /api/auth/logout` | | `204` and clear the session cookie |

The server must check `credential` with Google's library (`google-auth-library`, `verifyIdToken`), with your
Client ID as the audience. Only a token Google signed for ClassLens is accepted.

Session cookie: `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`. Store only a hash of the session id.

## Round 2: classes belong to accounts

| Route | Request | Response |
|---|---|---|
| `GET /api/me/classes` | signed in | `{ teaching: [{ code, name }], joined: [{ code, name, student }] }` |
| `POST /api/me/claim` | signed in, `{ classes: [{ code, key }], students: [{ code, studentId }] }` | `{ classes, students }`: how many were linked |

`claim` moves what this browser had before signing in into the account: classes it teaches (proven by the teacher
key) and classes it joined (by the browser's random `studentId`, which also links the questions asked so far).
The frontend calls it once per account on each browser, right after signing in.

Changes to existing routes, only when signed in:

- `POST /api/classes`: the new class belongs to the user.
- `POST /api/classes/:code/students`: the student record belongs to the user. `studentId` is still sent.
- `GET /api/classes/:code`: also returns `role` (`"teacher"`, `"student"` or `null`) and `student` (the name they joined with).
- Teacher-only routes accept **either** the `x-teacher-key` header **or** the session of the class's owner.
  The frontend only sends the header when this browser has the key.
- `POST /api/explain` about class material: a signed-in student is recognised from the session; `studentId` is optional.

## Round 3: margin notes are saved to the account

| Route | Request | Response |
|---|---|---|
| `GET /api/classes/:code/materials/:id/notes` | signed in | `{ notes: [note] }`, oldest first |
| `PUT /api/classes/:code/materials/:id/notes/:noteId` | signed in, the note | `204` (creates or replaces) |
| `DELETE /api/classes/:code/materials/:id/notes/:noteId` | signed in | `204` |

A note is what the margin shows:

```json
{
  "id": 1765300000000,
  "selection": "stack frame",
  "context": "…text around the highlight…",
  "place": "Paragraph 4",
  "anchor": { "view": "notes", "start": { "block": 3, "offset": 52 }, "end": { "block": 3, "offset": 63 }, "y": 0.2 },
  "general": false,
  "messages": [{ "role": "assistant", "content": "…", "tier": "quick" }]
}
```

Store it as JSON, one row per user, material and note id. Limits worth enforcing: 200 notes per user per material,
20 KB per note. Only the note's owner can read or change it; teachers see questions through the dashboard instead.

The browser keeps its own copy too, so the margin opens instantly and works offline; the server copy is what moves
between devices.
