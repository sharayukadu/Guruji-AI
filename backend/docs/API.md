# Guruji AI — API & Frontend Integration Contract (v2)

Base URL (dev): `http://localhost:8000` · REST prefix `/api/v1` · Interactive docs: `/docs` · Schema: `/openapi.json`
Generate the typed TS client in Phase 3 from `/openapi.json` (the WebSocket and SSE parts are documented here).

## Conventions
- **Auth:** `Authorization: Bearer <access_token>` (15 min). The **refresh token is an httpOnly cookie** (`guruji_refresh`, path `/api/v1/auth`), so every call to `/auth/*` must use `credentials: "include"`.
- **Session restore on page load:** call `POST /auth/refresh` → new access token + user. Keep the access token **in memory only**. On any `401` with `code: token_expired`, call refresh once and retry; if refresh fails, go to Login ("session expired").
- **Errors:** always `{"error":{"code","message","request_id","details?"}}`. `message` is safe to show to users. Validation errors are `422` with `details:[{field,message}]`.
- **IDs:** UUIDs. Another user's resource always returns `404` (never `403`).
- **Roles:** `student | teacher | parent`. The role is chosen at signup/login — never inferred from the email.
- **Avatar:** `user.avatar` always equals `user.role` → show the matching built-in illustration.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/signup` | Body below. `201` + `{access_token, expires_in, user}` + cookie |
| POST | `/auth/login` | `{email, password, role, account_id?}`. `409 multiple_accounts` (`details:[{id,name,nickname}]`) → show "Which account?" then resend with `account_id` |
| POST | `/auth/refresh` | cookie → new tokens (rotating). `401 session_expired` |
| POST | `/auth/logout` | `204`, clears cookie. Also clear all client caches |
| GET | `/auth/me` | current user |

Signup body — common: `role, name, nickname?, email, phone?, password (≥8, letter+digit), consent_accepted (must be true)`
- student: `board, class_level (1-12), medium` + optional `preferred_subjects[], learning_preferences, response_language`
- teacher: `board` + optional `teaching_classes[], response_language`
- parent: nothing else (extra fields → 422)
- A student may use a parent's email. `409 account_exists` only if email+role+name all match an existing account.
- Options (boards, mediums, languages, voices): `GET /meta/options` (public).

## Profile & Settings
| Method | Path |
|---|---|
| GET/PATCH | `/users/me` — role-aware; fields not valid for your role → `422 field_not_allowed` |
| POST | `/users/me/password` `{current_password,new_password}` → 204 (signs out other devices) |
| DELETE | `/users/me` `{password}` → 204 (**deletes all data**; clear client state) |
| GET/PATCH | `/settings` — `response_language (en/hi/mr; not for parents), voice_en, voice_hi, voice_mr, speaking_speed 0.7–1.3, theme light/dark` |

Academic **medium** (profile) and AI **response language** (settings) are separate. Voice ids come from `/voice/voices`; each `voice_xx` must belong to language `xx`.
`speaking_speed` is applied by the frontend player (`audio.playbackRate`) for Read Aloud and voice mode.

## Chats
| Method | Path | Notes |
|---|---|---|
| GET | `/chats?q=&limit=&before=` | `{items:[{id,title,created_at,last_message_at}], next_cursor}`; pass `next_cursor` as `before`. `q` searches titles **and** message text (Devanagari OK) |
| POST | `/chats` | creates an empty chat (title "New chat"). **Create lazily on first send**, not on every New Chat click |
| GET | `/chats/{id}` | with `messages[]` |
| PATCH | `/chats/{id}` `{title}` | renames **only** the title |
| DELETE | `/chats/{id}` | 204; confirm in UI first |
| POST | `/chats/{id}/messages` | `{content (≤4000), input_mode: "text"|"voice"}` → **SSE** |
| POST | `/chats/{id}/messages/{mid}/regenerate` | the last message only (`409 not_last_reply`): an assistant reply is replaced; a trailing *user* message (answer failed) is simply retried → **SSE** |
| PUT | `/chats/{id}/messages/{mid}/feedback` | `{value: -1|0|1, note?}` assistant messages only |

The title is auto-set from the first message. Copy and Read Aloud are client/TTS features (no endpoint beyond `/voice/tts`).

### SSE stream (use `fetch` + `ReadableStream`, not `EventSource`, because of the auth header)
```
event: user_message   data: {"id": "<uuid>"}            (not sent on regenerate)
event: delta          data: {"text": "chunk"}           (repeat; append to the bubble)
event: done           data: {"message_id": "<uuid>", "safety": null | "distress" | "injection" | ...}
event: error          data: {"code": "ai_unavailable"|"ai_quota", "message": "..."}   (no assistant message is stored)
```
`safety: "distress"` → the reply is a caring message with helplines; render it normally (optionally with a calm card style).
Pre-stream failures are normal HTTP errors: `429 daily_limit | rate_limited`, `404`, `503 ai_not_configured`.

## Practice & Quiz (identical for all roles)
| Method | Path | Notes |
|---|---|---|
| POST | `/practice` | `{subject, topic, difficulty: easy|medium|hard, num_questions 1–20, class_level?}` → questions **with** `correct_index` + `explanation` |
| POST | `/quizzes` | same body → `{id, questions:[{index,question,options[4]}]}` — **no answers** |
| GET | `/quizzes/{id}` | quiz (+`submitted`) |
| POST | `/quizzes/{id}/submit` | `{answers:[0-3|null,…]}` (one per question; `null` = skipped) → `{score,total,percentage,review[]}`; resubmit → `409` |
| GET | `/quizzes/{id}/result` | review again; `409 not_submitted` before submit |

`class_level` is used **only for Teachers and Parents** (decision D3: show an optional Class dropdown for them only). Students always use their saved class/board.
Generation takes ~3–15 s: show a loading state. Errors: `502 bad_ai_output` (offer "Try again"), `503 ai_quota`.

## Voice
| Method | Path | Notes |
|---|---|---|
| GET | `/voice/voices` | the 6 voices `{id,name,language,description}` |
| POST | `/voice/tts` | `{text ≤3000, language?}` → `audio/wav` (Read Aloud; cached server-side). `501` if provider can't |
| POST | `/voice/transcribe` | multipart `file` (audio/*, ≤5 MB) + `language` → `{text}`. Fallback for voice typing; show the text **editable** before sending |
| POST | `/voice/ticket` | `{language?, conversation_id?}` → `{ticket, ws_path, language, voice, max_session_seconds, audio}` |
| WS | `/api/v1/voice/live?ticket=…` | continuous conversation (below) |

### Live voice WebSocket protocol
1. `POST /voice/ticket` (needs access token) → connect to `ws://host:8000/api/v1/voice/live?ticket=<ticket>` within 60 s. **A ticket works once.** Close codes: `4401` bad/used ticket, `4403` bad Origin.
2. **Browser → server**
   - *binary*: mic audio, **16 kHz, 16-bit little-endian PCM, mono**, ~100 ms frames (capture with an AudioWorklet; request `echoCancellation`, `noiseSuppression`).
   - *text JSON*: `{"type":"pause"}` · `{"type":"resume"}` · `{"type":"end"}`
3. **Server → browser**
   - *binary*: Guruji's speech, **24 kHz, 16-bit LE PCM, mono** → queue into an `AudioContext`.
   - *text JSON* `type`:
     - `state` — `state: listening | speaking | paused | reconnecting` (drive the UI orb)
     - `transcript` — `{role: user|assistant, text}` incremental fragments (optional live transcript)
     - `interrupted` — **user barged in: immediately stop and flush all queued/playing audio**
     - `conversation` — `{id}` the chat this call is saved to (appears in Recents)
     - `support` — `{message}` the user said something worrying; show a calm help card
     - `limit` — session/day time limit reached; `error` — `{code,message}`; `ended` — `{seconds, conversation_id}` (final)
4. Sessions are capped (`max_session_seconds`); provider rollovers are handled by the server (you'll just see `reconnecting` → `listening`).
5. Mic permission denied / WebSocket failure must show a clear message and a "Use typing instead" path.
6. Turns are saved to the conversation automatically (`input_mode:"voice"`).

## Limits (per user, per UTC day; configurable)
chat 300 msgs · practice+quiz 40 · read-aloud 300 · voice 60 min. Over the limit → `429 daily_limit` with a friendly message. Failed AI calls don't count.

## Privacy
Signup requires `consent_accepted:true` (stored with version+time). `DELETE /users/me` removes everything. Logs never contain message text or tokens.


## Study Material (private library + RAG)
All routes need the access token and are scoped to the signed-in user (another user's ids return `404 material_not_found`). Forms are `multipart/form-data`.

| Method | Path | Notes |
|---|---|---|
| GET | `/study/materials?q=&board=&class_level=&subject=&limit=&offset=` | `{items, total}`, newest first. `q` searches chapter, subject, file name and the saved text. Items carry a 180-char `preview`, no full text. |
| POST | `/study/materials` | fields: `board`, `class_level` (1-12), `subject`, `chapter`, optional `text`, optional `pdf` (file). **At least one valid source** (text >= 30 chars or a PDF with readable text) else `422 content_required / content_too_short / pdf_no_text`. 201 -> detail |
| GET | `/study/materials/{id}` | detail: summary + `text` (pasted) + `pdf_pages` (extracted text per page) |
| PUT | `/study/materials/{id}` | full update. `text` replaces the pasted text (empty = none); the saved PDF is kept unless a new `pdf` is sent or `remove_pdf=true`. Content is re-chunked/re-embedded only if it changed. Must still leave one valid source. |
| DELETE | `/study/materials/{id}` | 204. Chunks and this material's Q&A threads are deleted too. |
| POST | `/study/materials/{id}/chats` | start a Q&A thread (a normal conversation tied to the material) -> `{id,title,...}` |
| GET | `/study/materials/{id}/chats` | the material's threads, newest first |

**Asking questions:** use the normal `POST /chats/{thread_id}/messages` (SSE), `.../regenerate` and `.../feedback`. Because the conversation has a `material_id`, the server retrieves passages from *that* material only, puts them in the prompt and instructs the model to answer only from them. Study threads are excluded from `GET /chats` (Recents) and chat search.

Errors (`{error:{code,message}}`): `pdf_invalid`, `pdf_unreadable`, `pdf_encrypted`, `pdf_no_text`, `pdf_too_many_pages` (422), `pdf_too_large`, `content_too_large` (413), `library_full` (409), `content_required`, `content_too_short`, `validation_error` (422), `material_not_found` (404).
Limits (env, see `.env.example`): `STUDY_MAX_PDF_MB=10`, `STUDY_MAX_PDF_PAGES=300`, `STUDY_MAX_CHARS=400000`, `STUDY_MAX_MATERIALS=100`, `STUDY_MIN_CHARS=30`.
`GET /meta/options` now also returns `subjects`.
