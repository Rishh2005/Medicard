"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import type { AppLanguage } from "@/lib/i18n/languages";
import {
  pickBestVoice,
  resolveEffectiveSpeakLang,
  splitSpeechChunks,
  toRecognitionLocale,
  toSpeechLocale,
} from "@/lib/i18n/speech";
import { runLocalVoiceBrain } from "@/lib/offlineAssistant";
import type { AgentAction } from "@/lib/server/voiceAgent";

export { toSpeechLocale };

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

// Speech locale map, voice fallback chains, and chunking moved to @/lib/i18n/speech

function pickSupportedAudioMime(): { mimeType?: string; ext: string } {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return { ext: "webm" };
  }
  const candidates: Array<{ mime: string; ext: string }> = [
    { mime: "audio/webm;codecs=opus", ext: "webm" },
    { mime: "audio/webm", ext: "webm" },
    { mime: "audio/mp4", ext: "m4a" },
    { mime: "audio/ogg;codecs=opus", ext: "ogg" },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) {
        return { mimeType: c.mime, ext: c.ext };
      }
    } catch {
      // ignore
    }
  }
  return { ext: "webm" };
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
  const [micLevel, setMicLevel] = useState(0);

  const liveCallRef = useRef(false);
  const mutedRef = useRef(false);
  const modeRef = useRef<"chat" | "translate">("chat");
  const targetLangRef = useRef<AppLanguage>(targetLang);
  const messagesRef = useRef<UnifiedChatMessage[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const abortClipRef = useRef(false);
  const manualStopRef = useRef(false);
  const isSendingRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const silenceDebounceRef = useRef<number | null>(null);
  const speechWatchdogRef = useRef<number | null>(null);
  const speechResumeIntervalRef = useRef<number | null>(null);
  const speechSessionRef = useRef(0);
  const whisperReadyRef = useRef<boolean>(false);

  // Check once on mount whether server Whisper transcription is active (so mic tap stays synchronous!)
  useEffect(() => {
    let active = true;
    fetch("/api/ai/voice", { method: "GET", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { voiceReady?: boolean } | null) => {
        if (active && data && typeof data.voiceReady === "boolean") {
          whisperReadyRef.current = data.voiceReady;
        }
      })
      .catch(() => {
        if (active) whisperReadyRef.current = false;
      });
    return () => {
      active = false;
    };
  }, []);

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

  // Preload browser speechSynthesis voices
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.getVoices();
    const onVoicesChanged = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.addEventListener?.("voiceschanged", onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", onVoicesChanged);
    };
  }, []);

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

  const clearTimers = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (silenceDebounceRef.current !== null) {
      window.clearTimeout(silenceDebounceRef.current);
      silenceDebounceRef.current = null;
    }
  }, []);

  const clearSpeechTimers = useCallback(() => {
    if (speechWatchdogRef.current !== null) {
      window.clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
    if (speechResumeIntervalRef.current !== null) {
      window.clearInterval(speechResumeIntervalRef.current);
      speechResumeIntervalRef.current = null;
    }
  }, []);

  const showToast = useCallback((text: string) => {
    setActionToast(text);
    window.setTimeout(() => {
      setActionToast((prev) => (prev === text ? "" : prev));
    }, 3400);
  }, []);

  // Create or resume AudioContext synchronously inside user gesture so analyzer never stays suspended
  const ensureAudioContextRunning = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const stopAudioMonitor = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopStream = useCallback(() => {
    stopAudioMonitor();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, [stopAudioMonitor]);

  const stopSpeaking = useCallback(() => {
    speechSessionRef.current += 1;
    clearSpeechTimers();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
    setVoiceState((prev) => (prev === "speaking" ? "idle" : prev));
  }, [clearSpeechTimers]);

  const stopListening = useCallback(
    (abortClip = false) => {
      clearTimers();
      abortClipRef.current = abortClip;
      manualStopRef.current = !abortClip;

      if (recognitionRef.current) {
        const rec = recognitionRef.current;
        if (abortClip) {
          recognitionRef.current = null;
          rec.onend = null;
          rec.onerror = null;
          rec.onresult = null;
          try {
            rec.abort();
          } catch {
            // ignore
          }
        } else {
          try {
            rec.stop();
          } catch {
            recognitionRef.current = null;
          }
        }
      }

      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          stopStream();
        }
      } else {
        stopStream();
      }

      if (abortClip) {
        setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
      }
    },
    [clearTimers, stopStream]
  );

  const endLiveCall = useCallback(() => {
    liveCallRef.current = false;
    setLiveCallActive(false);
    setLiveTranscript("");
    setStatusNote("");
    stopListening(true);
    stopSpeaking();
    setVoiceState("idle");
  }, [stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      liveCallRef.current = false;
      clearTimers();
      clearSpeechTimers();
      stopListening(true);
      stopSpeaking();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, [clearSpeechTimers, clearTimers, stopListening, stopSpeaking]);

  const speak = useCallback(
    (text: string, langCode?: string, msgId?: string, onFinished?: () => void) => {
      if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceState("idle");
        onFinished?.();
        return;
      }

      speechSessionRef.current += 1;
      const mySession = speechSessionRef.current;
      clearSpeechTimers();
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();

      const cleanedForSpeech = text.replace(/\*\*/g, "").replace(/[•#`_]/g, " ").trim();
      const chunks = splitSpeechChunks(cleanedForSpeech, 175).slice(0, 6);
      if (chunks.length === 0) {
        setVoiceState("idle");
        onFinished?.();
        return;
      }

      const chosenLang = resolveEffectiveSpeakLang(langCode || preferredLanguage, cleanedForSpeech);
      const locale = toSpeechLocale(chosenLang);
      const voice = pickBestVoice(chosenLang, cleanedForSpeech);

      if (msgId) setSpeakingMsgId(msgId);
      setVoiceState("speaking");

      speechResumeIntervalRef.current = window.setInterval(() => {
        if (speechSessionRef.current === mySession && "speechSynthesis" in window) {
          try {
            if (window.speechSynthesis.paused) window.speechSynthesis.resume();
          } catch {
            // ignore
          }
        }
      }, 2800);

      let index = 0;

      const finishAll = () => {
        if (speechSessionRef.current !== mySession) return;
        clearSpeechTimers();
        setSpeakingMsgId(null);
        setVoiceState("idle");
        onFinished?.();
      };

      const speakNext = () => {
        if (speechSessionRef.current !== mySession || mutedRef.current) {
          finishAll();
          return;
        }
        if (index >= chunks.length) {
          finishAll();
          return;
        }

        const chunk = chunks[index];
        index += 1;
        const utter = new SpeechSynthesisUtterance(chunk);
        utter.lang = locale;
        if (voice) utter.voice = voice;
        utter.rate = 0.98;
        utter.pitch = 1.0;

        let settled = false;
        const settle = () => {
          if (settled) return;
          settled = true;
          if (speechWatchdogRef.current !== null) {
            window.clearTimeout(speechWatchdogRef.current);
            speechWatchdogRef.current = null;
          }
          speakNext();
        };

        const wordEstimateMs = Math.max(4500, chunk.split(/\s+/).length * 620 + 2500);
        speechWatchdogRef.current = window.setTimeout(settle, wordEstimateMs);

        utter.onend = settle;
        utter.onerror = settle;

        try {
          window.speechSynthesis.speak(utter);
        } catch {
          finishAll();
        }
      };

      speakNext();
    },
    [clearSpeechTimers, preferredLanguage]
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
              action: "create_ticket",
              subject: action.subject,
              description: action.description,
              category: "general",
              priority: "medium",
            }),
          });
          if (!res.ok) {
            const errData = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(errData?.error || "Could not send request. Please sign in and try again.");
          }
          showToast("Help request sent!");
        } else if (action.type === "create_refund") {
          const res = await fetch("/api/ai/actions", {
            method: "POST",
            headers,
            body: JSON.stringify({
              action: "create_refund",
              referenceId: action.referenceId,
              amount: action.amount,
              currency: action.currency,
              reason: action.reason,
            }),
          });
          if (!res.ok) {
            const errData = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(errData?.error || "Could not submit refund. Please sign in and try again.");
          }
          showToast(`Refund requested (${action.currency} ${action.amount})`);
        } else if (action.type === "create_reminder") {
          let savedServer = false;
          if (token && navigator.onLine) {
            try {
              const res = await fetch("/api/ai/actions", {
                method: "POST",
                headers,
                body: JSON.stringify({
                  action: "create_reminder",
                  title: action.title,
                  dueText: action.dueText,
                  kind: action.kind,
                }),
              });
              savedServer = res.ok;
            } catch {
              savedServer = false;
            }
          }
          try {
            const prevRaw = window.localStorage.getItem("medicard:reminders");
            const prev = prevRaw ? (JSON.parse(prevRaw) as Array<Record<string, unknown>>) : [];
            prev.unshift({
              id: `REM-${Date.now().toString(36).toUpperCase()}`,
              title: action.title,
              dueText: action.dueText,
              kind: action.kind,
              completed: false,
              synced: savedServer,
              createdAt: new Date().toISOString(),
            });
            window.localStorage.setItem("medicard:reminders", JSON.stringify(prev.slice(0, 50)));
          } catch {
            // ignore storage quota errors
          }
          showToast(`Reminder saved: ${action.title}`);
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
    (delayMs = 260) => {
      clearTimers();
      if (!liveCallRef.current) return;
      restartTimerRef.current = window.setTimeout(() => {
        if (liveCallRef.current && !isSendingRef.current) {
          startListeningRef.current?.();
        }
      }, delayMs);
    },
    [clearTimers]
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

      // STEP 1: Zero-lag local brain (instant response < 10ms, works 100% offline)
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
            scheduleNextListen(260);
          });
        } else {
          setVoiceState("idle");
        }
        return;
      }

      // STEP 2: Online Groq / Gemini response with clean timeout
      setVoiceState("thinking");
      setStatusNote(activeMode === "translate" ? "Translating…" : "Thinking…");

      const controller = new AbortController();
      const abortTimer = window.setTimeout(() => controller.abort(), 14000);

      try {
        const history = messagesRef.current.slice(-6).map((m) => ({
          role: m.role,
          content: m.text,
        }));

        let userCoords: { lat: number; lng: number } | undefined;
        if (
          typeof navigator !== "undefined" &&
          navigator.geolocation &&
          /(?:\b(?:hospitals?|clinics?|pharmac(?:y|ies)|near\s*me|nearby|closest|aspatal|dawakhana|mere\s+paas)\b|अस्पताल|हॉस्पिटल|दवाखाना|হাসপাতাল|மருத்துவமனை|ఆసుపత్రి|रुग्णालय|હોસ્પિટલ|ಆಸ್ಪತ್ರೆ|ആശുപത്രി|ਹਸਪਤਾਲ|ہسپتال)/i.test(text)
        ) {
          try {
            const perm = navigator.permissions
              ? await navigator.permissions.query({ name: "geolocation" })
              : null;
            if (perm?.state === "granted") {
              userCoords = await new Promise<{ lat: number; lng: number } | undefined>((resolve) => {
                navigator.geolocation.getCurrentPosition(
                  (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
                  () => resolve(undefined),
                  { enableHighAccuracy: false, timeout: 1500, maximumAge: 120_000 }
                );
              });
            }
          } catch {
            // ignore
          }
        }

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
            userCoords,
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
            scheduleNextListen(260);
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

  const startBrowserRecognition = useCallback(
    (onDictated?: (text: string) => void): boolean => {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!RecognitionCtor) return false;

      try {
        const rec = new RecognitionCtor();
        rec.lang = toRecognitionLocale(preferredLanguage);
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;

        let finalHeard = "";
        let latestCombined = "";
        let handled = false;
        let receivedAnyResult = false;

        // Watchdog: if Chrome SpeechRecognition silently stalls with 0 results for 5.5s
        const stallTimer = window.setTimeout(() => {
          if (!receivedAnyResult && !handled && recognitionRef.current === rec) {
            try {
              rec.stop();
            } catch {
              // ignore
            }
          }
        }, 5500);

        rec.onresult = (event) => {
          receivedAnyResult = true;
          window.clearTimeout(stallTimer);
          let rebuiltFinal = "";
          let rebuiltInterim = "";
          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            const chunk = res?.[0]?.transcript || "";
            if (res?.isFinal) rebuiltFinal += `${chunk} `;
            else rebuiltInterim += chunk;
          }
          finalHeard = rebuiltFinal;
          latestCombined = `${rebuiltFinal} ${rebuiltInterim}`.trim();
          setLiveTranscript(latestCombined);
          setMicLevel(latestCombined ? 0.68 : 0.2);

          if (onDictated && latestCombined) {
            onDictated(latestCombined);
          }

          if (silenceDebounceRef.current !== null) {
            window.clearTimeout(silenceDebounceRef.current);
          }
          if (latestCombined && !onDictated) {
            silenceDebounceRef.current = window.setTimeout(() => {
              if (!handled && recognitionRef.current === rec) {
                try {
                  rec.stop();
                } catch {
                  // ignore
                }
              }
            }, 1150);
          }
        };

        rec.onerror = (event) => {
          if (handled) return;
          window.clearTimeout(stallTimer);
          const errType = event?.error || "";
          if (errType === "aborted") return;
          handled = true;
          clearTimers();
          recognitionRef.current = null;
          setMicLevel(0);

          if (errType === "not-allowed" || errType === "service-not-allowed") {
            setVoiceState("idle");
            setStatusNote(
              "Microphone permission is needed. Allow microphone access in your browser bar and tap Speak again."
            );
            return;
          }

          if (errType === "no-speech" && liveCallRef.current) {
            scheduleNextListen(220);
            return;
          }

          setVoiceState("idle");
          setStatusNote("Couldn't hear speech clearly. Tap the mic and speak again.");
        };

        rec.onend = () => {
          window.clearTimeout(stallTimer);
          if (handled) return;
          handled = true;
          clearTimers();
          recognitionRef.current = null;
          setMicLevel(0);

          const spoken = (finalHeard.trim() || latestCombined).trim();
          if (spoken && !onDictated) {
            void sendMessage(spoken, { speakReply: true });
          } else if (spoken && onDictated) {
            onDictated(spoken);
            setStatusNote("");
            setVoiceState("idle");
          } else if (liveCallRef.current) {
            scheduleNextListen(260);
          } else {
            setVoiceState("idle");
            setStatusNote("No speech heard. Tap the mic or type below.");
          }
        };

        recognitionRef.current = rec;
        setLiveTranscript("");
        setVoiceState("listening");
        setStatusNote("Listening… speak naturally");
        rec.start();
        return true;
      } catch {
        return false;
      }
    },
    [clearTimers, preferredLanguage, scheduleNextListen, sendMessage]
  );

  const uploadWhisperAudio = useCallback(
    async (blob: Blob, ext: string, onDictated?: (text: string) => void) => {
      setVoiceState("thinking");
      setStatusNote("Understanding your voice…");
      try {
        const form = new FormData();
        form.append("audio", blob, `speech.${ext}`);
        form.append("sourceLang", preferredLanguage);
        form.append(
          "targetLang",
          modeRef.current === "translate" ? targetLangRef.current : preferredLanguage
        );

        const res = await fetch("/api/ai/voice", { method: "POST", body: form, cache: "no-store" });
        const data = (await res.json()) as {
          transcript?: string;
          fallback?: string;
          error?: string;
          message?: string;
        };

        if (data.fallback === "browser_speech") {
          setVoiceState("idle");
          const ok = startBrowserRecognition(onDictated);
          if (!ok) {
            setStatusNote(data.message || data.error || "Please allow mic or type below.");
          }
          return;
        }

        if (data.transcript && data.transcript.trim()) {
          const cleanTranscript = data.transcript.trim();
          setLiveTranscript(cleanTranscript);
          if (onDictated) {
            onDictated(cleanTranscript);
            setStatusNote("");
            setVoiceState("idle");
          } else {
            await sendMessage(cleanTranscript, { speakReply: true });
          }
          return;
        }

        setStatusNote(
          data.error || data.message || "Didn't catch any speech. Speak clearly and try again."
        );
        setVoiceState("idle");
        if (liveCallRef.current) {
          scheduleNextListen(450);
        }
      } catch {
        setStatusNote("Voice upload could not connect. Trying browser speech or offline mode.");
        setVoiceState("idle");
        if (liveCallRef.current) {
          scheduleNextListen(800);
        }
      }
    },
    [preferredLanguage, scheduleNextListen, sendMessage, startBrowserRecognition]
  );

  const startMediaRecorderListening = useCallback(
    (onDictated?: (text: string) => void) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        if (!startBrowserRecognition(onDictated)) {
          setVoiceState("idle");
          setStatusNote("Microphone is unavailable in this browser. You can type below.");
        }
        return;
      }

      abortClipRef.current = false;
      manualStopRef.current = false;

      // Capture/resume AudioContext synchronously inside user click handler
      const audioCtx = ensureAudioContextRunning();

      void navigator.mediaDevices
        .getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        .then((stream) => {
          streamRef.current = stream;
          audioChunksRef.current = [];

          const { mimeType, ext } = pickSupportedAudioMime();
          const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;

          let heardSpeech = false;
          let speechFrames = 0;
          let baseline = 0.012;
          let lastSpeechAt = Date.now();
          const startedAt = Date.now();

          if (audioCtx) {
            try {
              if (audioCtx.state === "suspended") {
                void audioCtx.resume().catch(() => undefined);
              }
              const src = audioCtx.createMediaStreamSource(stream);
              sourceNodeRef.current = src;
              const analyser = audioCtx.createAnalyser();
              analyser.fftSize = 512;
              src.connect(analyser);
              const buf = new Uint8Array(analyser.frequencyBinCount);

              const tick = () => {
                if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== "recording") {
                  return;
                }
                analyser.getByteTimeDomainData(buf);
                let sum = 0;
                for (let i = 0; i < buf.length; i += 1) {
                  const v = (buf[i] - 128) / 128;
                  sum += v * v;
                }
                const rms = Math.sqrt(sum / buf.length);
                // Adaptive noise floor over initial 400ms
                const elapsed = Date.now() - startedAt;
                if (elapsed < 400) {
                  baseline = Math.max(0.004, Math.min(0.025, baseline * 0.8 + rms * 0.2));
                }
                const speechThreshold = Math.max(0.009, baseline * 2.3);
                const level = Math.min(1, rms * 8);
                setMicLevel(level);

                const now = Date.now();
                if (rms > speechThreshold) {
                  speechFrames += 1;
                  if (speechFrames >= 4) {
                    heardSpeech = true;
                  }
                  lastSpeechAt = now;
                } else if (
                  (heardSpeech && now - lastSpeechAt > 1250) ||
                  (!heardSpeech && now - startedAt > 7000) ||
                  now - startedAt > 18000
                ) {
                  if (mediaRecorderRef.current.state === "recording") {
                    mediaRecorderRef.current.stop();
                    return;
                  }
                }
                rafRef.current = window.requestAnimationFrame(tick);
              };
              rafRef.current = window.requestAnimationFrame(tick);
            } catch {
              // ignore analyser fallback
            }
          }

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
          };

          recorder.onstop = () => {
            const wasManual = manualStopRef.current;
            mediaRecorderRef.current = null;
            stopStream();
            if (abortClipRef.current) {
              setVoiceState("idle");
              return;
            }
            const blob = new Blob(audioChunksRef.current, { type: mimeType || "audio/webm" });
            if (blob.size < 250 || (!heardSpeech && !wasManual && !audioCtx)) {
              setVoiceState("idle");
              if (liveCallRef.current) {
                scheduleNextListen(280);
              } else {
                setStatusNote("Couldn't hear speech. Tap the mic, speak clearly, then pause.");
              }
              return;
            }
            if (!heardSpeech && !wasManual) {
              setVoiceState("idle");
              if (liveCallRef.current) {
                scheduleNextListen(280);
              } else {
                setStatusNote("Didn't catch any speech. Tap Mic and speak closer to your microphone.");
              }
              return;
            }
            void uploadWhisperAudio(blob, ext, onDictated);
          };

          setVoiceState("listening");
          setStatusNote("Listening… speak naturally, tap Stop or pause when done");
          // Start single-container recording (no fragmented timeslice chunks across Safari/Chrome)
          recorder.start();
        })
        .catch((err: unknown) => {
          stopStream();
          const errName =
            err && typeof err === "object" && "name" in err
              ? String((err as { name: string }).name)
              : "";
          if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
            setVoiceState("idle");
            setStatusNote(
              "Microphone permission is blocked. Click the lock/mic icon in your browser bar and select Allow."
            );
            return;
          }
          if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
            setVoiceState("idle");
            setStatusNote("No microphone found on this device.");
            return;
          }
          if (errName === "NotReadableError" || errName === "TrackStartError") {
            setVoiceState("idle");
            setStatusNote("Microphone is in use by another app or tab.");
            return;
          }
          if (!startBrowserRecognition(onDictated)) {
            setVoiceState("idle");
            setStatusNote("Allow microphone access or type your message below.");
          }
        });
    },
    [ensureAudioContextRunning, scheduleNextListen, startBrowserRecognition, stopStream, uploadWhisperAudio]
  );

  const startListening = useCallback(
    (onDictated?: (text: string) => void) => {
      if (isSendingRef.current) return;
      clearTimers();
      stopSpeaking();
      setStatusNote("");
      setLiveTranscript("");

      // Synchronously prepare AudioContext inside the tap gesture before any async awaits
      ensureAudioContextRunning();

      // Tear down any previous recognizer cleanly
      if (recognitionRef.current) {
        const prevRec = recognitionRef.current;
        recognitionRef.current = null;
        prevRec.onend = null;
        prevRec.onerror = null;
        prevRec.onresult = null;
        try {
          prevRec.abort();
        } catch {
          // ignore
        }
      }

      const isOnlineNow = typeof navigator === "undefined" ? true : navigator.onLine;
      const canRecord =
        typeof navigator !== "undefined" &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined";

      // Only record & upload to Whisper when server Whisper key is actually active!
      if (isOnlineNow && whisperReadyRef.current && canRecord) {
        startMediaRecorderListening(onDictated);
        return;
      }

      // Built-in browser SpeechRecognition runs immediately inside the user's tap gesture
      if (startBrowserRecognition(onDictated)) {
        return;
      }

      // Final fallback if SpeechRecognition is missing (e.g., Firefox)
      if (isOnlineNow && canRecord) {
        startMediaRecorderListening(onDictated);
      } else {
        setStatusNote("Voice input is unavailable in this browser. Please type below.");
      }
    },
    [clearTimers, ensureAudioContextRunning, startBrowserRecognition, startMediaRecorderListening, stopSpeaking]
  );

  useEffect(() => {
    startListeningRef.current = () => startListening();
  }, [startListening]);

  const startLiveCall = useCallback(() => {
    ensureAudioContextRunning();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // ignore
      }
    }
    liveCallRef.current = true;
    setLiveCallActive(true);
    setMuted(false);
    startListening();
  }, [ensureAudioContextRunning, startListening]);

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
    micLevel,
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
