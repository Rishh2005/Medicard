"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import type { AppLanguage } from "@/lib/i18n/languages";
import { runLocalVoiceBrain } from "@/lib/offlineAssistant";
import type { AgentAction } from "@/lib/server/voiceAgent";

export type VoiceState = "idle" | "listening" | "thinking" | "speaking";

export interface UnifiedChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  speakLang?: string;
  actions?: AgentAction[];
  confirmedIndexes?: number[];
  mode?: "chat" | "translate";
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: {
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
  }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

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

export function toSpeechLocale(code?: string): string {
  if (!code) return "en-IN";
  return SPEECH_LANG_MAP[code.toLowerCase()] || `${code}-IN`;
}

function pickBestVoice(langCode: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const target = toSpeechLocale(langCode).toLowerCase();
  const base = target.split("-")[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === target) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(base)) ||
    voices.find((v) => v.lang.toLowerCase().includes("en-in")) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    null
  );
}

export function useVoiceAgent() {
  const router = useRouter();
  const {
    accountType,
    userProfile,
    clinicalToken,
    workspaceToken,
    preferredLanguage,
    setPreferredLanguage,
    saveFullProfile,
    signOut,
  } = useMediCard();

  const [messages, setMessages] = useState<UnifiedChatMessage[]>([]);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [liveCallActive, setLiveCallActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [mode, setMode] = useState<"chat" | "translate">("chat");
  const [targetLang, setTargetLang] = useState<AppLanguage>(
    preferredLanguage === "hi" ? "en" : "hi"
  );
  const [statusNote, setStatusNote] = useState("");
  const [actionToast, setActionToast] = useState("");
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const liveCallRef = useRef(false);
  const mutedRef = useRef(false);
  const modeRef = useRef<"chat" | "translate">("chat");
  const targetLangRef = useRef<AppLanguage>(targetLang);
  const messagesRef = useRef<UnifiedChatMessage[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const isSendingRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);

  useEffect(() => {
    liveCallRef.current = liveCallActive;
  }, [liveCallActive]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    targetLangRef.current = targetLang;
  }, [targetLang]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Persist recent chat locally so offline & returning users keep their conversation
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("medicard:chat:history");
      if (saved) {
        const parsed = JSON.parse(saved) as UnifiedChatMessage[];
        if (Array.isArray(parsed)) setMessages(parsed.slice(-24));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("medicard:chat:history", JSON.stringify(messages.slice(-24)));
    } catch {
      // ignore
    }
  }, [messages]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((text: string) => {
    setActionToast(text);
    window.setTimeout(() => {
      setActionToast((prev) => (prev === text ? "" : prev));
    }, 3400);
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
    setVoiceState((prev) => (prev === "speaking" ? "idle" : prev));
  }, []);

  const stopListening = useCallback(() => {
    clearRestartTimer();
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onend = null;
      rec.onerror = null;
      rec.onresult = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    stopStream();
    setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
  }, [clearRestartTimer, stopStream]);

  const endLiveCall = useCallback(() => {
    liveCallRef.current = false;
    setLiveCallActive(false);
    setLiveTranscript("");
    setStatusNote("");
    clearRestartTimer();
    stopListening();
    stopSpeaking();
  }, [clearRestartTimer, stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      liveCallRef.current = false;
      clearRestartTimer();
      stopListening();
      stopSpeaking();
    };
  }, [clearRestartTimer, stopListening, stopSpeaking]);

  const speak = useCallback(
    (text: string, langCode?: string, msgId?: string, onFinished?: () => void) => {
      if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        onFinished?.();
        return;
      }
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/\*\*/g, "").replace(/[•#]/g, " ").trim().slice(0, 420);
      if (!cleaned) {
        onFinished?.();
        return;
      }
      const utter = new SpeechSynthesisUtterance(cleaned);
      const chosenLang = langCode || preferredLanguage;
      utter.lang = toSpeechLocale(chosenLang);
      const voice = pickBestVoice(chosenLang);
      if (voice) utter.voice = voice;
      utter.rate = 0.96;
      utter.pitch = 1.0;

      if (msgId) setSpeakingMsgId(msgId);
      setVoiceState("speaking");

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        setSpeakingMsgId(null);
        setVoiceState("idle");
        onFinished?.();
      };
      utter.onend = finish;
      utter.onerror = finish;

      window.speechSynthesis.speak(utter);
    },
    [preferredLanguage]
  );

  const applyAutoActions = useCallback(
    (actions: AgentAction[]) => {
      for (const action of actions) {
        if (action.type === "set_language") {
          setPreferredLanguage(action.code);
          showToast(action.label);
        } else if (action.type === "navigate") {
          showToast(action.label);
          router.push(action.path);
        } else if (action.type === "open_live_voice") {
          liveCallRef.current = true;
          setLiveCallActive(true);
        }
      }
    },
    [router, setPreferredLanguage, showToast]
  );

  const confirmAction = useCallback(
    async (msgId: string, actionIndex: number, action: AgentAction) => {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const token = clinicalToken || workspaceToken || "";
      if (token) headers.Authorization = `Bearer ${token}`;

      try {
        if (action.type === "call_emergency") {
          window.location.href = `tel:${action.number}`;
          showToast(`Dialing ${action.number}…`);
        } else if (action.type === "sign_out") {
          showToast("Signing out…");
          await signOut();
        } else if (action.type === "update_health") {
          const existing = userProfile?.healthSurvey || {};
          await saveFullProfile({
            accountType,
            healthSurvey: {
              ...existing,
              [action.field]: action.value,
            },
          });
          showToast(`Saved: ${action.label}`);
        } else if (action.type === "create_ticket") {
          const res = await fetch("/api/ai/actions", {
            method: "POST",
            headers,
            body: JSON.stringify({
              actionType: "create_ticket",
              payload: {
                subject: action.subject,
                description: action.description,
                category: "general",
                priority: "medium",
              },
            }),
          });
          if (!res.ok) throw new Error("Could not send request.");
          showToast("Help request sent!");
        } else if (action.type === "create_refund") {
          const res = await fetch("/api/ai/actions", {
            method: "POST",
            headers,
            body: JSON.stringify({
              actionType: "create_refund",
              payload: {
                referenceId: action.referenceId,
                amount: action.amount,
                currency: action.currency,
                reason: action.reason,
              },
            }),
          });
          if (!res.ok) throw new Error("Could not submit refund.");
          showToast(`Refund requested (${action.currency} ${action.amount})`);
        } else if (action.type === "navigate") {
          router.push(action.path);
          showToast(action.label);
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? { ...m, confirmedIndexes: [...(m.confirmedIndexes || []), actionIndex] }
              : m
          )
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not complete that action.");
      }
    },
    [accountType, clinicalToken, router, saveFullProfile, showToast, signOut, userProfile, workspaceToken]
  );

  const startListeningRef = useRef<(() => void) | null>(null);

  const scheduleNextListen = useCallback(
    (delayMs = 220) => {
      clearRestartTimer();
      if (!liveCallRef.current) return;
      restartTimerRef.current = window.setTimeout(() => {
        if (liveCallRef.current && !isSendingRef.current) {
          startListeningRef.current?.();
        }
      }, delayMs);
    },
    [clearRestartTimer]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      opts?: { speakReply?: boolean; overrideMode?: "chat" | "translate"; overrideTarget?: AppLanguage }
    ) => {
      const text = rawText.trim();
      if (!text || isSendingRef.current) return;
      isSendingRef.current = true;

      const activeMode = opts?.overrideMode || modeRef.current;
      const activeTarget = opts?.overrideTarget || targetLangRef.current;
      const shouldSpeak = opts?.speakReply ?? liveCallRef.current;
      const isOnlineNow = typeof navigator === "undefined" ? true : navigator.onLine;

      const userId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setMessages((prev) => [...prev, { id: userId, role: "user", text, mode: activeMode }]);
      setLiveTranscript("");

      // STEP 1: Zero-lag local brain (instant response < 10ms, works 100% offline!)
      const localHit = runLocalVoiceBrain({
        message: text,
        portal: accountType,
        mode: activeMode,
        preferredLanguage,
        targetLang: activeTarget,
        health: userProfile?.healthSurvey,
        offlineOnly: !isOnlineNow,
      });

      if (localHit.matched) {
        const assistantId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: "assistant",
            text: localHit.reply,
            speakLang: localHit.speakLang || preferredLanguage,
            actions: localHit.actions,
            confirmedIndexes: [],
            mode: activeMode,
          },
        ]);
        applyAutoActions(localHit.actions);
        setStatusNote("");
        isSendingRef.current = false;

        if (shouldSpeak) {
          speak(localHit.spokenReply, localHit.speakLang || preferredLanguage, assistantId, () => {
            scheduleNextListen(220);
          });
        } else {
          setVoiceState("idle");
        }
        return;
      }

      // STEP 2: Online Groq / Gemini response with fast timeout so live voice never stalls
      setVoiceState("thinking");
      setStatusNote(activeMode === "translate" ? "Translating…" : "Thinking…");

      const controller = new AbortController();
      const abortTimer = window.setTimeout(() => controller.abort(), 11000);

      try {
        const history = messagesRef.current.slice(-6).map((m) => ({
          role: m.role,
          content: m.text,
        }));

        const res = await fetch("/api/ai/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            mode: activeMode,
            portal: accountType,
            sourceLang: preferredLanguage,
            targetLang: activeTarget,
            preferredLanguage,
            health: userProfile?.healthSurvey,
            history,
          }),
          signal: controller.signal,
          cache: "no-store",
        });

        const data = (await res.json()) as {
          reply?: string;
          spokenReply?: string;
          speakLang?: string;
          actions?: AgentAction[];
          error?: string;
        };

        if (!res.ok) throw new Error(data.error || "Busy right now.");

        const actions = data.actions || [];
        const replyText = data.reply || "How can I help next?";
        const assistantId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: "assistant",
            text: replyText,
            speakLang: data.speakLang || preferredLanguage,
            actions,
            confirmedIndexes: [],
            mode: activeMode,
          },
        ]);

        applyAutoActions(actions);
        setStatusNote("");
        isSendingRef.current = false;

        if (shouldSpeak) {
          speak(data.spokenReply || replyText, data.speakLang || preferredLanguage, assistantId, () => {
            scheduleNextListen(220);
          });
        } else {
          setVoiceState("idle");
        }
      } catch {
        const offlineMsg =
          "I couldn't reach the server right now, so I switched to offline mode. I can still open your QR Health Card, read your blood group or allergies, switch languages, and translate emergency phrases.";
        const assistantId = `a_${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: assistantId, role: "assistant", text: offlineMsg, mode: activeMode },
        ]);
        setStatusNote("");
        isSendingRef.current = false;
        if (shouldSpeak) {
          speak(offlineMsg, preferredLanguage, assistantId, () => scheduleNextListen(450));
        } else {
          setVoiceState("idle");
        }
      } finally {
        window.clearTimeout(abortTimer);
      }
    },
    [accountType, applyAutoActions, preferredLanguage, scheduleNextListen, speak, userProfile]
  );

  const uploadWhisperAudio = useCallback(
    async (blob: Blob) => {
      setVoiceState("thinking");
      setStatusNote("Listening complete…");
      try {
        const form = new FormData();
        form.append("audio", blob, "speech.webm");
        form.append("sourceLang", preferredLanguage);
        form.append("targetLang", modeRef.current === "translate" ? targetLangRef.current : preferredLanguage);

        const res = await fetch("/api/ai/voice", { method: "POST", body: form, cache: "no-store" });
        const data = (await res.json()) as { transcript?: string; error?: string };
        if (data.transcript) {
          await sendMessage(data.transcript, { speakReply: true });
          return;
        }
        setStatusNote(data.error || "Could not hear clearly.");
        setVoiceState("idle");
      } catch {
        setStatusNote("Offline right now. Use type or browser microphone.");
        setVoiceState("idle");
      }
    },
    [preferredLanguage, sendMessage]
  );

  const startListening = useCallback(
    (onDictated?: (text: string) => void) => {
      if (isSendingRef.current) return;
      clearRestartTimer();
      stopSpeaking();
      setStatusNote("");

      // Tear down any previous instance cleanly so there is zero double-triggering
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (RecognitionCtor) {
        try {
          const rec = new RecognitionCtor();
          rec.lang = toSpeechLocale(preferredLanguage);
          rec.continuous = false;
          rec.interimResults = true;
          rec.maxAlternatives = 1;

          let finalHeard = "";
          let handled = false;

          rec.onresult = (event) => {
            let interim = "";
            for (let i = 0; i < event.results.length; i += 1) {
              const res = event.results[i];
              const chunk = res?.[0]?.transcript || "";
              if (res?.isFinal) finalHeard += `${chunk} `;
              else interim += chunk;
            }
            const combined = (finalHeard || interim).trim();
            setLiveTranscript(combined);
            if (onDictated && combined) onDictated(combined);
          };

          rec.onerror = (event) => {
            if (handled) return;
            if (event?.error === "aborted") return;
            handled = true;
            recognitionRef.current = null;
            if (event?.error === "no-speech" && liveCallRef.current) {
              scheduleNextListen(180);
              return;
            }
            setVoiceState("idle");
            setStatusNote("Mic couldn't hear clearly. Tap Speak to try again.");
          };

          rec.onend = () => {
            if (handled) return;
            handled = true;
            recognitionRef.current = null;
            const spoken = finalHeard.trim();
            if (spoken && !onDictated) {
              void sendMessage(spoken, { speakReply: true });
            } else if (spoken && onDictated) {
              setVoiceState("idle");
            } else if (liveCallRef.current) {
              scheduleNextListen(180);
            } else {
              setVoiceState("idle");
            }
          };

          recognitionRef.current = rec;
          setLiveTranscript("");
          setVoiceState("listening");
          rec.start();
          return;
        } catch {
          // Fallback to MediaRecorder
        }
      }

      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
        void navigator.mediaDevices
          .getUserMedia({ audio: true })
          .then((stream) => {
            streamRef.current = stream;
            audioChunksRef.current = [];
            const recorder = new MediaRecorder(stream);
            mediaRecorderRef.current = recorder;
            recorder.ondataavailable = (ev) => {
              if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
            };
            recorder.onstop = () => {
              stopStream();
              const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
              if (blob.size > 0) void uploadWhisperAudio(blob);
            };
            setVoiceState("listening");
            setStatusNote("Listening… tap Stop when done.");
            recorder.start();
          })
          .catch(() => {
            setVoiceState("idle");
            setStatusNote("Allow microphone access or type your message below.");
          });
      } else {
        setStatusNote("Voice input is unavailable here. You can type below.");
      }
    },
    [clearRestartTimer, preferredLanguage, scheduleNextListen, sendMessage, stopSpeaking, stopStream, uploadWhisperAudio]
  );

  useEffect(() => {
    startListeningRef.current = () => startListening();
  }, [startListening]);

  const startLiveCall = useCallback(() => {
    liveCallRef.current = true;
    setLiveCallActive(true);
    setMuted(false);
    startListening();
  }, [startListening]);

  const clearMessages = useCallback(() => {
    stopSpeaking();
    setMessages([]);
    setLiveTranscript("");
    setStatusNote("");
    try {
      window.localStorage.removeItem("medicard:chat:history");
    } catch {
      // ignore
    }
  }, [stopSpeaking]);

  return {
    messages,
    voiceState,
    liveTranscript,
    liveCallActive,
    muted,
    setMuted,
    mode,
    setMode,
    targetLang,
    setTargetLang,
    statusNote,
    actionToast,
    speakingMsgId,
    sendMessage,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    startLiveCall,
    endLiveCall,
    confirmAction,
    clearMessages,
    preferredLanguage,
    setPreferredLanguage,
  };
}
