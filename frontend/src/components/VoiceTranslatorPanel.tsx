"use client";

import {
  ArrowLeftRight,
  Check,
  Copy,
  Maximize2,
  Mic,
  Minimize2,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ALL_LANGUAGES,
  ENGLISH_LANGUAGE,
  INDIAN_LANGUAGES,
  INTL_LANGUAGES,
  getLanguageMeta,
  type AppLanguage,
} from "@/lib/i18n/languages";
import { useMediCard } from "./MediCardProvider";

interface VoiceResult {
  transcript?: string;
  translatedText?: string;
  phoneticNote?: string;
  detectedLanguage?: string;
  fallback?: string;
  message?: string;
  error?: string;
}

const QUICK_HEALTH_PHRASES = [
  "I need a doctor right away.",
  "I am having pain in my chest.",
  "I have difficulty breathing.",
  "I am allergic to penicillin.",
  "I take blood pressure medicine every morning.",
  "Please call my family emergency contact.",
  "Where is the nearest pharmacy?",
  "Can you write down my medicine dose clearly?",
];

const SPEECH_LANG_MAP: Record<string, string> = {
  en: "en-IN",
  hi: "hi-IN",
  bn: "bn-IN",
  te: "te-IN",
  mr: "mr-IN",
  ta: "ta-IN",
  ur: "ur-IN",
  gu: "gu-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  or: "or-IN",
  pa: "pa-IN",
  as: "as-IN",
  ne: "ne-NP",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  ja: "ja-JP",
};

function getSpeechLang(code: string): string {
  return SPEECH_LANG_MAP[code] || code || "en-IN";
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function VoiceTranslatorPanel({ compact = false }: { compact?: boolean }) {
  const { preferredLanguage } = useMediCard();

  const [sourceLang, setSourceLang] = useState<string>(preferredLanguage || "en");
  const [targetLang, setTargetLang] = useState<string>(preferredLanguage === "hi" ? "en" : "hi");
  const [spokenText, setSpokenText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [phoneticNote, setPhoneticNote] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const browserRecognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      stopMediaStream();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function stopMediaStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }

  function swapLanguages() {
    const prevSource = sourceLang;
    const prevTarget = targetLang;
    setSourceLang(prevTarget);
    setTargetLang(prevSource);
    if (translatedText) {
      setSpokenText(translatedText);
      setTranslatedText(spokenText);
      setPhoneticNote("");
    }
  }

  function startBrowserSpeechFallback() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setNotice("Microphone speech recognition is not supported on this browser. Please type your message below.");
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = getSpeechLang(sourceLang);
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const heard = event.results?.[0]?.[0]?.transcript?.trim() || "";
      if (heard) {
        setSpokenText(heard);
        void translateText(heard, sourceLang, targetLang);
      }
    };
    recognition.onerror = () => {
      setIsRecording(false);
      setNotice("Could not hear clearly. Please check microphone permission or type below.");
    };
    recognition.onend = () => {
      setIsRecording(false);
    };

    browserRecognitionRef.current = recognition;
    setIsRecording(true);
    setNotice("Listening… speak clearly, then pause.");
    recognition.start();
  }

  async function toggleRecording() {
    setNotice("");

    if (isRecording) {
      if (browserRecognitionRef.current) {
        try {
          browserRecognitionRef.current.stop();
        } catch {
          // ignore
        }
        browserRecognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    // Prefer MediaRecorder -> Groq Whisper for high accuracy across Indian languages
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;
        audioChunksRef.current = [];

        const candidates = [
          { mime: "audio/webm;codecs=opus", ext: "webm" },
          { mime: "audio/webm", ext: "webm" },
          { mime: "audio/mp4", ext: "m4a" },
          { mime: "audio/ogg;codecs=opus", ext: "ogg" },
        ];
        const chosen = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime));
        const mimeType = chosen?.mime || "";
        const ext = chosen?.ext || "webm";

        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          stopMediaStream();
          const blob = new Blob(audioChunksRef.current, { type: mimeType || "audio/webm" });
          if (blob.size > 200) {
            void uploadAudioForTranslation(blob, ext);
          } else {
            setNotice("Recording too short. Tap Speak, speak clearly, then tap Stop.");
          }
        };

        recorder.start();
        setIsRecording(true);
        setNotice("Listening… tap Stop when you finish speaking.");
        return;
      } catch (err) {
        stopMediaStream();
        const errName =
          err && typeof err === "object" && "name" in err
            ? String((err as { name: string }).name)
            : "";
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          setNotice("Microphone access was blocked. Allow microphone permission in your browser bar and try again.");
          return;
        }
        startBrowserSpeechFallback();
        return;
      }
    }

    startBrowserSpeechFallback();
  }

  async function uploadAudioForTranslation(blob: Blob, ext = "webm") {
    setIsProcessing(true);
    setNotice("Understanding your voice and translating…");
    try {
      const form = new FormData();
      form.append("audio", blob, `voice.${ext}`);
      form.append("sourceLang", sourceLang);
      form.append("targetLang", targetLang);

      const res = await fetch("/api/ai/voice", {
        method: "POST",
        body: form,
        cache: "no-store",
      });
      const data = (await res.json()) as VoiceResult;

      if (data.fallback === "browser_speech") {
        setNotice(
          data.message ||
            data.error ||
            "Tap Speak again using your device microphone, or type your message below."
        );
        return;
      }

      if (!res.ok || data.error) {
        setNotice(data.error || "Could not translate that recording. Please try speaking again.");
        return;
      }

      if (data.transcript) setSpokenText(data.transcript);
      if (data.translatedText) setTranslatedText(data.translatedText);
      setPhoneticNote(data.phoneticNote || "");
      setNotice("");
    } catch {
      setNotice("Could not reach the translation service. Check your connection or type below.");
    } finally {
      setIsProcessing(false);
    }
  }

  async function translateText(textToTranslate?: string, fromLang?: string, toLang?: string) {
    const cleanText = (textToTranslate ?? spokenText).trim();
    if (!cleanText) {
      setNotice("Type or speak a sentence first.");
      return;
    }
    const from = fromLang ?? sourceLang;
    const to = toLang ?? targetLang;

    setIsProcessing(true);
    setNotice("");
    try {
      const res = await fetch("/api/ai/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "translate",
          text: cleanText,
          sourceLang: from,
          targetLang: to,
        }),
        cache: "no-store",
      });
      const data = (await res.json()) as VoiceResult;

      if (data.fallback === "local_phrasebook") {
        setTranslatedText(cleanText);
        setPhoneticNote("");
        setNotice(
          data.message ||
            "Translation service is not active yet. Use the Emergency Phrasebook for instant offline cards."
        );
        return;
      }

      if (!res.ok || data.error) {
        setNotice(data.error || "Translation is temporarily busy. Please try again.");
        return;
      }

      setTranslatedText(data.translatedText || cleanText);
      setPhoneticNote(data.phoneticNote || "");
    } catch {
      setNotice("You appear to be offline. Please use the Travel & Emergency offline phrases.");
    } finally {
      setIsProcessing(false);
    }
  }

  function speakText(text: string, langCode: string) {
    if (!text.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) {
      setNotice("Read-aloud audio is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = getSpeechLang(langCode);
    utterance.rate = 0.88; // Slightly slower & clearer for older adults
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }

  async function copyTranslation() {
    if (!translatedText) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  const targetMeta = getLanguageMeta(targetLang as AppLanguage);
  const sourceMeta = getLanguageMeta(sourceLang as AppLanguage);
  const isUnknownCode = !ALL_LANGUAGES.some((l) => l.code === targetLang);

  return (
    <div className={`voice-translator-card ${compact ? "is-compact" : ""}`}>
      <div className="voice-lang-bar">
        <label className="voice-lang-field">
          <span>I speak</span>
          <select
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            aria-label="Source language"
          >
            <option value={ENGLISH_LANGUAGE.code}>English</option>
            <optgroup label="Indian Languages (22)">
              {INDIAN_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} — {l.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="International">
              {INTL_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} — {l.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <button
          type="button"
          className="secondary-button voice-swap-btn"
          onClick={swapLanguages}
          title="Switch languages"
          aria-label="Switch languages"
        >
          <ArrowLeftRight size={18} />
        </button>

        <label className="voice-lang-field">
          <span>Translate to</span>
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            aria-label="Target language"
          >
            <option value={ENGLISH_LANGUAGE.code}>English</option>
            <optgroup label="Indian Languages (22)">
              {INDIAN_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} — {l.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="International">
              {INTL_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} — {l.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      </div>

      <div className="voice-speak-hero">
        <button
          type="button"
          className={`voice-mic-btn ${isRecording ? "is-recording" : ""}`}
          onClick={() => void toggleRecording()}
          disabled={isProcessing}
        >
          {isRecording ? <Square size={26} /> : <Mic size={26} />}
          <span>{isRecording ? "Tap to Stop" : isProcessing ? "Translating…" : "Tap to Speak"}</span>
        </button>
        <p className="voice-speak-hint">
          {isRecording
            ? `Listening in ${sourceMeta.label}… speak naturally.`
            : `Speak in ${sourceMeta.label} and we will translate and read it aloud in ${targetMeta.label}.`}
        </p>
      </div>

      {notice && (
        <div className="voice-notice" role="status">
          {notice}
        </div>
      )}

      <div className="voice-io-grid">
        <div className="voice-box">
          <div className="voice-box-head">
            <b>What you said ({sourceMeta.label})</b>
            {spokenText && (
              <button
                type="button"
                className="text-button"
                onClick={() => speakText(spokenText, sourceLang)}
              >
                <Volume2 size={15} /> Listen
              </button>
            )}
          </div>
          <textarea
            rows={compact ? 3 : 4}
            className="voice-textarea"
            value={spokenText}
            onChange={(e) => setSpokenText(e.target.value)}
            placeholder="Tap Speak above, or type a health question or sentence here…"
          />
          <button
            type="button"
            className="primary-button voice-translate-btn"
            onClick={() => void translateText()}
            disabled={isProcessing || !spokenText.trim()}
          >
            {isProcessing ? "Translating…" : `Translate to ${targetMeta.label}`}
          </button>
        </div>

        <div className="voice-box voice-output-box">
          <div className="voice-box-head">
            <b>
              Translation ({isUnknownCode ? targetLang : `${targetMeta.nativeLabel} · ${targetMeta.label}`})
            </b>
            <div className="voice-output-actions">
              {translatedText && (
                <>
                  <button
                    type="button"
                    className="secondary-button voice-action-sm"
                    onClick={() => (isSpeaking ? stopSpeaking() : speakText(translatedText, targetLang))}
                  >
                    {isSpeaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
                    <span>{isSpeaking ? "Stop" : "Listen"}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button voice-action-sm"
                    onClick={() => void copyTranslation()}
                  >
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button voice-action-sm"
                    onClick={() => setFullScreen(true)}
                  >
                    <Maximize2 size={15} />
                    <span>Show Doctor</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div
            className={`voice-translated-text ${translatedText ? "" : "is-empty"}`}
            dir={targetMeta.rtl ? "rtl" : "ltr"}
          >
            {translatedText || "Your clear translation will appear here in large easy-to-read letters."}
          </div>

          {phoneticNote && (
            <div className="voice-phonetic">
              <small>How to say it:</small> <span>{phoneticNote}</span>
            </div>
          )}
        </div>
      </div>

      {!compact && (
        <div className="voice-quick-section">
          <h3>Quick One-Tap Health Phrases</h3>
          <div className="voice-quick-grid">
            {QUICK_HEALTH_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                className="voice-quick-btn"
                onClick={() => {
                  setSpokenText(phrase);
                  setSourceLang("en");
                  void translateText(phrase, "en", targetLang);
                }}
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      )}

      {fullScreen && (
        <div
          className="voice-fullscreen-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen translation for doctor"
        >
          <div className="voice-fullscreen-card">
            <div className="voice-fullscreen-top">
              <span>Show this screen to the doctor or nurse</span>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setFullScreen(false)}
              >
                <Minimize2 size={18} /> Close
              </button>
            </div>
            <div className="voice-fullscreen-main" dir={targetMeta.rtl ? "rtl" : "ltr"}>
              {translatedText}
            </div>
            {phoneticNote && <p className="voice-fullscreen-phonetic">{phoneticNote}</p>}
            <p className="voice-fullscreen-orig">Original: {spokenText}</p>
            <button
              type="button"
              className="primary-button voice-fullscreen-speak"
              onClick={() => speakText(translatedText, targetLang)}
            >
              <Volume2 size={22} /> Read Aloud
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
