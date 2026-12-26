# MediCard Python Chatbot, Voice & Automation Backend

Zero-dependency Python 3.11 server powering the MediCard chatbot, voice translation, SQLite persistence, real OpenStreetMap hospital lookup, anti-hallucination guardrails, and role-checked automation.

## Run locally (no pip installs needed)

```bash
python3 backend/chatbot_server.py
```

By default it runs at `http://127.0.0.1:8090` and stores tickets, refunds, reminders, conversations, RAG documents, and audit logs durably in `backend/data/medicard_chatbot.db`.

## Run automated tests

```bash
python3 backend/test_chatbot.py
```

## Optional environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PYTHON_PORT` | `8090` | Server port |
| `PYTHON_HOST` | `127.0.0.1` | Bind address |
| `MEDICARD_SQLITE_PATH` | `backend/data/medicard_chatbot.db` | SQLite database file |
| `GROQ_API_KEY` | _(optional)_ | Enables live Groq Whisper speech transcription and fast AI chat/translation |
| `GEMINI_API_KEY` | _(optional)_ | Optional secondary AI fallback |

When no external API keys are set, the backend automatically uses its built-in medical care guide, 22+ multilingual offline phrasebook, OpenStreetMap locator, SQLite automation, and browser speech recognition.

## Endpoints

- `GET /health` — Server status, active provider, SQLite counts
- `GET /api/voice` — Voice capability (`voiceReady`, engine, language & phrase counts)
- `POST /api/voice` — Multipart Whisper transcription (if configured) or JSON translation
- `POST /api/agent` — Unified voice/chat agent (safety, translation, OSM hospital lookup, automation, RAG, anti-hallucination)
- `POST /api/chat` — Care Coordinator chat endpoint
- `GET/POST /api/actions` — Durable tickets, refunds, and reminders (accepts both flat and nested payloads; patient vs staff RBAC)
- `GET/POST/PATCH/DELETE /api/reminders` — Medicine & appointment reminder CRUD
- `GET/POST/DELETE /api/rag` — Verified knowledge base search & document management
- `GET /api/history?sessionId=...` — Persisted conversation history
- `GET /api/eval` — Built-in guardrail, anti-hallucination, RAG, RBAC, and automation evaluation suite

## Connecting the Next.js frontend

Set `PYTHON_BACKEND_URL=http://127.0.0.1:8090` in the frontend environment. When the Python backend is reachable, the Next.js `/api/ai/*` routes forward automatically to it; when unreachable, they fall back cleanly to the built-in in-process handlers.
