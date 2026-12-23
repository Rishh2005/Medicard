"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import type { AppLanguage } from "@/lib/i18n/languages";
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

  const liveCallRef = useRef(false);
  const mutedRef = useRef(false);
  const modeRef = useRef<"chat" | "translate">("chat");
  const targetLangRef = useRef<AppLanguage>(targetLang);
  const messagesRef = useRef<UnifiedChatMessage[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const speakingMsgIdRef = useRef<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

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

  const showToast = useCallback((text: string) => {
    setActionToast(text);
    window.setTimeout(() => {
      setActionToast((prev) => (prev === text ? "" : prev));
    }, 3600);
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
    speakingMsgIdRef.current = null;
    setSpeakingMsgId(null);
    setVoiceState((prev) => (prev === "speaking" ? "idle" : prev));
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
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
  }, [stopStream]);

  const endLiveCall = useCallback(() => {
    liveCallRef.current = false;
    setLiveCallActive(false);
    setLiveTranscript("");
    setStatusNote("");
    stopListening();
    stopSpeaking();
  }, [stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      liveCallRef.current = false;
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  const speak = useCallback(
    (text: string, langCode?: string, msgId?: string, onFinished?: () => void) => {
      if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        onFinished?.();
        return;
      }
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/\*\*/g, "").replace(/[•#]/g, " ").trim();
      if (!cleaned) {
        onFinished?.();
        return;
      }
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = toSpeechLocale(langCode || preferredLanguage);
      utter.rate = 0.92;
      if (msgId) {
        speakingMsgIdRef.current = msgId;
        setSpeakingMsgId(msgId);
      }
      setVoiceState("speaking");
      utter.onend = () => {
        speakingMsgIdRef.current = null;
        setSpeakingMsgId(null);
        setVoiceState("idle");
        onFinished?.();
      };
      utter.onerror = () => {
        speakingMsgIdRef.current = null;
        setSpeakingMsgId(null);
        setVoiceState("idle");
        onFinished?.();
      };
      window.speechSynthesis.speak(utter);
    },
    [preferredLanguage]
  );

  // Instant safe actions execute automatically; sensitive ones show a Confirm pill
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
          showToast(`Updated: ${action.label}`);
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
          showToast("Help request sent to our care team!");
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
          if (!res.ok) throw new Error("Could not submit refund request.");
          showToast(`Refund request submitted (${action.currency} ${action.amount})`);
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

  // Forward-declared ref for hands-free loop recursion
  const startListeningRef = useRef<(() => void) | null>(null);

  const sendMessage = useCallback(
    async (
      rawText: string,
      opts?: { speakReply?: boolean; overrideMode?: "chat" | "translate"; overrideTarget?: AppLanguage }
    ) => {
      const text = rawText.trim();
      if (!text) return;

      const activeMode = opts?.overrideMode || modeRef.current;
      const activeTarget = opts?.overrideTarget || targetLangRef.current;
      const shouldSpeak = opts?.speakReply ?? liveCallRef.current;

      const userId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setMessages((prev) => [...prev, { id: userId, role: "user", text, mode: activeMode }]);
      setLiveTranscript("");
      setVoiceState("thinking");
      setStatusNote(activeMode === "translate" ? "Translating…" : "Thinking…");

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
          cache: "no-store",
        });

        const data = (await res.json()) as {
          reply?: string;
          spokenReply?: string;
          speakLang?: string;
          actions?: AgentAction[];
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Could not process right now.");
        }

        const actions = data.actions || [];
        const replyText = data.reply || "I am here to help. What would you like to do next?";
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

        // Run instant safe actions automatically
        applyAutoActions(actions);
        setStatusNote("");

        if (shouldSpeak) {
          speak(
            data.spokenReply || replyText,
            data.speakLang || preferredLanguage,
            assistantId,
            () => {
              if (liveCallRef.current && startListeningRef.current) {
                window.setTimeout(() => {
                  if (liveCallRef.current) startListeningRef.current?.();
                }, 280);
              }
            }
          );
        } else {
          setVoiceState("idle");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Connection issue. Please try again.";
        setStatusNote(msg);
        setVoiceState("idle");
        if (liveCallRef.current) {
          window.setTimeout(() => {
            if (liveCallRef.current) startListeningRef.current?.();
          }, 1200);
        }
      }
    },
    [accountType, applyAutoActions, preferredLanguage, speak, userProfile]
  );

  const uploadWhisperAudio = useCallback(
    async (blob: Blob) => {
      setVoiceState("thinking");
      setStatusNote("Understanding your voice…");
      try {
        const form = new FormData();
        form.append("audio", blob, "speech.webm");
        form.append("sourceLang", preferredLanguage);
        form.append("targetLang", modeRef.current === "translate" ? targetLangRef.current : preferredLanguage);

        const res = await fetch("/api/ai/voice", {
          method: "POST",
          body: form,
          cache: "no-store",
        });
        const data = (await res.json()) as {
          transcript?: string;
          fallback?: string;
          error?: string;
        };

        if (data.transcript) {
          await sendMessage(data.transcript, { speakReply: liveCallRef.current });
          return;
        }
        setStatusNote(data.error || "Could not hear clearly. Please try again.");
        setVoiceState("idle");
      } catch {
        setStatusNote("Could not send audio. Try tapping Speak again.");
        setVoiceState("idle");
      }
    },
    [preferredLanguage, sendMessage]
  );

  const startListening = useCallback(
    (onDictated?: (text: string) => void) => {
      stopSpeaking();
      setStatusNote("");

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
            if (event?.error === "no-speech" && liveCallRef.current) {
              // Keep listening gently in live call mode
              window.setTimeout(() => {
                if (liveCallRef.current) startListeningRef.current?.();
              }, 260);
              return;
            }
            setVoiceState("idle");
            setStatusNote("Could not hear clearly. Check mic permission and tap Speak again.");
          };

          rec.onend = () => {
            recognitionRef.current = null;
            const spoken = finalHeard.trim();
            if (spoken && !onDictated) {
              void sendMessage(spoken, { speakReply: true });
            } else if (spoken && onDictated) {
              setVoiceState("idle");
            } else if (liveCallRef.current) {
              window.setTimeout(() => {
                if (liveCallRef.current) startListeningRef.current?.();
              }, 300);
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
          // Fall through to MediaRecorder + Whisper
        }
      }

      // Fallback: MediaRecorder -> Groq Whisper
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
            setStatusNote("Microphone access was blocked. Please type your message instead.");
          });
      } else {
        setStatusNote("Voice input is not supported in this browser. You can type below.");
      }
    },
    [preferredLanguage, sendMessage, stopSpeaking, stopStream, uploadWhisperAudio]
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
