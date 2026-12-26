# MediCard

**Live App:** [https://medixcard.netlify.app](https://medixcard.netlify.app)

MediCard is a multilingual healthcare companion built for **Patients**, **Doctors**, and **Hospitals**—designed to be simple, calm, and easy to use for older adults, families, travelers, and care teams.

> **Important Health Notice:** MediCard provides helpful health information, care coordination, and translation support—it does **not** replace a qualified doctor or provide a medical diagnosis. In an emergency, call your local emergency number immediately (**112** or **108** in India, **911** in the US/Canada, **999** in the UK).

## What MediCard Offers

- **Three Dedicated Experiences**
  - **Patient Portal:** Calm, high-contrast light theme with larger text and easy-to-tap buttons. Save your health summary (blood group, allergies, medications, conditions, emergency contact), track daily fitness streaks and analytics, view appointments, carry a QR Health Card, and access an offline emergency card.
  - **Doctor Desk:** Focused clinical workspace to view patient health summaries, manage appointments, review care notes, and translate conversations with patients.
  - **Hospital Center:** Operations view for verified hospitals with capacity info, facility invite codes for staff onboarding, and a live **Patients Directory** to view registered patient health details.
- **Medical & Care Assistant + Python Chatbot Backend**
  - Powered by **Groq** (`openai/gpt-oss-120b` for detailed/clinical guidance, `openai/gpt-oss-20b` for quick replies, and `qwen/qwen3.8-27b` fallback), with optional **Gemini (`gemini-2.5-flash`)** fallback and built-in grounded care guidance.
  - Includes a zero-dependency **Python 3.11 chatbot backend** in `/backend` (port `8090`, SQLite persistence) for RAG, deterministic automation, reminders, tickets, refunds, real OpenStreetMap hospital lookup, anti-hallucination guardrails, and prompt-injection blocking.
- **Voice Understanding & Translation Across All 22 Indian Languages + 4 Global Languages**
  - Uses **Groq Whisper (`whisper-large-v3-turbo` with `whisper-large-v3` fallback)** trained with multilingual Indian medical vocabulary, plus browser SpeechRecognition and smart regional Indic TTS voice fallbacks.
  - Understands **all 22 Scheduled Languages of India**, English, Spanish, French, German, Japanese, and code-mixed speech (**Hinglish/Tanglish/Banglish**) for emergencies, reminders, hospital search, language switching, health reads, and inline translation.
- **Real OpenStreetMap Hospital Lookup (Anti-Hallucination)**
  - Hospital, clinic, and pharmacy searches query live **OpenStreetMap Nominatim + Overpass API** data instead of letting an LLM guess names, addresses, or phone numbers.
- **Offline Emergency Card & Travel Aid**
  - Keep emergency numbers, dual time zones, show-to-doctor phrases, and your personal emergency card accessible even without internet access.

## Configuration

Copy `.env.example` to your server environment (never commit real `.env` files or API keys):

- `GROQ_API_KEY` — Enables live Groq Whisper speech-to-text, medical chat, and translation across 27 languages.
- `GEMINI_API_KEY` — Optional secondary LLM fallback.
- `PYTHON_BACKEND_URL` — Defaults to `http://127.0.0.1:8090` for the Python chatbot backend.
- `VITE_GOOGLE_MAPS_API_KEY` — Optional; OpenStreetMap hospital search works without it.

To run locally:

```bash
# Terminal 1: Python chatbot backend (stdlib only, no pip install needed)
python3 backend/chatbot_server.py

# Terminal 2: Next.js frontend
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
