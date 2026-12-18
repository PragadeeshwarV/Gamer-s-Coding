import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Mic,
  MicOff,
  Pause,
  Play,
  ShieldAlert,
  Square,
  Users,
} from 'lucide-react';
import { apiClient, type InterviewRecordingItem } from '../services/api';
import {
  formatDurationClock,
  InterviewMediaRecorderController,
  startVadMonitor,
  stopStreamTracks,
  type RecorderStatusSnapshot,
} from '../services/interviewMedia';
import { ConsentAndSafetyModal, type ConsentSetupResult } from './ConsentAndSafetyModal';

interface Props {
  reducedMotion: boolean;
  onCompletedRecording: (rec: InterviewRecordingItem) => void;
  onRefreshNotifications?: () => void;
}

export const RealWorldRecorderPanel: React.FC<Props> = ({
  reducedMotion,
  onCompletedRecording,
  onRefreshNotifications,
}) => {
  const [title, setTitle] = useState('External Interview Practice Review');
  const [role, setRole] = useState('Software Developer');
  const [showConsentModal, setShowConsentModal] = useState(false);

  const [camStream, setCamStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [camEnabled, setCamEnabled] = useState(true);
  const [micMuted, setMicMuted] = useState(false);
  const [vadLevel, setVadLevel] = useState(0);
  const [noteText, setNoteText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [snap, setSnap] = useState<RecorderStatusSnapshot>({
    state: 'idle',
    recordingId: null,
    elapsedSec: 0,
    uploadedChunks: 0,
    pendingChunks: 0,
    bytesUploaded: 0,
    error: null,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<InterviewMediaRecorderController | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.srcObject = camStream && camEnabled ? camStream : null;
    }
  }, [camStream, camEnabled]);

  // Voice level visualizer
  useEffect(() => {
    if (!micStream || micMuted) {
      setVadLevel(0);
      return;
    }
    return startVadMonitor(micStream, {
      onLevel: (lvl) => setVadLevel(lvl),
    });
  }, [micStream, micMuted]);

  // Periodic elapsed refresh while active
  useEffect(() => {
    if (snap.state !== 'recording' && snap.state !== 'paused') return;
    const id = window.setInterval(() => {
      if (recorderRef.current) {
        setSnap((prev) => ({
          ...prev,
          elapsedSec: recorderRef.current ? recorderRef.current.getElapsedSec() : prev.elapsedSec,
        }));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [snap.state]);

  // Cleanup hardware tracks safely on unmount
  useEffect(() => {
    return () => {
      stopStreamTracks(camStream);
      stopStreamTracks(micStream);
    };
  }, [camStream, micStream]);

  const handleStartWithConsent = async (consent: ConsentSetupResult) => {
    setShowConsentModal(false);
    setErrorMsg(null);
    if (!consent.recordingEnabled || !consent.thirdPartyConsentConfirmed) {
      stopStreamTracks(consent.cameraStream);
      stopStreamTracks(consent.micStream);
      setErrorMsg('Real-world interview recording requires explicit candidate AND third-party participant consent.');
      return;
    }

    try {
      const created = await apiClient.createRecordingSession({
        mode: 'real_world',
        title: title.trim() || 'Real-World Face-to-Face Interview',
        role: role.trim() || 'Interview Session',
        cameraConsented: consent.cameraConsented,
        micConsented: consent.micConsented,
        recordingConsented: true,
        thirdPartyConsentConfirmed: true,
        consentStatement: 'All identifiable participants informed and consented under applicable privacy laws.',
      });

      const controller = new InterviewMediaRecorderController((next) => setSnap(next));
      recorderRef.current = controller;
      setCamStream(consent.cameraStream);
      setMicStream(consent.micStream);
      setCamEnabled(Boolean(consent.cameraStream));
      setMicMuted(false);

      await controller.start({
        recordingId: created.recording.id,
        cameraStream: consent.cameraStream,
        micStream: consent.micStream,
      });
    } catch (err) {
      stopStreamTracks(consent.cameraStream);
      stopStreamTracks(consent.micStream);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to initialize recording session.');
    }
  };

  const toggleCam = () => {
    const next = !camEnabled;
    camStream?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const toggleMic = () => {
    const nextMuted = !micMuted;
    micStream?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  };

  const addMarkerNote = () => {
    if (!noteText.trim() || !recorderRef.current) return;
    recorderRef.current.addMarker({
      kind: 'note',
      roundTitle: noteText.trim(),
    });
    setNoteText('');
  };

  const handleFinishRecording = async () => {
    if (!recorderRef.current) return;
    setErrorMsg(null);
    try {
      const finalized = await recorderRef.current.stopAndFinalize();
      stopStreamTracks(camStream);
      stopStreamTracks(micStream);
      setCamStream(null);
      setMicStream(null);
      onRefreshNotifications?.();
      if (finalized) {
        onCompletedRecording(finalized);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Recording finalization failed.');
    }
  };

  const handleWithdraw = async () => {
    if (recorderRef.current) {
      await recorderRef.current.withdrawAndAbort('Candidate withdrew real-world recording consent');
    }
    stopStreamTracks(camStream);
    stopStreamTracks(micStream);
    setCamStream(null);
    setMicStream(null);
  };

  const isActive = snap.state === 'recording' || snap.state === 'paused' || snap.state === 'uploading';

  return (
    <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFBEB] dark:bg-[#451A03]/50 px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-[#FCD34D]">
            <Users className="h-3.5 w-3.5" />
            Consented Real-World Face-to-Face Recorder
          </div>
          <h3 className="mt-1 font-display text-lg font-extrabold text-[var(--ink-primary)]">
            Record an External / In-Person Interview (Only With All Parties&apos; Consent)
          </h3>
          <p className="text-xs text-[var(--ink-secondary)]">
            Separate feature subject to device permissions, participant consent, and applicable privacy laws. Never operates covertly; auto-deletes after 30 minutes.
          </p>
        </div>

        {isActive && (
          <div className="inline-flex items-center gap-2 rounded-full bg-[#DC2626] px-3.5 py-1.5 text-xs font-extrabold text-white shrink-0">
            <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" />
            REC {formatDurationClock(snap.elapsedSec)}
          </div>
        )}
      </div>

      {(errorMsg || snap.error) && (
        <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg || snap.error}</span>
        </div>
      )}

      {!isActive ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-[var(--ink-secondary)]">Session Label</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-bold text-[var(--ink-secondary)]">Role / Context</span>
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowConsentModal(true)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#B45309] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#92400E]"
          >
            <ShieldAlert className="h-4 w-4" />
            Review Consent &amp; Start Recording
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center">
            {camStream && camEnabled ? (
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
            ) : (
              <div className="text-center text-white/75 text-xs space-y-1">
                <CameraOff className="h-8 w-8 mx-auto" />
                <div>Camera Paused / Audio-Only Mode</div>
              </div>
            )}
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between rounded-xl bg-black/65 px-3 py-1.5 text-[11px] text-white">
              <span>Mic Level: {vadLevel}%</span>
              <span>Chunks Saved: {snap.uploadedChunks}</span>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleMic}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold text-[var(--ink-primary)]"
              >
                {micMuted ? <MicOff className="h-3.5 w-3.5 text-[#DC2626]" /> : <Mic className="h-3.5 w-3.5 text-[#0F766E]" />}
                {micMuted ? 'Unmute Mic' : 'Mute Mic'}
              </button>
              <button
                type="button"
                onClick={toggleCam}
                disabled={!camStream}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold text-[var(--ink-primary)] disabled:opacity-50"
              >
                {camEnabled ? <Camera className="h-3.5 w-3.5 text-[#0F766E]" /> : <CameraOff className="h-3.5 w-3.5" />}
                {camEnabled ? 'Camera Off' : 'Camera On'}
              </button>
              <button
                type="button"
                onClick={() => (snap.state === 'paused' ? recorderRef.current?.resume() : recorderRef.current?.pause())}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold text-[var(--ink-primary)]"
              >
                {snap.state === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {snap.state === 'paused' ? 'Resume Recording' : 'Pause Recording'}
              </button>
            </div>

            <div className="flex gap-2">
              <input
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add timestamp bookmark (e.g. System design question)..."
                className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
              />
              <button
                type="button"
                onClick={addMarkerNote}
                className="rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-bold text-white"
              >
                <Clock className="inline h-3.5 w-3.5 mr-1" /> Mark
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={snap.state === 'uploading'}
                onClick={() => void handleFinishRecording()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#065F46] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {snap.state === 'uploading' ? 'Finalising Recording...' : 'Stop & Finalise (30-Min Window)'}
              </button>
              <button
                type="button"
                onClick={() => void handleWithdraw()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2.5 text-xs font-bold text-[#991B1B]"
              >
                <Square className="h-3.5 w-3.5" />
                Withdraw Consent &amp; Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {showConsentModal && (
        <ConsentAndSafetyModal
          mode="real_world"
          roleLabel={role}
          reducedMotion={reducedMotion}
          onCancel={() => setShowConsentModal(false)}
          onConfirm={(res) => void handleStartWithConsent(res)}
        />
      )}
    </div>
  );
};
