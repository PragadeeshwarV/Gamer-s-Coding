import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  Mic,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  requestCameraStream,
  requestMicrophoneStream,
  stopStreamTracks,
  type MediaDeviceStatus,
} from '../services/interviewMedia';

export interface ConsentSetupResult {
  cameraStream: MediaStream | null;
  micStream: MediaStream | null;
  cameraStatus: MediaDeviceStatus;
  micStatus: MediaDeviceStatus;
  recordingEnabled: boolean;
  cameraConsented: boolean;
  micConsented: boolean;
  thirdPartyConsentConfirmed: boolean;
  aiVoiceEnabled: boolean;
}

interface Props {
  mode: 'simulator' | 'preparation' | 'real_world';
  roleLabel: string;
  reducedMotion: boolean;
  onCancel: () => void;
  onConfirm: (res: ConsentSetupResult) => void;
}

export const ConsentAndSafetyModal: React.FC<Props> = ({
  mode,
  roleLabel,
  reducedMotion,
  onCancel,
  onConfirm,
}) => {
  const [camStatus, setCamStatus] = useState<MediaDeviceStatus>('idle');
  const [micStatus, setMicStatus] = useState<MediaDeviceStatus>('idle');
  const [camError, setCamError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [camStream, setCamStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const [wantRecording, setWantRecording] = useState(mode === 'real_world');
  const [recordingConsentChecked, setRecordingConsentChecked] = useState(false);
  const [thirdPartyConsentChecked, setThirdPartyConsentChecked] = useState(false);
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(mode !== 'real_world');
  const [showPrivacyDetails, setShowPrivacyDetails] = useState(false);

  const handleRequestCamera = async () => {
    setCamStatus('requesting');
    setCamError(null);
    stopStreamTracks(camStream);
    const res = await requestCameraStream('user');
    setCamStream(res.stream);
    setCamStatus(res.status);
    if (res.error) setCamError(res.error);
  };

  const handleRequestMic = async () => {
    setMicStatus('requesting');
    setMicError(null);
    stopStreamTracks(micStream);
    const res = await requestMicrophoneStream();
    setMicStream(res.stream);
    setMicStatus(res.status);
    if (res.error) setMicError(res.error);
  };

  const handleAbort = () => {
    stopStreamTracks(camStream);
    stopStreamTracks(micStream);
    onCancel();
  };

  const canProceedWithRecording =
    wantRecording &&
    recordingConsentChecked &&
    (camStatus === 'granted' || micStatus === 'granted') &&
    (mode !== 'real_world' || thirdPartyConsentChecked);

  const canProceedWithoutRecording = mode !== 'real_world' && !wantRecording;

  const handleContinue = () => {
    if (mode === 'real_world' && !canProceedWithRecording) return;
    if (!canProceedWithRecording && !canProceedWithoutRecording) return;
    onConfirm({
      cameraStream: camStream,
      micStream: micStream,
      cameraStatus: camStatus,
      micStatus: micStatus,
      recordingEnabled: wantRecording && canProceedWithRecording,
      cameraConsented: camStatus === 'granted',
      micConsented: micStatus === 'granted',
      thirdPartyConsentConfirmed: thirdPartyConsentChecked,
      aiVoiceEnabled,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#16161B]/75 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5 sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pt-[max(1.25rem,env(safe-area-inset-top))] backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-modal-title"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-2xl rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46] dark:text-[#6EE7B7]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Candidate Safety, Privacy &amp; Device Consent
            </div>
            <h2 id="consent-modal-title" className="font-display text-lg sm:text-xl font-extrabold text-[var(--ink-primary)]">
              {mode === 'real_world'
                ? 'Real-World Face-to-Face Interview Recording Consent'
                : `Configure Video & Audio — ${roleLabel}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleAbort}
            aria-label="Cancel and close"
            className="rounded-xl p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clear retention & privacy disclosures */}
        <div className="rounded-2xl border border-[#DC415F]/25 bg-[#FDF2F4] dark:bg-[#2A151B]/50 p-3.5 text-xs space-y-2 text-[var(--ink-primary)]">
          <div className="flex items-center gap-1.5 font-bold text-[#DC415F] dark:text-[#F5B0BE]">
            <Clock className="h-4 w-4" />
            Temporary 30-Minute Recording Policy &amp; Automatic Deletion
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--ink-secondary)]">
            <li>
              <strong>What is recorded (only if you consent):</strong> your camera preview and microphone audio, synced with round/question timeline timestamps.
            </li>
            <li>
              <strong>Why it is recorded:</strong> solely so you can replay and download your practice or consented interview session to review your answers and pacing.
            </li>
            <li>
              <strong>Automatic permanent deletion after 30 minutes:</strong> once finished, recordings stay in private authenticated storage for <strong>30 minutes</strong> for replay/download, and are then <strong>permanently deleted</strong> automatically from server storage (your written transcripts, scores, code, MCQs, and reports remain saved in your account).
            </li>
            <li>
              <strong>Strict safety guarantees:</strong> zero hidden recording, zero AI model training on your media, zero third-party/employer sharing, and private short-lived signed access links only. Compliant with Indian privacy and data-protection principles (DPDP consent &amp; purpose limitation).
            </li>
          </ul>
          <button
            type="button"
            onClick={() => setShowPrivacyDetails((v) => !v)}
            className="text-[11px] font-bold text-[#DC415F] underline"
          >
            {showPrivacyDetails ? 'Hide full privacy summary' : 'Read full privacy & AI disclosure'}
          </button>
          {showPrivacyDetails && (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-[11px] text-[var(--ink-secondary)] space-y-1">
              <p>• Camera and microphone tracks are requested separately and stopped immediately on exit or consent withdrawal.</p>
              <p>• Assessment scores reflect technical accuracy, reasoning, clarity, and problem-solving — never facial expressions, emotion, disability, appearance, or accent.</p>
              <p>• In AI interviews, interviewers are clearly labelled AI personas, never real human recruiters.</p>
            </div>
          )}
        </div>

        {/* Real-World Interview Mandatory Third-Party Consent */}
        {mode === 'real_world' && (
          <div className="rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] dark:bg-[#451A03]/40 p-3.5 text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-[#B45309] dark:text-[#FCD34D]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Mandatory Third-Party Disclosure &amp; Consent Notice
            </div>
            <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
              Recording a real-world or external interview is <strong>not automatically permitted</strong>. Recording third parties without informing them or without explicit consent may violate privacy, workplace, or recording laws. Gamer&apos;s Coding never provides covert recording or hides OS indicators.
            </p>
            <label className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] p-2.5 text-[11px] font-semibold text-[var(--ink-primary)] cursor-pointer border border-[#FCD34D]/60">
              <input
                type="checkbox"
                checked={thirdPartyConsentChecked}
                onChange={(e) => setThirdPartyConsentChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <Users className="inline h-3.5 w-3.5 mr-1 text-[#B45309]" />
                I confirm that <strong>every identifiable person being recorded</strong> has been clearly informed and has given explicit consent under applicable privacy/recording laws.
              </span>
            </label>
          </div>
        )}

        {/* Separate Camera & Microphone Permission Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-primary)]">
              <span className="flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-[#DC415F]" /> Camera Permission
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] uppercase ${
                  camStatus === 'granted'
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : camStatus === 'denied' || camStatus === 'unavailable' || camStatus === 'error'
                    ? 'bg-[#FEF2F2] text-[#991B1B]'
                    : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                }`}
              >
                {camStatus}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestCamera()}
              className="w-full rounded-xl border border-[#DC415F] px-3 py-2 text-xs font-bold text-[#DC415F] hover:bg-[#DC415F]/10"
            >
              {camStatus === 'granted' ? 'Camera Ready ✓' : 'Allow / Test Camera'}
            </button>
            {camError && <p className="text-[11px] text-[#B91C1C]">{camError}</p>}
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-primary)]">
              <span className="flex items-center gap-1.5">
                <Mic className="h-4 w-4 text-[#DC415F]" /> Microphone Permission
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] uppercase ${
                  micStatus === 'granted'
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : micStatus === 'denied' || micStatus === 'unavailable' || micStatus === 'error'
                    ? 'bg-[#FEF2F2] text-[#991B1B]'
                    : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                }`}
              >
                {micStatus}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestMic()}
              className="w-full rounded-xl border border-[#DC415F] px-3 py-2 text-xs font-bold text-[#DC415F] hover:bg-[#DC415F]/10"
            >
              {micStatus === 'granted' ? 'Microphone Ready ✓' : 'Allow / Test Microphone'}
            </button>
            {micError && <p className="text-[11px] text-[#B91C1C]">{micError}</p>}
          </div>
        </div>

        {/* Recording & AI Voice Checkboxes */}
        <div className="space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs">
          {mode !== 'real_world' && (
            <>
              <label className="flex items-center gap-2 font-semibold text-[var(--ink-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiVoiceEnabled}
                  onChange={(e) => setAiVoiceEnabled(e.target.checked)}
                />
                Enable AI Interviewer Voice Playback &amp; Natural Turn-Taking
              </label>

              <label className="flex items-center gap-2 font-semibold text-[var(--ink-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={wantRecording}
                  onChange={(e) => {
                    setWantRecording(e.target.checked);
                    if (!e.target.checked) setRecordingConsentChecked(false);
                  }}
                />
                Record this interview (camera/mic) with 30-minute replay &amp; download window
              </label>
            </>
          )}

          {wantRecording && (
            <label className="flex items-start gap-2 rounded-xl border border-[#DC415F]/40 bg-[var(--bg-surface)] p-2.5 font-semibold text-[var(--ink-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={recordingConsentChecked}
                onChange={(e) => setRecordingConsentChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <Lock className="inline h-3.5 w-3.5 mr-1 text-[#DC415F]" />
                I explicitly consent to record my camera/microphone stream for this session, understand the visible recording indicator, and accept automatic permanent deletion after 30 minutes.
              </span>
            </label>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleAbort}
            className="rounded-xl border border-[var(--border-hairline)] px-4 py-2.5 text-xs font-bold text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {mode !== 'real_world' && !wantRecording && (
              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                <CheckCircle2 className="h-4 w-4" />
                Enter Live Room (Text / Optional Mic, No Recording)
              </button>
            )}

            {wantRecording && (
              <button
                type="button"
                disabled={!canProceedWithRecording}
                onClick={handleContinue}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {mode === 'real_world'
                  ? 'Confirm Consent & Start Consented Recording'
                  : 'Consent Confirmed & Enter Recorded Room'}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
