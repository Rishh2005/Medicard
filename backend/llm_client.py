"""Optional external LLM & Whisper client using pure Python stdlib urllib.

Reads GROQ_API_KEY and GEMINI_API_KEY strictly from environment variables.
Never hardcodes any key or secret. Returns None gracefully when unconfigured
so the chatbot works 100% offline/locally too.
"""

from __future__ import annotations

import json
import os
import secrets
import urllib.error
import urllib.request
from typing import Any

from medical_kb import get_lang_meta

GROQ_CHAT_FAST_MODEL = os.environ.get("GROQ_FAST_MODEL", "openai/gpt-oss-20b")
GROQ_CHAT_SMART_MODEL = os.environ.get("GROQ_SMART_MODEL", "openai/gpt-oss-120b")
GROQ_CHAT_FALLBACK_MODEL = os.environ.get("GROQ_FALLBACK_MODEL", "qwen/qwen3.8-27b")
GROQ_WHISPER_MODEL = os.environ.get("GROQ_WHISPER_MODEL", "whisper-large-v3-turbo")
GROQ_WHISPER_FALLBACK_MODEL = "whisper-large-v3"

# Whisper accepts standard ISO-639-1 codes; omit unsupported minority codes so auto-detect works cleanly.
WHISPER_LANG_CODES = {
    "en", "hi", "bn", "te", "mr", "ta", "ur", "gu", "kn", "ml",
    "pa", "as", "ne", "sd", "sa", "es", "fr", "de", "ja",
}

SILENCE_HALLUCINATIONS = {
    "thank you", "thank you.", "thanks", "thanks.",
    "thanks for watching", "thanks for watching.",
    "you", "you.", "bye", "bye.", "...", ".",
}

MULTILINGUAL_WHISPER_PROMPT = (
    "MediCard medical voice: hospital, doctor, ambulance, chest pain, fever, BP, blood group, allergy, medicine, QR card, "
    "अस्पताल, डॉक्टर, सीने में दर्द, बुखार, दवा, एम्बुलेंस, ब्लड ग्रुप, एलर्जी, "
    "হাসপাতাল, மருத்துவர், ஆஸ்பத்திரி, ఆసుపత్రి, डॉक्टरांची, દવાખાનું."
)


def get_groq_key() -> str:
    return (os.environ.get("GROQ_API_KEY") or "").strip()


def get_gemini_key() -> str:
    return (os.environ.get("GEMINI_API_KEY") or "").strip()


def is_groq_configured() -> bool:
    return bool(get_groq_key())


def is_gemini_configured() -> bool:
    return bool(get_gemini_key())


def select_groq_model(message: str) -> str:
    words = len((message or "").split())
    lower = (message or "").lower()
    hard_words = (
        "explain", "compare", "summarize", "refund", "ticket", "medicine",
        "symptom", "schedule", "translate", "pain", "fever", "chest",
        "breath", "allergy", "blood", "hospital", "doctor", "दर्द", "बुखार", "अस्पताल", "डॉक्टर",
    )
    if words > 16 or any(w in lower for w in hard_words):
        return GROQ_CHAT_SMART_MODEL
    return GROQ_CHAT_FAST_MODEL


def _call_single_groq_chat(
    api_key: str,
    model: str,
    messages: list[dict[str, str]],
    temperature: float,
    max_tokens: int,
    timeout: float,
) -> dict[str, str] | None:
    is_gpt_oss = model.startswith("openai/gpt-oss")
    body_obj: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max(max_tokens, 900) if is_gpt_oss else max_tokens,
    }
    if is_gpt_oss:
        body_obj["reasoning_effort"] = "low"

    payload = json.dumps(body_obj).encode("utf-8")
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "MediCardPythonBackend/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        content = (((data.get("choices") or [{}])[0]).get("message") or {}).get("content") or ""
        text = str(content).strip()
        if text:
            return {"text": text, "model": str(data.get("model") or model), "provider": "groq"}
    except Exception:
        return None
    return None


def groq_chat(
    messages: list[dict[str, str]],
    model: str | None = None,
    temperature: float = 0.35,
    max_tokens: int = 900,
    timeout: float = 14.0,
) -> dict[str, str] | None:
    api_key = get_groq_key()
    if not api_key:
        return None
    primary = model or GROQ_CHAT_SMART_MODEL
    candidates: list[str] = []
    for cand in (primary, GROQ_CHAT_FAST_MODEL, GROQ_CHAT_FALLBACK_MODEL):
        if cand and cand not in candidates:
            candidates.append(cand)
    for chosen in candidates:
        res = _call_single_groq_chat(api_key, chosen, messages, temperature, max_tokens, timeout)
        if res:
            return res
    return None


def groq_translate(text: str, source_lang: str, target_lang: str) -> dict[str, str] | None:
    if not is_groq_configured():
        return None
    src_name = get_lang_meta(source_lang)["label"]
    tgt_name = get_lang_meta(target_lang)["label"]
    sys_msg = (
        f"Translate the user's healthcare message from {src_name} to natural, respectful {tgt_name}. "
        "Preserve medicine names, doses, numbers, blood groups, and symptoms faithfully. "
        'Reply strictly as valid JSON: {"translatedText":"...","phoneticNote":"..."} '
        "(phoneticNote in simple Latin letters for Indic/Japanese scripts, empty string otherwise)."
    )
    res = groq_chat(
        [{"role": "system", "content": sys_msg}, {"role": "user", "content": text}],
        model=GROQ_CHAT_SMART_MODEL,
        temperature=0.15,
        max_tokens=900,
    )
    if not res:
        return None
    raw = res["text"]
    try:
        start = raw.find("{")
        end = raw.rfind("}")
        if start != -1 and end != -1:
            parsed = json.loads(raw[start : end + 1])
            tr = str(parsed.get("translatedText") or "").strip()
            if tr:
                return {
                    "translatedText": tr,
                    "phoneticNote": str(parsed.get("phoneticNote") or "").strip(),
                    "model": res["model"],
                }
    except Exception:
        pass
    return {"translatedText": raw, "phoneticNote": "", "model": res["model"]}


def _transcribe_with_model(
    api_key: str,
    model_name: str,
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    language_hint: str,
    timeout: float,
) -> dict[str, str] | None:
    boundary = f"----MediCardBoundary{secrets.token_hex(8)}"
    parts: list[bytes] = []

    def add_field(name: str, value: str) -> None:
        parts.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
            f"{value}\r\n".encode("utf-8")
        )

    add_field("model", model_name)
    add_field("response_format", "verbose_json")
    add_field("temperature", "0")
    add_field("prompt", MULTILINGUAL_WHISPER_PROMPT)

    norm_hint = (language_hint or "").split("-")[0].strip().lower()
    if norm_hint and norm_hint != "auto" and norm_hint in WHISPER_LANG_CODES:
        add_field("language", norm_hint)

    safe_name = filename.replace('"', "").replace("\r", "").replace("\n", "") or "speech.webm"
    parts.append(
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{safe_name}"\r\n'
        f"Content-Type: {content_type or 'audio/webm'}\r\n\r\n".encode("utf-8")
    )
    parts.append(audio_bytes)
    parts.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))
    body = b"".join(parts)

    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "User-Agent": "MediCardPythonBackend/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        raw_text = str(data.get("text") or "").strip()
        segs = data.get("segments") if isinstance(data.get("segments"), list) else []
        avg_no_speech = (
            sum(float(s.get("no_speech_prob") or 0.0) for s in segs if isinstance(s, dict)) / len(segs)
            if segs
            else 0.0
        )
        detected = str(data.get("language") or norm_hint or "en").lower()
        if (
            not raw_text
            or (segs and avg_no_speech >= 0.72)
            or (avg_no_speech >= 0.42 and raw_text.lower() in SILENCE_HALLUCINATIONS)
        ):
            return {"text": "", "detectedLanguage": detected, "model": model_name}
        return {"text": raw_text, "detectedLanguage": detected, "model": model_name}
    except Exception:
        return None


def groq_transcribe_audio(
    audio_bytes: bytes,
    filename: str = "speech.webm",
    content_type: str = "audio/webm",
    language_hint: str = "auto",
    timeout: float = 20.0,
) -> dict[str, str] | None:
    api_key = get_groq_key()
    if not api_key or not audio_bytes:
        return None

    for model_name in (GROQ_WHISPER_MODEL, GROQ_WHISPER_FALLBACK_MODEL):
        res = _transcribe_with_model(
            api_key, model_name, audio_bytes, filename, content_type, language_hint, timeout
        )
        if res is not None:
            return res
    return None


def gemini_chat(
    prompt: str,
    system_instruction: str,
    model: str = "gemini-2.5-flash",
    timeout: float = 12.0,
) -> dict[str, str] | None:
    api_key = get_gemini_key()
    if not api_key:
        return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = json.dumps({
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.35, "maxOutputTokens": 650},
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json", "User-Agent": "MediCardPythonBackend/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        cands = data.get("candidates") or []
        parts = ((cands[0].get("content") or {}).get("parts") or []) if cands else []
        text = "".join(str(p.get("text") or "") for p in parts).strip()
        if text:
            return {"text": text, "model": model, "provider": "gemini"}
    except Exception:
        return None
    return None
