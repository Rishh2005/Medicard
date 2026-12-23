# MediCard

**Live App:** [https://medixcard.netlify.app](https://medixcard.netlify.app)

MediCard is a multilingual healthcare companion built for **Patients**, **Doctors**, and **Hospitals**—designed to be simple, calm, and easy to use for older adults, families, travelers, and care teams.

> **Important Health Notice:** MediCard provides helpful health information, care coordination, and translation support—it does **not** replace a qualified doctor or provide a medical diagnosis. In an emergency, call your local emergency number immediately (**112** or **108** in India, **911** in the US/Canada, **999** in the UK).

## What MediCard Offers

- **Three Dedicated Experiences**
  - **Patient Portal:** Calm, high-contrast light theme with larger text and easy-to-tap buttons. Save your basic health summary (blood group, allergies, medications, conditions, emergency contact), prepare for checkups, view appointments, and carry an offline emergency card.
  - **Doctor Desk:** Focused clinical workspace to view patient health summaries, manage appointments, review care notes, and translate conversations with patients.
  - **Hospital Center:** Operations view for verified hospitals with capacity info, facility invite codes for staff onboarding, and a live **Patients Directory** to view registered patient health details.
- **Medical & Care Assistant**
  - Powered by **Groq** fast medical-care language models (`llama-3.3-70b-versatile` for detailed explanations and `llama-3.1-8b-instant` for quick everyday questions), with calm plain-language replies and built-in read-aloud audio so older users can listen comfortably.
  - Falls back smoothly to Gemini or built-in care guidance whenever a key is not configured.
- **Voice Translation Across 22 Indian Languages + International**
  - Speak naturally into your microphone and hear the translation aloud for a doctor, nurse, or pharmacy staff.
  - Uses **Groq Whisper (`whisper-large-v3-turbo`)** for accurate multilingual speech-to-text plus medical-aware translation, with browser speech fallback when offline or unavailable.
  - Supports **all 22 Scheduled Languages of India** (Hindi, Bengali, Telugu, Marathi, Tamil, Urdu, Gujarati, Kannada, Malayalam, Odia, Punjabi, Assamese, Maithili, Santali, Kashmiri, Nepali, Konkani, Sindhi, Dogri, Manipuri, Bodo, Sanskrit) plus English, Spanish, French, German, and Japanese.
- **Offline Emergency Card & Travel Aid**
  - Keep emergency numbers, dual time zones, show-to-doctor phrases, and your personal emergency card accessible even without internet access.
- **Appointments & Care Network Map**
  - Schedule visits, locate nearby hospitals and pharmacies on the map, and keep follow-up tasks organized in one place.

## Privacy & Security

- Patients only ever see their **own** health profile. Registered patient directories are strictly restricted to **verified hospitals and doctors**.
- API keys are read strictly on the server via environment variables and are never exposed in the browser.
- Offline support never caches private health records, login sessions, or API responses in the service worker.

## Configuration

Set the following environment variables in your hosting platform (e.g., Netlify, Cloud Run, or local `frontend/.env.local`):

- `GROQ_API_KEY` — Required for the Groq Medical Assistant and Whisper Voice Translator.
- `GEMINI_API_KEY` — Optional fallback AI provider.
- `VITE_GOOGLE_MAPS_API_KEY` — Optional, enables interactive maps in Find Hospitals.

To run locally:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Safety & Verification

- Hospital accounts require a verification code or invite code issued by a verified facility.
- Never commit `.env` files or API keys to version control.
