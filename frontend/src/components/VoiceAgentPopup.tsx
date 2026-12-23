"use client";

import {
  Check,
  ExternalLink,
  Languages,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useVoiceAgent } from "@/hooks/useVoiceAgent";
import {
  ENGLISH_LANGUAGE,
  INDIAN_LANGUAGES,
  INTL_LANGUAGES,
  type AppLanguage,
} from "@/lib/i18n/languages";

const POPUP_QUICK_CMDS = [
  "Open my emergency card",
  "Find nearby hospitals",
  "Switch language to Hindi",
  "Read my allergies",
  "Translate I need a doctor to Tamil",
  "Book an appointment",
];

export function VoiceAgentPopup() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [fullScreenTranslation, setFullScreenTranslation] = useState<{
    text: string;
    phonetic: string;
    orig: string;
    lang: string;
  } | null>(null);

  const agent = useVoiceAgent();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const text = draft;
    setDraft("");
    void agent.sendMessage(text, { speakReply: false });
  }

  function handleClose() {
    if (agent.liveCallActive) {
      agent.endLiveCall();
    } else {
      agent.stopListening();
      agent.stopSpeaking();
    }
    setOpen(false);
  }

  const lastTwo = agent.messages.slice(-4);

  return (
    <>
      {!open && (
        <button
          type="button"
          className="voice-fab"
          onClick={() => setOpen(true)}
          aria-label="Open MediCard Voice Agent"
          title="Talk to MediCard Voice Agent"
        >
          <span className="voice-fab-ring" aria-hidden="true" />
          <Mic size={22} />
          <span className="voice-fab-label">Voice Agent</span>
        </button>
      )}

      {open && (
        <aside
          className="voice-popup-panel"
          role="dialog"
          aria-modal="false"
          aria-label="MediCard Automated Voice Agent"
        >
          <div className="voice-popup-head">
            <div className="voice-popup-title">
              <Sparkles size={17} />
              <div>
                <b>MediCard Voice Agent</b>
                <small>
                  {agent.voiceState === "listening"
                    ? "Listening to you…"
                    : agent.voiceState === "thinking"
                    ? "Working on it…"
                    : agent.voiceState === "speaking"
                    ? "Speaking…"
                    : agent.liveCallActive
                    ? "Live Talking On"
                    : "Just tell me what you need"}
                </small>
              </div>
            </div>
            <div className="voice-popup-head-btns">
              <Link
                href="/assistant"
                className="icon-ghost-btn"
                title="Expand to full chat"
                aria-label="Expand to full chat"
                onClick={() => setOpen(false)}
              >
                <ExternalLink size={16} />
              </Link>
              <button
                type="button"
                className="icon-ghost-btn"
                onClick={handleClose}
                aria-label="Close voice agent"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Live Orb Stage */}
          <div className={`voice-popup-orb-stage state-${agent.voiceState}`}>
            <button
              type="button"
              className={`voice-orb-btn state-${agent.voiceState}`}
              style={
                agent.voiceState === "listening" && agent.micLevel > 0.05
                  ? { transform: `scale(${(1 + agent.micLevel * 0.14).toFixed(3)})` }
                  : undefined
              }
              onClick={() => {
                if (agent.voiceState === "listening") {
                  agent.stopListening(false);
                } else if (agent.voiceState === "speaking") {
                  agent.stopSpeaking();
                  agent.startListening();
                } else {
                  agent.startLiveCall();
                }
              }}
              aria-label={
                agent.voiceState === "listening"
                  ? "Send what I said"
                  : agent.voiceState === "speaking"
                  ? "Interrupt and talk"
                  : "Tap to talk live"
              }
            >
              {agent.voiceState === "listening" ? (
                <Square size={22} />
              ) : agent.voiceState === "speaking" ? (
                <Volume2 size={26} />
              ) : (
                <Mic size={26} />
              )}
            </button>

            <div className={`voice-live-bars state-${agent.voiceState}`} aria-hidden="true">
              {[0.55, 0.9, 1.0, 0.75, 0.45].map((ratio, idx) => (
                <span
                  key={idx}
                  style={{
                    transform: `scaleY(${
                      agent.voiceState === "listening"
                        ? (0.35 + agent.micLevel * ratio * 1.1).toFixed(2)
                        : agent.voiceState === "speaking"
                        ? (0.45 + ratio * 0.75).toFixed(2)
                        : 0.25
                    })`,
                  }}
                />
              ))}
            </div>

            <div className="voice-orb-caption">
              {agent.liveTranscript
                ? `“${agent.liveTranscript}”`
                : agent.voiceState === "listening"
                ? "Listening… speak naturally"
                : agent.voiceState === "thinking"
                ? "Understanding & taking action…"
                : agent.voiceState === "speaking"
                ? "Tap orb anytime to interrupt & talk"
                : "Tap orb to talk live hands-free"}
            </div>

            <div className="voice-popup-call-controls">
              <button
                type="button"
                className={`pill-mini-btn ${agent.mode === "translate" ? "active" : ""}`}
                onClick={() => agent.setMode(agent.mode === "translate" ? "chat" : "translate")}
              >
                <Languages size={14} />
                <span>{agent.mode === "translate" ? "Translate ON" : "Translate"}</span>
              </button>

              {agent.mode === "translate" && (
                <select
                  className="pill-mini-select"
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
                className="pill-mini-btn"
                onClick={() => agent.setMuted(!agent.muted)}
                aria-label={agent.muted ? "Unmute voice replies" : "Mute voice replies"}
              >
                {agent.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                <span>{agent.muted ? "Muted" : "Voice On"}</span>
              </button>

              {agent.liveCallActive ? (
                <button
                  type="button"
                  className="pill-mini-btn danger"
                  onClick={() => agent.endLiveCall()}
                >
                  <PhoneOff size={14} />
                  <span>End</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="pill-mini-btn primary"
                  onClick={() => agent.startLiveCall()}
                >
                  <PhoneCall size={14} />
                  <span>Live Talk</span>
                </button>
              )}
            </div>
          </div>

          {agent.actionToast && (
            <div className="voice-popup-toast" role="status">
              <Check size={14} /> {agent.actionToast}
            </div>
          )}

          {agent.statusNote && <div className="voice-popup-status">{agent.statusNote}</div>}

          <div className="voice-popup-feed">
            {lastTwo.length === 0 ? (
              <div className="voice-popup-chips">
                {POPUP_QUICK_CMDS.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    className="voice-quick-chip"
                    onClick={() => void agent.sendMessage(cmd, { speakReply: true })}
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            ) : (
              lastTwo.map((msg) => (
                <div key={msg.id} className={`popup-msg ${msg.role}`}>
                  <p>{msg.text.replace(/\*\*/g, "")}</p>
                  {msg.actions?.map((action, idx) => {
                    const done = msg.confirmedIndexes?.includes(idx);
                    if (action.type === "translation") {
                      return (
                        <div key={idx} className="popup-translation-box">
                          <small>{action.targetLangLabel}</small>
                          <b>{action.translatedText}</b>
                          {action.phoneticNote && <span>{action.phoneticNote}</span>}
                          <div className="popup-tr-btns">
                            <button
                              type="button"
                              onClick={() => agent.speak(action.translatedText, action.targetLang)}
                            >
                              <Volume2 size={13} /> Listen
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setFullScreenTranslation({
                                  text: action.translatedText,
                                  phonetic: action.phoneticNote,
                                  orig: action.originalText,
                                  lang: action.targetLang,
                                })
                              }
                            >
                              Show Doctor
                            </button>
                          </div>
                        </div>
                      );
                    }
                    if (
                      action.type === "call_emergency" ||
                      action.type === "sign_out" ||
                      action.type === "update_health" ||
                      action.type === "create_ticket" ||
                      action.type === "create_refund"
                    ) {
                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`popup-confirm-btn ${done ? "done" : ""}`}
                          disabled={done}
                          onClick={() => void agent.confirmAction(msg.id, idx, action)}
                        >
                          {done ? <Check size={13} /> : null}
                          <span>{done ? "Completed" : `Confirm: ${action.label}`}</span>
                        </button>
                      );
                    }
                    return null;
                  })}
                </div>
              ))
            )}
          </div>

          <form className="voice-popup-composer" onSubmit={handleSubmit}>
            <button
              type="button"
              className={`popup-mic-icon ${agent.voiceState === "listening" ? "listening" : ""}`}
              onClick={() =>
                agent.voiceState === "listening"
                  ? agent.stopListening(false)
                  : agent.startListening()
              }
              aria-label="Speak command"
            >
              {agent.voiceState === "listening" ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                agent.mode === "translate"
                  ? "Type or speak to translate…"
                  : "Tell me anything to do or ask…"
              }
            />
            <button type="submit" className="popup-send-icon" disabled={!draft.trim()} aria-label="Send">
              <Send size={16} />
            </button>
          </form>
        </aside>
      )}

      {fullScreenTranslation && (
        <div className="voice-fullscreen-overlay" role="dialog" aria-modal="true">
          <div className="voice-fullscreen-card">
            <div className="voice-fullscreen-top">
              <span>Show this screen to the doctor or nurse</span>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setFullScreenTranslation(null)}
              >
                Close
              </button>
            </div>
            <div className="voice-fullscreen-main">{fullScreenTranslation.text}</div>
            {fullScreenTranslation.phonetic && (
              <p className="voice-fullscreen-phonetic">{fullScreenTranslation.phonetic}</p>
            )}
            <p className="voice-fullscreen-orig">Original: {fullScreenTranslation.orig}</p>
            <button
              type="button"
              className="primary-button voice-fullscreen-speak"
              onClick={() => agent.speak(fullScreenTranslation.text, fullScreenTranslation.lang)}
            >
              <Volume2 size={22} /> Read Aloud
            </button>
          </div>
        </div>
      )}
    </>
  );
}
