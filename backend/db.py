"""Durable SQLite persistence for the MediCard Python chatbot backend.

Stores chat conversations/messages, support tickets, refund ledger entries,
medicine/appointment reminders, RAG documents, and audit events.
All SQL queries are parameterized to prevent SQL injection.
"""

from __future__ import annotations

import json
import os
import secrets
import sqlite3
import threading
import time
from typing import Any

from medical_kb import BUILTIN_RAG_DOCS, tokenize

DEFAULT_DB_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "data", "medicard_chatbot.db"
)


def _now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


class ChatbotDB:
    def __init__(self, db_path: str | None = None) -> None:
        self.db_path = db_path or os.environ.get("MEDICARD_SQLITE_PATH") or DEFAULT_DB_PATH
        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()
        self._seed_rag_docs()

    def _init_schema(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            cur.executescript(
                """
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    actor TEXT NOT NULL,
                    portal TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    provider TEXT,
                    actions_json TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
                CREATE TABLE IF NOT EXISTS tickets (
                    id TEXT PRIMARY KEY,
                    subject TEXT NOT NULL,
                    description TEXT NOT NULL,
                    category TEXT NOT NULL,
                    priority TEXT NOT NULL,
                    status TEXT NOT NULL,
                    created_by TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS refunds (
                    id TEXT PRIMARY KEY,
                    reference_id TEXT NOT NULL,
                    amount REAL NOT NULL,
                    currency TEXT NOT NULL,
                    reason TEXT NOT NULL,
                    status TEXT NOT NULL,
                    requested_by TEXT NOT NULL,
                    decided_by TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS reminders (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    due_text TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    completed INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS rag_docs (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL,
                    tags_json TEXT NOT NULL,
                    content TEXT NOT NULL,
                    built_in INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS audit_events (
                    id TEXT PRIMARY KEY,
                    event_type TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            self._conn.commit()

    def _seed_rag_docs(self) -> None:
        now = _now_iso()
        with self._lock:
            cur = self._conn.cursor()
            for doc in BUILTIN_RAG_DOCS:
                cur.execute(
                    """
                    INSERT OR IGNORE INTO rag_docs (id, title, category, tags_json, content, built_in, updated_at)
                    VALUES (?, ?, ?, ?, ?, 1, ?)
                    """,
                    (
                        doc["id"],
                        doc["title"],
                        doc["category"],
                        json.dumps(doc["tags"]),
                        doc["content"],
                        now,
                    ),
                )
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    # ---------- Audit ----------
    def log_event(self, event_type: str, actor: str, payload: dict[str, Any]) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT INTO audit_events (id, event_type, actor, payload_json, created_at) VALUES (?, ?, ?, ?, ?)",
                (f"evt_{secrets.token_hex(6)}", event_type, actor[:80], json.dumps(payload), _now_iso()),
            )
            self._conn.commit()

    # ---------- Chat History ----------
    def save_turn(
        self,
        conversation_id: str,
        actor: str,
        portal: str,
        user_text: str,
        assistant_text: str,
        provider: str,
        actions: list[dict[str, Any]],
    ) -> None:
        now = _now_iso()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO conversations (id, actor, portal, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at
                """,
                (conversation_id[:80], actor[:80], portal[:20], now, now),
            )
            self._conn.execute(
                "INSERT INTO messages (id, conversation_id, role, content, provider, actions_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (f"m_{secrets.token_hex(6)}", conversation_id[:80], "user", user_text[:2000], "user", "[]", now),
            )
            self._conn.execute(
                "INSERT INTO messages (id, conversation_id, role, content, provider, actions_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    f"m_{secrets.token_hex(6)}",
                    conversation_id[:80],
                    "assistant",
                    assistant_text[:4000],
                    provider[:40],
                    json.dumps(actions),
                    now,
                ),
            )
            self._conn.commit()

    def get_history(self, conversation_id: str, limit: int = 30) -> list[dict[str, Any]]:
        limit = max(1, min(100, int(limit)))
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, role, content, provider, actions_json, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?",
                (conversation_id[:80], limit),
            ).fetchall()
        out = []
        for r in reversed(rows):
            try:
                actions = json.loads(r["actions_json"] or "[]")
            except Exception:
                actions = []
            out.append({
                "id": r["id"],
                "role": r["role"],
                "content": r["content"],
                "provider": r["provider"],
                "actions": actions,
                "createdAt": r["created_at"],
            })
        return out

    # ---------- RAG ----------
    def list_rag_docs(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM rag_docs ORDER BY built_in DESC, updated_at DESC").fetchall()
        return [
            {
                "id": r["id"],
                "title": r["title"],
                "category": r["category"],
                "tags": json.loads(r["tags_json"] or "[]"),
                "content": r["content"],
                "builtIn": bool(r["built_in"]),
                "updatedAt": r["updated_at"],
            }
            for r in rows
        ]

    def add_rag_doc(self, title: str, content: str, category: str = "custom", tags: list[str] | None = None, actor: str = "system") -> dict[str, Any]:
        clean_title = (title or "").strip()[:140]
        clean_content = (content or "").strip()[:8000]
        if not clean_title or len(clean_content) < 10:
            raise ValueError("Document title and content (at least 10 characters) are required.")
        doc_id = f"doc:custom-{secrets.token_hex(4)}"
        clean_tags = [str(t).strip().lower()[:32] for t in (tags or []) if str(t).strip()][:12]
        now = _now_iso()
        with self._lock:
            self._conn.execute(
                "INSERT INTO rag_docs (id, title, category, tags_json, content, built_in, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
                (doc_id, clean_title, (category or "custom")[:32], json.dumps(clean_tags), clean_content, now),
            )
            self._conn.commit()
        self.log_event("RAG_DOC_ADDED", actor, {"docId": doc_id, "title": clean_title})
        return {
            "id": doc_id,
            "title": clean_title,
            "category": (category or "custom")[:32],
            "tags": clean_tags,
            "content": clean_content,
            "builtIn": False,
            "updatedAt": now,
        }

    def delete_rag_doc(self, doc_id: str, actor: str = "system") -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM rag_docs WHERE id = ? AND built_in = 0", (doc_id,))
            self._conn.commit()
            deleted = cur.rowcount > 0
        if deleted:
            self.log_event("RAG_DOC_DELETED", actor, {"docId": doc_id})
        return deleted

    def retrieve_rag_docs(self, query: str, top_k: int = 3) -> list[dict[str, Any]]:
        tokens = tokenize(query)
        if not tokens:
            return []
        docs = self.list_rag_docs()
        scored: list[dict[str, Any]] = []
        for doc in docs:
            t_title = doc["title"].lower()
            t_tags = " ".join(doc["tags"]).lower()
            t_body = doc["content"].lower()
            score = 0.0
            for tok in tokens:
                if tok in t_title:
                    score += 4.0
                if tok in t_tags:
                    score += 3.0
                if tok in t_body:
                    score += 1.5
            if score >= 3.0:
                scored.append({
                    "docId": doc["id"],
                    "title": doc["title"],
                    "category": doc["category"],
                    "snippet": doc["content"][:600],
                    "score": round(score, 1),
                })
        scored.sort(key=lambda x: x["score"], reverse=True)
        return scored[:top_k]

    # ---------- Tickets ----------
    def list_tickets(self, actor: str | None = None, staff: bool = False) -> list[dict[str, Any]]:
        with self._lock:
            if staff or not actor:
                rows = self._conn.execute("SELECT * FROM tickets ORDER BY created_at DESC LIMIT 100").fetchall()
            else:
                rows = self._conn.execute(
                    "SELECT * FROM tickets WHERE created_by = ? ORDER BY created_at DESC LIMIT 100",
                    (actor,),
                ).fetchall()
        return [
            {
                "id": r["id"],
                "subject": r["subject"],
                "description": r["description"],
                "category": r["category"],
                "priority": r["priority"],
                "status": r["status"],
                "createdBy": r["created_by"],
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in rows
        ]

    def create_ticket(
        self,
        subject: str,
        description: str,
        category: str = "general",
        priority: str = "medium",
        actor: str = "patient",
    ) -> dict[str, Any]:
        clean_subj = (subject or "").strip()[:140]
        if not clean_subj:
            raise ValueError("Ticket subject is required.")
        clean_desc = (description or "Opened via MediCard Voice Assistant").strip()[:2000]
        cat = category if category in ("billing", "scheduling", "technical", "access", "general") else "general"
        prio = priority if priority in ("low", "medium", "high", "urgent") else "medium"
        now = _now_iso()
        tid = f"TKT-{secrets.token_hex(3).upper()}"
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO tickets (id, subject, description, category, priority, status, created_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?)
                """,
                (tid, clean_subj, clean_desc, cat, prio, actor[:80], now, now),
            )
            self._conn.commit()
        self.log_event("TICKET_CREATED", actor, {"ticketId": tid, "priority": prio, "category": cat})
        return {
            "id": tid,
            "subject": clean_subj,
            "description": clean_desc,
            "category": cat,
            "priority": prio,
            "status": "open",
            "createdBy": actor[:80],
            "createdAt": now,
            "updatedAt": now,
        }

    def update_ticket_status(self, ticket_id: str, status: str, actor: str) -> dict[str, Any]:
        if status not in ("open", "in_progress", "resolved", "closed"):
            raise ValueError("Invalid ticket status.")
        now = _now_iso()
        with self._lock:
            cur = self._conn.execute(
                "UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?",
                (status, now, ticket_id.strip()),
            )
            self._conn.commit()
            if cur.rowcount == 0:
                raise ValueError(f"Ticket {ticket_id} not found.")
            row = self._conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id.strip(),)).fetchone()
        self.log_event("TICKET_STATUS_UPDATED", actor, {"ticketId": ticket_id, "status": status})
        return {
            "id": row["id"],
            "subject": row["subject"],
            "description": row["description"],
            "category": row["category"],
            "priority": row["priority"],
            "status": row["status"],
            "createdBy": row["created_by"],
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    # ---------- Refunds ----------
    def list_refunds(self, actor: str | None = None, staff: bool = False) -> list[dict[str, Any]]:
        with self._lock:
            if staff or not actor:
                rows = self._conn.execute("SELECT * FROM refunds ORDER BY created_at DESC LIMIT 100").fetchall()
            else:
                rows = self._conn.execute(
                    "SELECT * FROM refunds WHERE requested_by = ? ORDER BY created_at DESC LIMIT 100",
                    (actor,),
                ).fetchall()
        return [
            {
                "id": r["id"],
                "referenceId": r["reference_id"],
                "amount": r["amount"],
                "currency": r["currency"],
                "reason": r["reason"],
                "status": r["status"],
                "requestedBy": r["requested_by"],
                "decidedBy": r["decided_by"],
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in rows
        ]

    def create_refund(
        self,
        reference_id: str,
        amount: float,
        currency: str = "INR",
        reason: str = "",
        actor: str = "patient",
    ) -> dict[str, Any]:
        ref = (reference_id or "").strip()[:64]
        rsn = (reason or "Requested via MediCard Voice Assistant").strip()[:1000]
        try:
            amt = float(amount)
        except Exception as exc:
            raise ValueError("Refund amount must be a valid number.") from exc
        if not ref:
            raise ValueError("Invoice or order reference ID is required.")
        if amt <= 0 or amt > 100000:
            raise ValueError("Refund amount must be between 0.01 and 100,000.")
        cur_code = "".join(c for c in (currency or "INR").upper() if c.isalpha())[:3] or "INR"
        now = _now_iso()
        rid = f"RFD-{secrets.token_hex(3).upper()}"
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO refunds (id, reference_id, amount, currency, reason, status, requested_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?)
                """,
                (rid, ref, round(amt, 2), cur_code, rsn, actor[:80], now, now),
            )
            self._conn.commit()
        self.log_event("REFUND_REQUESTED", actor, {"refundId": rid, "amount": round(amt, 2), "currency": cur_code})
        return {
            "id": rid,
            "referenceId": ref,
            "amount": round(amt, 2),
            "currency": cur_code,
            "reason": rsn,
            "status": "pending_approval",
            "requestedBy": actor[:80],
            "decidedBy": None,
            "createdAt": now,
            "updatedAt": now,
        }

    def decide_refund(self, refund_id: str, decision: str, actor: str, scopes: list[str]) -> dict[str, Any]:
        if decision not in ("approved", "rejected"):
            raise ValueError("Decision must be approved or rejected.")
        with self._lock:
            row = self._conn.execute("SELECT * FROM refunds WHERE id = ?", (refund_id.strip(),)).fetchone()
            if not row:
                raise ValueError(f"Refund {refund_id} not found.")
            if row["status"] != "pending_approval":
                raise ValueError(f"Refund {refund_id} is already {row['status']}.")
            has_high = "refunds:approve" in scopes or "records:read:full" in scopes or "*" in scopes
            if row["amount"] >= 100 and not has_high:
                raise PermissionError(
                    "Refunds of 100 or more require elevated administrator approval (refunds:approve scope)."
                )
            now = _now_iso()
            self._conn.execute(
                "UPDATE refunds SET status = ?, decided_by = ?, updated_at = ? WHERE id = ?",
                (decision, actor[:80], now, refund_id.strip()),
            )
            self._conn.commit()
            updated = self._conn.execute("SELECT * FROM refunds WHERE id = ?", (refund_id.strip(),)).fetchone()
        self.log_event(f"REFUND_{decision.upper()}", actor, {"refundId": refund_id, "amount": updated["amount"]})
        return {
            "id": updated["id"],
            "referenceId": updated["reference_id"],
            "amount": updated["amount"],
            "currency": updated["currency"],
            "reason": updated["reason"],
            "status": updated["status"],
            "requestedBy": updated["requested_by"],
            "decidedBy": updated["decided_by"],
            "createdAt": updated["created_at"],
            "updatedAt": updated["updated_at"],
        }

    # ---------- Reminders ----------
    def list_reminders(self, actor: str | None = None) -> list[dict[str, Any]]:
        with self._lock:
            if actor:
                rows = self._conn.execute(
                    "SELECT * FROM reminders WHERE actor = ? ORDER BY completed ASC, created_at DESC LIMIT 100",
                    (actor[:80],),
                ).fetchall()
            else:
                rows = self._conn.execute(
                    "SELECT * FROM reminders ORDER BY completed ASC, created_at DESC LIMIT 100"
                ).fetchall()
        return [
            {
                "id": r["id"],
                "title": r["title"],
                "dueText": r["due_text"],
                "kind": r["kind"],
                "actor": r["actor"],
                "completed": bool(r["completed"]),
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in rows
        ]

    def create_reminder(self, title: str, due_text: str = "Today", kind: str = "medicine", actor: str = "patient") -> dict[str, Any]:
        clean_title = (title or "").strip()[:160]
        if not clean_title:
            raise ValueError("Reminder title is required.")
        clean_due = (due_text or "Today").strip()[:80]
        clean_kind = kind if kind in ("medicine", "appointment", "water", "checkup", "general") else "general"
        now = _now_iso()
        rid = f"REM-{secrets.token_hex(3).upper()}"
        with self._lock:
            self._conn.execute(
                "INSERT INTO reminders (id, title, due_text, kind, actor, completed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
                (rid, clean_title, clean_due, clean_kind, actor[:80], now, now),
            )
            self._conn.commit()
        self.log_event("REMINDER_CREATED", actor, {"reminderId": rid, "kind": clean_kind, "dueText": clean_due})
        return {
            "id": rid,
            "title": clean_title,
            "dueText": clean_due,
            "kind": clean_kind,
            "actor": actor[:80],
            "completed": False,
            "createdAt": now,
            "updatedAt": now,
        }

    def toggle_reminder(self, reminder_id: str, completed: bool, actor: str) -> dict[str, Any]:
        now = _now_iso()
        with self._lock:
            cur = self._conn.execute(
                "UPDATE reminders SET completed = ?, updated_at = ? WHERE id = ?",
                (1 if completed else 0, now, reminder_id.strip()),
            )
            self._conn.commit()
            if cur.rowcount == 0:
                raise ValueError(f"Reminder {reminder_id} not found.")
            row = self._conn.execute("SELECT * FROM reminders WHERE id = ?", (reminder_id.strip(),)).fetchone()
        self.log_event("REMINDER_UPDATED", actor, {"reminderId": reminder_id, "completed": completed})
        return {
            "id": row["id"],
            "title": row["title"],
            "dueText": row["due_text"],
            "kind": row["kind"],
            "actor": row["actor"],
            "completed": bool(row["completed"]),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    def delete_reminder(self, reminder_id: str, actor: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM reminders WHERE id = ?", (reminder_id.strip(),))
            self._conn.commit()
            deleted = cur.rowcount > 0
        if deleted:
            self.log_event("REMINDER_DELETED", actor, {"reminderId": reminder_id})
        return deleted

    def stats(self) -> dict[str, int]:
        with self._lock:
            return {
                "ragDocs": int(self._conn.execute("SELECT COUNT(*) FROM rag_docs").fetchone()[0]),
                "messages": int(self._conn.execute("SELECT COUNT(*) FROM messages").fetchone()[0]),
                "tickets": int(self._conn.execute("SELECT COUNT(*) FROM tickets").fetchone()[0]),
                "refunds": int(self._conn.execute("SELECT COUNT(*) FROM refunds").fetchone()[0]),
                "reminders": int(self._conn.execute("SELECT COUNT(*) FROM reminders").fetchone()[0]),
            }
