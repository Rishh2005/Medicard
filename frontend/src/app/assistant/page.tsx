"use client";

import {
  Check,
  Copy,
  Languages,
  Maximize2,
  Mic,
  Minimize2,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import { useVoiceAgent } from "@/hooks/useVoiceAgent";
import {
  ENGLISH_LANGUAGE,
  INDIAN_LANGUAGES,
  INTL_LANGUAGES,
  getLanguageMeta,
  type AppLanguage,
} from "@/lib/i18n/languages";

const PATIENT_SUGGESTIONS = [
  "Open my emergency card",
  "What should I ask my doctor about blood pressure?",
  "Translate I need a doctor to Hindi",
  "Read my allergies and blood group",
  "Find nearby hospitals",
  "Switch language to Tamil",
];

const STAFF_SUGGESTIONS = [
  "Open patients directory",
  "Translate please take this tablet after food to Hindi",
  "How should I prepare an older patient for discharge?",
  "Open medical records",
  "Find nearby pharmacies",
  "Create a help request for appointment reschedule",
];

export default function UnifiedVoiceAssistantPage() {
  const { accountType } = useMediCard();
  const agent = useVoiceAgent();

  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fullScreenCard, setFullScreenCard] = useState<{
    text: string;
    phonetic: string;
    orig: string;
    lang: string;
    rtl?: boolean;
  } | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [agent.messages, agent.voiceState]);

  function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const text = draft;
    setDraft("");
    void agent.sendMessage(text, { speakReply: false });
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  }

  const targetMeta = getLanguageMeta(agent.targetLang);
  const suggestions = accountType === "patient" ? PATIENT_SUGGESTIONS : STAFF_SUGGESTIONS;

  return (
    <div className="gpt-shell">
      {/* Top minimal ChatGPT-style bar */}
      <header className="gpt-topbar">
        <div className="gpt-title-wrap">
          <Mic size={19} className="gpt-accent-icon" />
          <div>
            <h1>MediCard Voice &amp; Assistant</h1>
            <p>Ask anything, translate 22 Indian languages, or tell me to do it for you</p>
          </div>
        </div>

        <div className="gpt-top-actions">
          <div className="gpt-mode-switch" role="group" aria-label="Assistant mode">
            <button
              type="button"
              className={agent.mode === "chat" ? "active" : ""}
              onClick={() => agent.setMode("chat")}
            >
              Chat &amp; Do
            </button>
            <button
              type="button"
              className={agent.mode === "translate" ? "active" : ""}
              onClick={() => agent.setMode("translate")}
            >
              <Languages size={15} /> Translate
            </button>
          </div>

          {agent.mode === "translate" && (
            <select
              className="gpt-lang-select"
              value={agent.targetLang}
              onChange={(e) => agent.setTargetLang(e.target.value as AppLanguage)}
              aria-label="Translate to language"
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
          )}

          <button
            type="button"
            className="secondary-button gpt-icon-btn"
            onClick={() => agent.setMuted(!agent.muted)}
            title={agent.muted ? "Unmute replies" : "Mute replies"}
          >
            {agent.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          {agent.messages.length > 0 && (
            <button
              type="button"
              className="secondary-button gpt-icon-btn"
              onClick={() => agent.clearMessages()}
              title="New conversation"
            >
              <RotateCcw size={16} />
            </button>
          )}

          <button
            type="button"
            className={`gpt-live-btn ${agent.liveCallActive ? "active" : ""}`}
            onClick={() => (agent.liveCallActive ? agent.endLiveCall() : agent.startLiveCall())}
          >
            {agent.liveCallActive ? <PhoneOff size={16} /> : <PhoneCall size={16} />}
            <span>{agent.liveCallActive ? "End Live Talk" : "Live Voice"}</span>
          </button>
        </div>
      </header>

      {agent.actionToast && (
        <div className="gpt-toast" role="status">
          <Check size={15} /> {agent.actionToast}
        </div>
      )}

      {/* Main conversation stream */}
      <div className="gpt-feed" aria-live="polite">
        {agent.messages.length === 0 ? (
          <div className="gpt-welcome">
            <button
              type="button"
              className={`voice-orb-btn large state-${agent.voiceState}`}
              onClick={() =>
                agent.liveCallActive ? agent.endLiveCall() : agent.startLiveCall()
              }
              aria-label="Start live voice conversation"
            >
              {agent.voiceState === "listening" ? <Square size={28} /> : <Mic size={34} />}
            </button>
            <h2>How can I help you right now?</h2>
            <p className="muted">
              {agent.mode === "translate"
                ? `Speak or type anything—I will translate it into ${targetMeta.label} and read it aloud.`
                : "Talk live like a phone call, translate any language, ask health questions, or ask me to open pages and update your card."}
            </p>
            <div className="gpt-suggestion-grid">
              {suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="gpt-suggestion-card"
                  onClick={() => void agent.sendMessage(item, { speakReply: false })}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="gpt-thread">
            {agent.messages.map((msg) => (
              <div key={msg.id} className={`gpt-row ${msg.role}`}>
                <div className={`gpt-bubble ${msg.role}`}>
                  <div className="gpt-bubble-text">{msg.text.replace(/\*\*/g, "")}</div>

                  {/* Inline rich action & translation cards */}
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="gpt-action-list">
                      {msg.actions.map((action, idx) => {
                        const done = msg.confirmedIndexes?.includes(idx);

                        if (action.type === "translation") {
                          const meta = getLanguageMeta(action.targetLang as AppLanguage);
                          return (
                            <div key={idx} className="gpt-translation-card">
                              <div className="gpt-tr-head">
                                <span>{action.targetLangLabel}</span>
                                <div className="gpt-tr-actions">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      agent.speak(action.translatedText, action.targetLang, msg.id)
                                    }
                                  >
                                    <Volume2 size={14} /> Listen
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void copyText(`${msg.id}_${idx}`, action.translatedText)}
                                  >
                                    {copiedId === `${msg.id}_${idx}` ? (
                                      <Check size={14} />
                                    ) : (
                                      <Copy size={14} />
                                    )}
                                    {copiedId === `${msg.id}_${idx}` ? "Copied" : "Copy"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFullScreenCard({
                                        text: action.translatedText,
                                        phonetic: action.phoneticNote,
                                        orig: action.originalText,
                                        lang: action.targetLang,
                                        rtl: meta.rtl,
                                      })
                                    }
                                  >
                                    <Maximize2 size={14} /> Show Doctor
                                  </button>
                                </div>
                              </div>
                              <div className="gpt-tr-body" dir={meta.rtl ? "rtl" : "ltr"}>
                                {action.translatedText}
                              </div>
                              {action.phoneticNote && (
                                <div className="gpt-tr-phonetic">{action.phoneticNote}</div>
                              )}
                            </div>
                          );
                        }

                        if (
                          action.type === "call_emergency" ||
                          action.type === "sign_out" ||
                          action.type === "update_health" ||
                          action.type === "create_ticket" ||
                          action.type === "create_refund" ||
                          action.type === "create_reminder"
                        ) {
                          return (
                            <button
                              key={idx}
                              type="button"
                              className={`popup-confirm-btn ${done ? "done" : ""}`}
                              disabled={done}
                              onClick={() => void agent.confirmAction(msg.id, idx, action)}
                            >
                              {done ? <Check size={15} /> : null}
                              <span>{done ? `Done: ${action.label}` : `Confirm · ${action.label}`}</span>
                            </button>
                          );
                        }

                        return (
                          <div key={idx} className="gpt-done-chip">
                            <Check size={14} /> {action.label}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.role === "assistant" && (
                    <div className="gpt-bubble-foot">
                      <button
                        type="button"
                        className="gpt-foot-btn"
                        onClick={() =>
                          agent.speakingMsgId === msg.id
                            ? agent.stopSpeaking()
                            : agent.speak(msg.text, msg.speakLang, msg.id)
                        }
                      >
                        {agent.speakingMsgId === msg.id ? (
                          <VolumeX size={14} />
                        ) : (
                          <Volume2 size={14} />
                        )}
                        <span>{agent.speakingMsgId === msg.id ? "Stop" : "Listen"}</span>
                      </button>
                      <button
                        type="button"
                        className="gpt-foot-btn"
                        onClick={() => void copyText(msg.id, msg.text)}
                      >
                        {copiedId === msg.id ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {agent.voiceState === "thinking" && (
              <div className="gpt-row assistant">
                <div className="gpt-bubble assistant">
                  <div className="gpt-thinking-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
            )}
            <div ref={feedEndRef} />
          </div>
        )}
      </div>

      {/* Bottom ChatGPT-style unified composer */}
      <div className="gpt-composer-wrap">
        {agent.statusNote && <div className="gpt-status-note">{agent.statusNote}</div>}

        <form className="gpt-composer" onSubmit={handleSend}>
          <button
            type="button"
            className={`gpt-mic-btn ${agent.voiceState === "listening" ? "listening" : ""}`}
            onClick={() =>
              agent.voiceState === "listening"
                ? agent.stopListening(false)
                : agent.startListening((heard) => setDraft(heard))
            }
            aria-label="Speak into message box"
            title="Dictate with your voice"
          >
            {agent.voiceState === "listening" ? <Square size={18} /> : <Mic size={18} />}
          </button>

          <input
            type="text"
            className="gpt-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              agent.mode === "translate"
                ? `Speak or type to translate into ${targetMeta.label}…`
                : "Message MediCard or say a command (e.g., open hospitals)…"
            }
          />

          <button
            type="button"
            className={`gpt-voice-mode-btn ${agent.liveCallActive ? "active" : ""}`}
            onClick={() => (agent.liveCallActive ? agent.endLiveCall() : agent.startLiveCall())}
            aria-label="Start live voice mode"
            title="Live talking mode"
          >
            <PhoneCall size={18} />
          </button>

          <button
            type="submit"
            className="gpt-send-btn"
            disabled={!draft.trim()}
            aria-label="Send message"
          >
            <Send size={18} />
          </button>
        </form>
        <div className="gpt-disclaimer-row">
          <p className="gpt-disclaimer">
            MediCard helps with care guidance, translation, and tasks—always call <b>112</b> or <b>108</b> for urgent emergencies.
          </p>
          <a
            href="https://groq.com"
            target="_blank"
            rel="noopener noreferrer"
            className="groq-attribution-link"
            aria-label="Powered by Groq for fast inference."
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://console.groq.com/powered-by-groq-dark.svg"
              alt="Powered by Groq for fast inference."
              className="groq-attribution-img-sm"
            />
          </a>
        </div>
      </div>

      {/* Live Talking Full Overlay inside /assistant */}
      {agent.liveCallActive && (
        <div className="gpt-live-overlay" role="dialog" aria-modal="true" aria-label="Live Voice Conversation">
          <div className="gpt-live-modal">
            <div className="gpt-live-top">
              <span className="gpt-live-badge">
                {agent.voiceState === "listening"
                  ? "Listening…"
                  : agent.voiceState === "thinking"
                  ? "Working on it…"
                  : agent.voiceState === "speaking"
                  ? "Speaking…"
                  : "Ready"}
              </span>
              <span className="muted">Live Voice Mode</span>
            </div>

            <button
              type="button"
              className={`voice-orb-btn xlarge state-${agent.voiceState}`}
              style={
                agent.voiceState === "listening" && agent.micLevel > 0.05
                  ? { transform: `scale(${(1 + agent.micLevel * 0.14).toFixed(3)})` }
                  : undefined
              }
              onClick={() => {
                if (agent.voiceState === "speaking") {
                  agent.stopSpeaking();
                  agent.startListening();
                } else if (agent.voiceState === "listening") {
                  agent.stopListening(false);
                } else {
                  agent.startListening();
                }
              }}
            >
              {agent.voiceState === "listening" ? (
                <Mic size={42} />
              ) : agent.voiceState === "speaking" ? (
                <Volume2 size={42} />
              ) : (
                <Mic size={42} />
              )}
            </button>

            <div className={`voice-live-bars lg state-${agent.voiceState}`} aria-hidden="true">
              {[0.55, 0.85, 1.0, 0.9, 0.65, 0.45].map((ratio, idx) => (
                <span
                  key={idx}
                  style={{
                    transform: `scaleY(${
                      agent.voiceState === "listening"
                        ? (0.35 + agent.micLevel * ratio * 1.15).toFixed(2)
                        : agent.voiceState === "speaking"
                        ? (0.45 + ratio * 0.75).toFixed(2)
                        : 0.25
                    })`,
                  }}
                />
              ))}
            </div>

            <p className="gpt-live-transcript">
              {agent.liveTranscript ||
                agent.messages[agent.messages.length - 1]?.text.replace(/\*\*/g, "") ||
                "Speak naturally—ask a health question, translate any language, or tell me to open a page."}
            </p>

            <div className="gpt-live-controls">
              <button
                type="button"
                className="secondary-button"
                onClick={() => agent.setMuted(!agent.muted)}
              >
                {agent.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                <span>{agent.muted ? "Unmute" : "Mute"}</span>
              </button>
              <button
                type="button"
                className="gpt-end-call-btn"
                onClick={() => agent.endLiveCall()}
              >
                <PhoneOff size={18} />
                <span>End Live Talk</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Show Doctor Fullscreen Translation */}
      {fullScreenCard && (
        <div className="voice-fullscreen-overlay" role="dialog" aria-modal="true">
          <div className="voice-fullscreen-card">
            <div className="voice-fullscreen-top">
              <span>Show this screen to the doctor or nurse</span>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setFullScreenCard(null)}
              >
                <Minimize2 size={18} /> Close
              </button>
            </div>
            <div className="voice-fullscreen-main" dir={fullScreenCard.rtl ? "rtl" : "ltr"}>
              {fullScreenCard.text}
            </div>
            {fullScreenCard.phonetic && (
              <p className="voice-fullscreen-phonetic">{fullScreenCard.phonetic}</p>
            )}
            <p className="voice-fullscreen-orig">Original: {fullScreenCard.orig}</p>
            <button
              type="button"
              className="primary-button voice-fullscreen-speak"
              onClick={() => agent.speak(fullScreenCard.text, fullScreenCard.lang)}
            >
              <Volume2 size={22} /> Read Aloud
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
