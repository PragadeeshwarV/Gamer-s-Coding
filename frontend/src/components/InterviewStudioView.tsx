import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  HelpCircle,
  History,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Subtitles,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { voiceEngine } from '@engine/index';
import { LANGUAGE_MAP } from '@shared/languages';
import type { ProgrammingLanguage } from '@shared/types';
import {
  apiClient,
  type InterviewCatalog,
  type InterviewListSummary,
  type InterviewRecordingItem,
  type InterviewReportSummary,
  type InterviewSessionDetail,
  type PlaygroundRunResult,
  type RuntimeLanguageInfo,
  type StageFearDrillItem,
} from '../services/api';
import {
  formatCountdownRemaining,
  formatDurationClock,
  InterviewMediaRecorderController,
  requestCameraStream,
  requestMicrophoneStream,
  startVadMonitor,
  stopStreamTracks,
  type MediaDeviceStatus,
  type RecorderStatusSnapshot,
} from '../services/interviewMedia';
import { SpeechRecognitionController } from '../services/speechTranscript';
import { CodeEditorPane } from './CodeEditorPane';
import { ConsentAndSafetyModal, type ConsentSetupResult } from './ConsentAndSafetyModal';
import { HumanRecruitmentHub } from './HumanRecruitmentHub';
import { InterviewerAvatar, type InterviewerAnimalId } from './InterviewerAvatar';
import { InterviewReplayView } from './InterviewReplayView';
import { LanguageSelector } from './LanguageSelector';
import { PresentationRoundPanel } from './PresentationRoundPanel';
import { RealWorldRecorderPanel } from './RealWorldRecorderPanel';
import { StrictInterviewGuard } from './StrictInterviewGuard';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  myUserId?: string;
  onStrictChange?: (locked: boolean) => void;
  onRefreshNotifications?: () => void;
}

export const InterviewStudioView: React.FC<Props> = ({
  reducedMotion,
  themeMode,
  myUserId = '',
  onStrictChange,
  onRefreshNotifications,
}) => {
  const [studioTrack, setStudioTrack] = useState<'ai_practice' | 'human_recruitment'>('ai_practice');
  const [catalog, setCatalog] = useState<InterviewCatalog | null>(null);
  const [historyList, setHistoryList] = useState<InterviewListSummary[]>([]);
  const [reportsList, setReportsList] = useState<InterviewReportSummary[]>([]);
  const [recordingsList, setRecordingsList] = useState<InterviewRecordingItem[]>([]);
  const [weakAreas, setWeakAreas] = useState<Array<{ category: string; avgScore: number; attempts: number }>>([]);

  // Configuration state
  const [mode, setMode] = useState<'simulation' | 'preparation'>('simulation');
  const [role, setRole] = useState('Software Developer');
  const [companyStyle, setCompanyStyle] = useState('General Tech');
  const [experienceLevel, setExperienceLevel] = useState<'beginner' | 'fresher' | 'internship' | 'experienced'>('fresher');
  const [difficulty, setDifficulty] = useState<'adaptive' | 'easy' | 'medium' | 'hard'>('adaptive');
  const [language, setLanguage] = useState<ProgrammingLanguage>('python');
  const [runtimeCatalog, setRuntimeCatalog] = useState<RuntimeLanguageInfo[]>([]);
  const [skillsInput, setSkillsInput] = useState('Python, SQL, REST APIs');
  const [jobDescription, setJobDescription] = useState('');
  const [topicFocus, setTopicFocus] = useState('mixed');
  const [includeGD, setIncludeGD] = useState(true);
  const [includePresentation, setIncludePresentation] = useState(true);
  const [strictModeConfig, setStrictModeConfig] = useState(false);
  const [stageFearMode, setStageFearMode] = useState(false);
  const [stageFearDrills, setStageFearDrills] = useState<StageFearDrillItem[]>([]);
  const [selectedDrillLevel, setSelectedDrillLevel] = useState(1);
  const [customDrillTopic, setCustomDrillTopic] = useState('');

  // Active interview & replay view
  const [activeInterview, setActiveInterview] = useState<InterviewSessionDetail | null>(null);
  const [activeCodeLang, setActiveCodeLang] = useState<ProgrammingLanguage>('python');
  const [sandboxRunResult, setSandboxRunResult] = useState<PlaygroundRunResult | null>(null);
  const [runningSandbox, setRunningSandbox] = useState(false);
  const [roundNotice, setRoundNotice] = useState<string | null>(null);
  const [replayTarget, setReplayTarget] = useState<{
    recording: InterviewRecordingItem;
    interview?: InterviewSessionDetail | null;
  } | null>(null);

  const [answerText, setAnswerText] = useState('');
  const [interimSpeech, setInterimSpeech] = useState('');
  const [selectedMcqIdx, setSelectedMcqIdx] = useState<number | null>(null);
  const [codeSubmission, setCodeSubmission] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [clarifying, setClarifying] = useState(false);
  const [clarifyNote, setClarifyNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const lastSubmittedTurnIdRef = useRef<string | null>(null);

  // Per-mount state ensures every deliberate entry replays the studio opening with variation
  const [studioCalibrated, setStudioCalibrated] = useState<boolean>(() => Boolean(reducedMotion));
  const [sessionPaused, setSessionPaused] = useState<boolean>(false);
  const [confirmSessionAction, setConfirmSessionAction] = useState<'finish' | 'exit' | null>(null);
  const [confirmDeleteRecId, setConfirmDeleteRecId] = useState<string | null>(null);

  const completeCalibration = () => {
    setStudioCalibrated(true);
  };

  // Pre-start consent modal
  const [showConsentModal, setShowConsentModal] = useState(false);

  // Live call media, VAD & recording state
  const [elapsedSec, setElapsedSec] = useState(0);
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(false);
  const [speakingAi, setSpeakingAi] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [liveCaptionText, setLiveCaptionText] = useState('');
  const [micConsent, setMicConsent] = useState(false);
  const [listeningMic, setListeningMic] = useState(false);
  const [vadLevel, setVadLevel] = useState(0);
  const [vadSpeaking, setVadSpeaking] = useState(false);
  const [vadSilenceCue, setVadSilenceCue] = useState(false);

  const [camStream, setCamStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [camStatus, setCamStatus] = useState<MediaDeviceStatus>('idle');
  const [micStatus, setMicStatus] = useState<MediaDeviceStatus>('idle');
  const [camEnabled, setCamEnabled] = useState(true);
  const [micMuted, setMicMuted] = useState(false);
  const [recSnap, setRecSnap] = useState<RecorderStatusSnapshot>({
    state: 'idle',
    recordingId: null,
    elapsedSec: 0,
    uploadedChunks: 0,
    pendingChunks: 0,
    bytesUploaded: 0,
    error: null,
  });

  const candidateVideoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<InterviewMediaRecorderController | null>(null);
  const speechCtrlRef = useRef<SpeechRecognitionController | null>(null);

  useEffect(() => {
    const ctrl = new SpeechRecognitionController({
      onTranscript: (snap) => {
        setAnswerText(snap.committed);
        setInterimSpeech(snap.interim);
      },
      onListeningChange: (listening) => setListeningMic(listening),
      onError: (msg) => setErrorMsg(msg),
    });
    speechCtrlRef.current = ctrl;
    return () => {
      ctrl.stop();
    };
  }, []);

  const loadCatalogAndHistory = useCallback(async () => {
    try {
      const [cat, list, recs, langs, drills] = await Promise.all([
        apiClient.getInterviewCatalog(),
        apiClient.listInterviews(),
        apiClient.listRecordings(),
        apiClient.getPlaygroundLanguages().catch(() => ({ languages: [] })),
        apiClient.getStageFearDrills().catch(() => ({ drills: [] })),
      ]);
      setCatalog(cat);
      setHistoryList(list.interviews);
      setReportsList(list.reports);
      setRecordingsList(recs.recordings);
      setWeakAreas(list.weakAreas);
      if (langs.languages?.length) setRuntimeCatalog(langs.languages);
      if (drills.drills?.length) setStageFearDrills(drills.drills);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    const isStrict = Boolean(
      activeInterview?.strictMode &&
        activeInterview.status === 'active' &&
        !activeInterview.report
    );
    onStrictChange?.(isStrict);
    return () => {
      if (!isStrict) onStrictChange?.(false);
    };
  }, [activeInterview?.strictMode, activeInterview?.status, activeInterview?.report, onStrictChange]);

  useEffect(() => {
    void loadCatalogAndHistory();
  }, [loadCatalogAndHistory]);

  // Attach candidate camera stream to preview tile cleanly
  useEffect(() => {
    const el = candidateVideoRef.current;
    if (el) {
      el.srcObject = camStream && camEnabled ? camStream : null;
    }
  }, [camStream, camEnabled, activeInterview?.id]);

  // Listen for unexpected camera/mic disconnects so UI notifies cleanly
  useEffect(() => {
    const onTrackEnded = () => {
      setErrorMsg('A camera or microphone device disconnected. Continuing safely — text answers remain active.');
    };
    camStream?.getVideoTracks().forEach((t) => t.addEventListener('ended', onTrackEnded));
    micStream?.getAudioTracks().forEach((t) => t.addEventListener('ended', onTrackEnded));
    return () => {
      camStream?.getVideoTracks().forEach((t) => t.removeEventListener('ended', onTrackEnded));
      micStream?.getAudioTracks().forEach((t) => t.removeEventListener('ended', onTrackEnded));
    };
  }, [camStream, micStream]);

  // Real-time Voice Activity Detection (VAD) while mic stream is live & unmuted
  useEffect(() => {
    if (!micStream || micMuted || !activeInterview || activeInterview.status !== 'active') {
      setVadLevel(0);
      setVadSpeaking(false);
      return;
    }
    return startVadMonitor(micStream, {
      silenceThresholdMs: 1800,
      onLevel: (lvl, isSpk) => {
        setVadLevel(lvl);
        setVadSpeaking(isSpk);
        if (isSpk) setVadSilenceCue(false);
      },
      onSpeechEnd: () => {
        setVadSilenceCue(true);
      },
    });
  }, [micStream, micMuted, activeInterview]);

  // Cleanup hardware tracks safely if user navigates away
  const releaseHardwareAndRecorder = useCallback(async (finalizeIfRecording = false) => {
    voiceEngine.stop();
    speechCtrlRef.current?.stop();
    setListeningMic(false);
    let finalizedRec: InterviewRecordingItem | null = null;
    if (finalizeIfRecording && recorderRef.current) {
      try {
        finalizedRec = await recorderRef.current.stopAndFinalize();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Recording finalization failed.');
      }
    }
    stopStreamTracks(camStream);
    stopStreamTracks(micStream);
    setCamStream(null);
    setMicStream(null);
    recorderRef.current = null;
    return finalizedRec;
  }, [camStream, micStream]);

  useEffect(() => {
    return () => {
      stopStreamTracks(camStream);
      stopStreamTracks(micStream);
      voiceEngine.stop();
    };
  }, [camStream, micStream]);

  // Live interview timer
  useEffect(() => {
    if (!activeInterview || activeInterview.status !== 'active' || sessionPaused) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeInterview, sessionPaused]);

  // Seed live coding starter code when entering live_coding round
  useEffect(() => {
    if (activeInterview?.codingProblem && !codeSubmission.trim()) {
      const starter =
        activeInterview.codingProblem.starterCode[activeInterview.language] ||
        activeInterview.codingProblem.starterCode.python ||
        '';
      setCodeSubmission(starter);
    }
  }, [activeInterview?.codingProblem, activeInterview?.language, codeSubmission]);

  const speakLatestPrompt = useCallback(
    (text: string, shouldSpeak = aiVoiceEnabled) => {
      if (!text) return;
      setLiveCaptionText(text);
      if (!shouldSpeak) return;
      // Suspend SpeechRecognition + echo guard while AI speaks so AI voice never transcribes as candidate speech
      speechCtrlRef.current?.setAiSpeaking(true);
      setSpeakingAi(true);
      voiceEngine.speak(text, {
        rate: 1.0,
        onStart: () => {
          speechCtrlRef.current?.setAiSpeaking(true);
          setSpeakingAi(true);
        },
        onEnd: () => {
          setSpeakingAi(false);
          speechCtrlRef.current?.setAiSpeaking(false);
        },
        onError: () => {
          setSpeakingAi(false);
          speechCtrlRef.current?.setAiSpeaking(false);
        },
      });
    },
    [aiVoiceEnabled]
  );

  const handleConfirmAndStart = async (consent: ConsentSetupResult) => {
    setShowConsentModal(false);
    setStarting(true);
    setErrorMsg(null);
    setElapsedSec(0);
    setAnswerText('');
    setInterimSpeech('');
    setSelectedMcqIdx(null);
    setCodeSubmission('');
    setSandboxRunResult(null);
    setRoundNotice(null);
    setLiveCaptionText('');
    lastSubmittedTurnIdRef.current = null;
    speechCtrlRef.current?.reset();

    setCamStream(consent.cameraStream);
    setMicStream(consent.micStream);
    setCamStatus(consent.cameraStatus);
    setMicStatus(consent.micStatus);
    setCamEnabled(Boolean(consent.cameraStream));
    setMicMuted(false);
    setMicConsent(consent.micConsented || consent.recordingEnabled);
    setAiVoiceEnabled(consent.aiVoiceEnabled);
    setActiveCodeLang(language);

    try {
      const created = await apiClient.startInterview({
        mode,
        role,
        companyStyle,
        domain: role,
        experienceLevel,
        difficulty,
        language,
        jobDescription,
        skills: skillsInput.split(',').map((s) => s.trim()).filter(Boolean),
        includeGroupDiscussion: includeGD,
        includePresentation,
        strictMode: mode === 'simulation' ? strictModeConfig : false,
        topicFocus,
      });

      if (consent.recordingEnabled && (consent.cameraStream || consent.micStream)) {
        const recSession = await apiClient.createRecordingSession({
          interviewId: created.id,
          mode: mode === 'simulation' ? 'simulator' : 'preparation',
          title: `${created.role} (${created.experienceLevel})`,
          role: created.role,
          cameraConsented: consent.cameraConsented,
          micConsented: consent.micConsented,
          recordingConsented: true,
          consentStatement: 'Candidate explicitly consented to 30-minute temporary private interview recording.',
        });
        const ctrl = new InterviewMediaRecorderController((s) => setRecSnap(s));
        recorderRef.current = ctrl;
        await ctrl.start({
          recordingId: recSession.recording.id,
          cameraStream: consent.cameraStream,
          micStream: consent.micStream,
        });
        ctrl.addMarker({
          kind: 'round_start',
          roundIndex: 0,
          roundTitle: created.rounds[0]?.title || 'Start',
          speakerName: created.turns[0]?.speakerName,
          turnIndex: 0,
          questionText: created.turns[0]?.questionText,
        });
      }

      setActiveInterview(created);
      const firstQ = created.turns[0]?.questionText;
      if (firstQ) speakLatestPrompt(firstQ, consent.aiVoiceEnabled);
      await loadCatalogAndHistory();
    } catch (err) {
      stopStreamTracks(consent.cameraStream);
      stopStreamTracks(consent.micStream);
      setCamStream(null);
      setMicStream(null);
      setErrorMsg(err instanceof Error ? err.message : 'Could not start interview.');
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitAnswer = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeInterview || submitting) return;
    const activeRound = activeInterview.rounds.find((r) => r.status === 'active');
    const isCoding = activeRound?.roundType === 'live_coding';
    const currentTurn = [...activeInterview.turns]
      .reverse()
      .find((t) => t.speaker === 'interviewer' && !t.candidateAnswer);
    const isMcq = currentTurn?.questionKind === 'mcq' && currentTurn.mcqOptions.length > 0;
    if (currentTurn && lastSubmittedTurnIdRef.current === currentTurn.id) {
      return;
    }

    // Commit any active final/interim dictation cleanly before saving to DB
    let finalAnswerText = answerText.trim();
    if (listeningMic && speechCtrlRef.current) {
      const snap = speechCtrlRef.current.stop();
      finalAnswerText = snap.committed.trim() || finalAnswerText;
      setAnswerText(finalAnswerText);
      setInterimSpeech('');
    } else if (interimSpeech.trim()) {
      finalAnswerText = finalAnswerText ? `${finalAnswerText} ${interimSpeech.trim()}` : interimSpeech.trim();
      setInterimSpeech('');
    }

    if (!finalAnswerText && !(isCoding && codeSubmission.trim()) && !(isMcq && selectedMcqIdx !== null)) {
      return;
    }

    setSubmitting(true);
    if (currentTurn) lastSubmittedTurnIdRef.current = currentTurn.id;
    setErrorMsg(null);
    voiceEngine.stop();
    speechCtrlRef.current?.setAiSpeaking(false);
    setSpeakingAi(false);

    const offsetSec = recorderRef.current ? recorderRef.current.getElapsedSec() : elapsedSec;
    if (recorderRef.current && currentTurn) {
      recorderRef.current.addMarker({
        kind: isMcq ? 'mcq' : isCoding ? 'coding' : 'answer',
        turnIndex: currentTurn.turnIndex,
        roundTitle: activeRound?.title,
        category: currentTurn.category,
        questionText: currentTurn.questionText,
        offsetSec,
      });
    }

    try {
      const res = await apiClient.submitInterviewAnswer(activeInterview.id, {
        turnId: currentTurn?.id,
        answer: finalAnswerText,
        codeSubmission: isCoding ? codeSubmission : '',
        codeLanguage: activeCodeLang || activeInterview.language,
        voiceTranscriptConsent: micConsent,
        mcqSelectedIndex: isMcq && selectedMcqIdx !== null ? selectedMcqIdx : undefined,
        timestampOffsetSec: offsetSec,
      });

      let updated = res.interview;
      const newActiveRound = updated.rounds.find((r) => r.status === 'active');
      if (newActiveRound && activeRound && newActiveRound.id !== activeRound.id) {
        setRoundNotice(`Round Complete (${activeRound.score}/100) — Advancing to Round ${newActiveRound.roundIndex + 1}: ${newActiveRound.title} with ${newActiveRound.interviewer.name}.`);
      }

      // If simulation finished all rounds, finalize recording immediately so the 30-min replay opens cleanly
      if (updated.report && recorderRef.current) {
        const finalized = await releaseHardwareAndRecorder(true);
        if (finalized) {
          updated = { ...updated, latestRecording: finalized };
        }
      }

      setActiveInterview(updated);
      setAnswerText('');
      setInterimSpeech('');
      speechCtrlRef.current?.reset();
      setSelectedMcqIdx(null);
      setVadSilenceCue(false);

      const latestUnanswered = [...updated.turns]
        .reverse()
        .find((t) => t.speaker === 'interviewer' && !t.candidateAnswer);
      if (latestUnanswered) {
        recorderRef.current?.addMarker({
          kind: 'question',
          turnIndex: latestUnanswered.turnIndex,
          roundTitle: updated.rounds.find((r) => r.status === 'active')?.title,
          speakerName: latestUnanswered.speakerName,
          category: latestUnanswered.category,
          questionText: latestUnanswered.questionText,
        });
        speakLatestPrompt(latestUnanswered.questionText);
      }

      onRefreshNotifications?.();
      await loadCatalogAndHistory();
    } catch (err) {
      lastSubmittedTurnIdRef.current = null;
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClarifyOrRepeat = async (intent: 'repeat' | 'clarify') => {
    if (!activeInterview) return;
    // Candidate interrupted: stop AI audio immediately so we never talk over the candidate
    voiceEngine.stop();
    setSpeakingAi(false);
    setClarifying(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.clarifyInterviewQuestion(activeInterview.id, {
        intent,
        utterance: intent === 'clarify' ? (clarifyNote.trim() || answerText.trim() || 'Could you clarify expected scope or constraints?') : '',
      });
      setClarifyNote('');
      recorderRef.current?.addMarker({
        kind: 'clarify',
        roundTitle: intent === 'repeat' ? 'Repeated question' : 'Clarified scope',
      });
      speakLatestPrompt(res.reply, aiVoiceEnabled);
      setLiveCaptionText(res.reply);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not clarify question.');
    } finally {
      setClarifying(false);
    }
  };

  const handleFinishEarly = async () => {
    if (!activeInterview) return;
    setErrorMsg(null);
    const finalized = await releaseHardwareAndRecorder(true);
    try {
      const res = await apiClient.finishInterview(activeInterview.id);
      const updated = finalized ? { ...res.interview, latestRecording: finalized } : res.interview;
      setActiveInterview(updated);
      onRefreshNotifications?.();
      await loadCatalogAndHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not finalize report.');
    }
  };

  const handleWithdrawRecording = async () => {
    if (recorderRef.current) {
      await recorderRef.current.withdrawAndAbort('Candidate withdrew consent during live interview');
      stopStreamTracks(camStream);
      stopStreamTracks(micStream);
      setCamStream(null);
      setMicStream(null);
      setCamStatus('idle');
      setMicStatus('idle');
      recorderRef.current = null;
      await loadCatalogAndHistory();
    }
  };

  const toggleCameraLive = async () => {
    if (camStream) {
      const next = !camEnabled;
      camStream.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
      setCamEnabled(next);
      return;
    }
    const res = await requestCameraStream('user');
    setCamStatus(res.status);
    if (res.stream) {
      setCamStream(res.stream);
      setCamEnabled(true);
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const toggleMicHardware = async () => {
    if (micStream) {
      const nextMuted = !micMuted;
      micStream.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
      setMicMuted(nextMuted);
      return;
    }
    const res = await requestMicrophoneStream();
    setMicStatus(res.status);
    if (res.stream) {
      setMicStream(res.stream);
      setMicMuted(false);
      setMicConsent(true);
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const toggleMicSpeechToText = () => {
    voiceEngine.stop();
    speechCtrlRef.current?.setAiSpeaking(false);
    setSpeakingAi(false);
    setErrorMsg(null);

    if (listeningMic && speechCtrlRef.current) {
      speechCtrlRef.current.stop();
      setInterimSpeech('');
      return;
    }
    setMicConsent(true);
    speechCtrlRef.current?.syncTypedText(answerText);
    speechCtrlRef.current?.start();
  };

  const handleRunLiveCodingSandbox = async () => {
    if (!codeSubmission.trim() || runningSandbox) return;
    setRunningSandbox(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.runPlayground({
        title: `Interview Practice (${activeCodeLang})`,
        language: activeCodeLang,
        code: codeSubmission,
      });
      setSandboxRunResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sandbox run failed.');
    } finally {
      setRunningSandbox(false);
    }
  };

  const downloadReport = () => {
    if (!activeInterview?.report) return;
    const r = activeInterview.report;
    const md = [
      `# Gamer's Coding Interview Report — ${r.role}`,
      `- Mode: ${r.mode} | Level: ${r.experienceLevel} | Style: ${r.companyStyle}`,
      `- Overall Score: ${r.overallScore}/100 (${r.passed ? 'Passed Practice Gate' : 'Needs Further Practice'})`,
      `- ${r.disclaimer}`,
      '',
      '## Round Scores',
      ...r.rounds.map((rd) => `- ${rd.title} (${rd.interviewer.name}): ${rd.score}/100 [${rd.status}] — ${rd.feedback}`),
      '',
      '## Strengths',
      ...r.strengths.map((s) => `- ${s}`),
      '',
      '## Areas to Improve',
      ...r.weaknesses.map((w) => `- ${w}`),
      '',
      '## Full Q&A, MCQ & Coding Transcript',
      ...r.transcript.map(
        (t) => `### Turn ${t.turnIndex + 1} (${formatDurationClock(t.timestampOffsetSec || 0)}) — ${t.speakerName} (${t.category})\nQ: ${t.questionText}\nA: ${t.candidateAnswer}\nScore: ${t.score}/100`
      ),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-report-${r.interviewId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openReplayForInterview = async (rec: InterviewRecordingItem, interviewObj?: InterviewSessionDetail | null) => {
    let loadedIv = interviewObj || null;
    if (!loadedIv && rec.interviewId) {
      try {
        loadedIv = await apiClient.getInterviewDetail(rec.interviewId);
      } catch {
        loadedIv = null;
      }
    }
    setReplayTarget({ recording: rec, interview: loadedIv });
  };

  const activeRound = activeInterview?.rounds.find((r) => r.status === 'active') || null;
  const failedRound = activeInterview?.rounds.find((r) => r.status === 'failed') || null;
  const currentInterviewer: InterviewerAnimalId =
    (activeRound?.interviewer.id as InterviewerAnimalId) || 'mayura';
  const pendingTurn = activeInterview
    ? [...activeInterview.turns].reverse().find((t) => t.speaker === 'interviewer' && !t.candidateAnswer)
    : null;
  const answeredTurns = activeInterview
    ? activeInterview.turns.filter((t) => Boolean(t.candidateAnswer))
    : [];
  const lastAnsweredTurn = answeredTurns.length ? answeredTurns[answeredTurns.length - 1] : null;
  const isRecordingActive =
    recSnap.state === 'recording' || recSnap.state === 'paused' || recSnap.state === 'uploading';

  // Dedicated Replay View when opened
  if (replayTarget) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <InterviewReplayView
          recording={replayTarget.recording}
          interview={replayTarget.interview}
          onRecordingUpdated={(updated) => {
            setReplayTarget((prev) => (prev ? { ...prev, recording: updated } : null));
            void loadCatalogAndHistory();
          }}
          onClose={() => setReplayTarget(null)}
        />
      </div>
    );
  }

  return (
    <div className="env-studio mx-auto max-w-6xl space-y-6 rounded-3xl p-1 sm:p-2">
      {!studioCalibrated && !activeInterview && (
        <FeatureOpeningScene
          scope="interview_studio"
          reducedMotion={reducedMotion}
          onComplete={completeCalibration}
        />
      )}
      {/* Studio Telemetry Header + Mode Switch */}
      <section className="rounded-3xl border border-white/15 bg-obsidian-studio p-5 text-white shadow-xl space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DC415F]/40 bg-[#DC415F]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5B0BE]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#DC415F]" />
              {studioTrack === 'human_recruitment'
                ? 'REAL HUMAN RECRUITMENT & LIVE WEBRTC ROOMS'
                : 'AI PRACTICE STUDIO · LABELLED SIMULATION'}
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              Adaptive Interview &amp; Recruitment Studio
            </h1>
            <p className="text-xs text-zinc-300">
              {studioTrack === 'human_recruitment'
                ? 'Connect live with real human interviewers, HR reviewers, and group discussion peers via invite codes, waiting rooms, and WebRTC video/chat.'
                : 'Role-calibrated AI panel rounds, timed MCQs, sandboxed coding, presentation delivery & Q&A drills, with consented 30-minute temporary replay.'}
            </p>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap gap-2 xl:shrink-0">
            <div className="flex max-w-full flex-wrap gap-1 rounded-2xl border border-white/15 bg-black/45 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setStudioTrack('ai_practice')}
                className={`rounded-xl px-3.5 py-2 transition-colors ${
                  studioTrack === 'ai_practice'
                    ? 'bg-[#DC415F] text-white'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                AI Practice Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  void releaseHardwareAndRecorder(false);
                  setActiveInterview(null);
                  setStudioTrack('human_recruitment');
                }}
                className={`rounded-xl px-3.5 py-2 transition-colors ${
                  studioTrack === 'human_recruitment'
                    ? 'bg-[#DC415F] text-white'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Real Human Interview Mode
              </button>
            </div>

            {studioTrack === 'ai_practice' && (
              <div className="flex max-w-full flex-wrap gap-1 rounded-2xl border border-white/15 bg-black/45 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    void releaseHardwareAndRecorder(false);
                    setStageFearMode(false);
                    setMode('simulation');
                    setActiveInterview(null);
                  }}
                  className={`rounded-xl px-3 py-2 transition-colors ${
                    !stageFearMode && mode === 'simulation'
                      ? 'bg-white text-[#18181B]'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Pipeline Simulator
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void releaseHardwareAndRecorder(false);
                    setStageFearMode(false);
                    setMode('preparation');
                    setActiveInterview(null);
                  }}
                  className={`rounded-xl px-3 py-2 transition-colors ${
                    !stageFearMode && mode === 'preparation'
                      ? 'bg-white text-[#18181B]'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Prep Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void releaseHardwareAndRecorder(false);
                    setStageFearMode(true);
                    setActiveInterview(null);
                  }}
                  className={`rounded-xl px-3 py-2 transition-colors ${
                    stageFearMode
                      ? 'bg-[#DC415F] text-white shadow-2xs'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Stage-Fear Practice
                </button>
              </div>
            )}
          </div>
        </div>

        {(errorMsg || recSnap.error) && (
          <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg || recSnap.error}</span>
          </div>
        )}
      </section>

      {studioTrack === 'human_recruitment' ? (
        <HumanRecruitmentHub
          myUserId={myUserId}
          reducedMotion={reducedMotion}
          onStrictChange={onStrictChange}
        />
      ) : !activeInterview && stageFearMode ? (
        <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div>
            <span className="rounded-full bg-[#FFFBEB] px-3 py-1 text-[11px] font-bold text-[#92400E]">
              Optional Stage-Fear Confidence Practice · Never Impacts Official Selection
            </span>
            <h2 className="mt-2 font-display text-xl font-bold text-[var(--ink-primary)]">
              Build Presentation Confidence Gradually
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Start with a calm 90-second problem summary and progress to a 5-minute architecture walkthrough with Q&amp;A.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {stageFearDrills.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDrillLevel(d.level)}
                className={`rounded-2xl border p-4 text-left transition-all ${
                  selectedDrillLevel === d.level
                    ? 'border-[#DC415F] bg-[#DC415F]/10'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="text-xs font-bold text-[#DC415F]">{d.title}</div>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">{d.prompt}</p>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role focus (e.g. Software Developer)"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={customDrillTopic}
              onChange={(e) => setCustomDrillTopic(e.target.value)}
              placeholder="Optional custom topic or project name"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={starting}
            onClick={() => {
              setStarting(true);
              void apiClient
                .startStageFearPractice({ role, drillLevel: selectedDrillLevel, customTopic: customDrillTopic })
                .then((created) => setActiveInterview(created))
                .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to start practice.'))
                .finally(() => setStarting(false));
            }}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white"
          >
            Start Presentation Confidence Practice
          </button>
        </section>
      ) : !activeInterview ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Setup Card */}
            <section className="lg:col-span-8 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
                {mode === 'simulation'
                  ? 'Configure Multi-Round Video / Voice Simulation'
                  : 'Configure Realistic Interview Preparation'}
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--ink-secondary)]">Target Job Role</span>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                  >
                    {(catalog?.roles || ['Software Developer', 'Python Developer', 'Customer Experience Engineer', 'Data Analyst']).map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--ink-secondary)]">Company Style (Public Pattern Simulation)</span>
                  <select
                    value={companyStyle}
                    onChange={(e) => setCompanyStyle(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                  >
                    {(catalog?.companyStyles || [{ id: 'General Tech', note: '' }]).map((cs) => (
                      <option key={cs.id} value={cs.id}>{cs.id}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--ink-secondary)]">Experience Level</span>
                  <select
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value as typeof experienceLevel)}
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="fresher">Fresher</option>
                    <option value="internship">Internship</option>
                    <option value="experienced">Experienced</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--ink-secondary)]">
                    {mode === 'simulation' ? 'Difficulty' : 'Prep Topic Focus'}
                  </span>
                  {mode === 'simulation' ? (
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                    >
                      <option value="adaptive">Adaptive (Scales with Answers)</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  ) : (
                    <select
                      value={topicFocus}
                      onChange={(e) => setTopicFocus(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                    >
                      {(catalog?.prepTopics || ['mixed', 'fundamentals', 'technical', 'sql_db', 'scenario']).map((t) => (
                        <option key={t} value={t}>{t.replace('_', ' ').toUpperCase()}</option>
                      ))}
                    </select>
                  )}
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--ink-secondary)]">Your Listed Skills</span>
                  <input
                    value={skillsInput}
                    onChange={(e) => setSkillsInput(e.target.value)}
                    placeholder="Python, SQL, React, Customer Triage..."
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                  />
                </label>

                <div className="space-y-1 text-xs">
                  <span className="block font-bold text-[var(--ink-secondary)]">Primary Coding Language</span>
                  <LanguageSelector
                    value={language}
                    onChange={setLanguage}
                    runtimeCatalog={runtimeCatalog}
                    allowedCategories={['executable', 'query']}
                    ariaLabel="Primary interview coding language"
                  />
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-bold text-[var(--ink-secondary)]">
                  Optional Job Description / Role Notes (used to tailor unseen questions)
                </span>
                <textarea
                  rows={2}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste key responsibilities or skills you are preparing for..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                />
              </label>

              {mode === 'simulation' && (
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
                    <input
                      type="checkbox"
                      checked={includeGD}
                      onChange={(e) => setIncludeGD(e.target.checked)}
                    />
                    Include Multi-Panelist Group Discussion Round (AI Practice)
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
                    <input
                      type="checkbox"
                      checked={includePresentation}
                      onChange={(e) => setIncludePresentation(e.target.checked)}
                    />
                    Include Project / Case Presentation Round &amp; Panel Q&amp;A
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#B45309]">
                    <input
                      type="checkbox"
                      checked={strictModeConfig}
                      onChange={(e) => setStrictModeConfig(e.target.checked)}
                    />
                    Activate Strict Interview Mode (locks navigation &amp; logs tab-switch / focus-loss events)
                  </label>
                </div>
              )}

              {/* Explicit Pre-Start Agenda & Privacy Summary */}
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
                    PLANNED AGENDA · {role.toUpperCase()}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                    Cam &amp; Mic: OFF until Consent
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(mode === 'simulation'
                    ? [
                        '1. Intro',
                        '2. Role Aptitude MCQ',
                        '3. Technical Discussion',
                        '4. Sandboxed Coding',
                        ...(role.toLowerCase().includes('data') ? ['5. SQL Practice'] : []),
                        ...(includeGD ? ['AI Group Discussion'] : []),
                        ...(includePresentation ? ['Presentation & Q&A'] : []),
                        'Final HR & Report',
                      ]
                    : [
                        `Prep Focus: ${topicFocus.replace('_', ' ')}`,
                        `Language: ${language}`,
                        'Targeted Follow-Ups',
                        'Written / Spoken Review',
                      ]
                  ).map((stage) => (
                    <span
                      key={stage}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                    >
                      {stage}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--ink-secondary)]">
                  Privacy guarantee: Camera and microphone remain inactive until you confirm permissions in the next step. If camera/mic permissions are unavailable or declined, every round supports full text-only completion.
                </p>
              </div>

              {/* AI Panel Simulation Roster */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 pt-2">
                {(catalog?.personas || []).map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-center"
                  >
                    <InterviewerAvatar animal={p.id} size="sm" reducedMotion={reducedMotion} />
                    <div className="mt-1.5 text-xs font-bold text-[var(--ink-primary)]">{p.name}</div>
                    <div className="font-mono text-[9.5px] text-[var(--ink-secondary)] line-clamp-2">{p.title}</div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowConsentModal(true)}
                disabled={starting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC415F] px-5 py-3 text-sm font-bold text-white hover:bg-[#B82E49] disabled:opacity-60"
              >
                <Video className="h-4 w-4" />
                {starting
                  ? 'Starting Room...'
                  : mode === 'simulation'
                  ? 'Configure Consent & Start Live Interview'
                  : 'Configure Consent & Start Prep Session'}
              </button>
            </section>

            {/* Weak Areas + Recordings + Saved History */}
            <aside className="lg:col-span-4 space-y-4">
              {recordingsList.some((r) => r.availableForReplay) && (
                <div className="rounded-3xl border border-[#DC415F]/35 bg-[#DC415F]/8 p-4 space-y-2.5">
                  <div className="text-xs font-extrabold text-[#DC415F] flex items-center gap-1.5">
                    <Video className="h-4 w-4" /> Temporary 30-Min Recordings Ready
                  </div>
                  {recordingsList
                    .filter((r) => r.availableForReplay)
                    .slice(0, 3)
                    .map((rec) => {
                      const cd = formatCountdownRemaining(rec.expiresAt, rec.remainingSeconds);
                      return (
                        <div
                          key={rec.id}
                          className="rounded-2xl border border-[#DC415F]/25 bg-[var(--bg-surface)] p-3 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between font-bold text-[var(--ink-primary)]">
                            <span className="truncate">{rec.title}</span>
                            <span className="font-mono text-[#B45309]">{cd.label}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void openReplayForInterview(rec)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#DC415F] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#B82E49]"
                          >
                            <Play className="h-3 w-3" /> Replay &amp; Download Recording
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}

              {weakAreas.length > 0 && (
                <div className="rounded-3xl border border-[#D97706]/30 bg-[var(--bg-surface)] p-4 space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#B45309] dark:text-[#FBBF24]">
                    Targeted Weak Areas Detected
                  </h3>
                  {weakAreas.slice(0, 4).map((w) => (
                    <div
                      key={w.category}
                      className="flex items-center justify-between rounded-xl bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold uppercase text-[var(--ink-primary)]">{w.category}</span>
                      <span className="font-bold text-[#D97706]">{w.avgScore}/100</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--ink-primary)]">
                  <History className="h-4 w-4 text-[#DC415F]" />
                  Saved Interviews &amp; Reports ({historyList.length})
                </h3>
                <div className="max-h-72 overflow-y-auto space-y-2">
                  {historyList.length === 0 ? (
                    <p className="text-xs text-[var(--ink-secondary)]">No saved interviews yet.</p>
                  ) : (
                    historyList.map((item) => {
                      const rec = item.latestRecording;
                      const cd = rec ? formatCountdownRemaining(rec.expiresAt, rec.remainingSeconds) : null;
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs space-y-1.5 hover:border-[#DC415F]"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              void apiClient.getInterviewDetail(item.id).then((d) => setActiveInterview(d))
                            }
                            className="w-full text-left"
                          >
                            <div className="flex items-center justify-between font-bold text-[var(--ink-primary)]">
                              <span>{item.role}</span>
                              <span className="text-[#DC415F]">{item.overallScore}/100</span>
                            </div>
                            <div className="mt-0.5 text-[10px] uppercase tracking-wider text-[var(--ink-secondary)]">
                              {item.mode} · {item.experienceLevel} · {item.status}
                            </div>
                          </button>

                          {rec && rec.availableForReplay && cd && !cd.expired && (
                            <button
                              type="button"
                              onClick={() => void openReplayForInterview(rec)}
                              className="inline-flex w-full items-center justify-between rounded-xl bg-[#ECFDF5] px-2.5 py-1 text-[10px] font-bold text-[#065F46]"
                            >
                              <span>▶ Watch / Download Replay</span>
                              <span className="font-mono">{cd.label}</span>
                            </button>
                          )}
                          {rec && rec.status === 'deleted' && (
                            <div className="text-[10px] text-[var(--ink-secondary)]">
                              Temporary video deleted (report &amp; transcript retained)
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                {reportsList.length > 0 && (
                  <div className="border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--ink-secondary)]">
                    Click any interview above to reopen transcripts, MCQs, code &amp; compare scores.
                  </div>
                )}
              </div>
            </aside>
          </div>

          {/* Separate Consented Real-World Face-to-Face Recorder */}
          <RealWorldRecorderPanel
            reducedMotion={reducedMotion}
            onCompletedRecording={(rec) => {
              void loadCatalogAndHistory();
              setReplayTarget({ recording: rec, interview: null });
            }}
            onRefreshNotifications={onRefreshNotifications}
          />
        </div>
      ) : (
        /* Live Video & Voice Interview / Prep Room */
        <div className="space-y-5">
          <StrictInterviewGuard
            active={Boolean(activeInterview.strictMode && activeInterview.status === 'active' && !activeInterview.report)}
            label={`${activeInterview.role} · Round ${(activeRound?.roundIndex ?? 0) + 1}`}
            existingWarningCount={activeInterview.integrityEvents?.length || 0}
            onIntegrityEvent={(eventType, detail) =>
              apiClient.logInterviewIntegrityEvent(activeInterview.id, {
                eventType,
                detail,
                roundId: activeRound?.id,
              })
            }
          />
          {/* Top Call Bar + Persistent Recording Status */}
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#FDF2F4] dark:bg-[#2A151B] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#DC415F] dark:text-[#F5B0BE]">
                    AI Interview Simulation · Practice Only (Not a Human Recruiter)
                  </span>
                  <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--ink-primary)]">
                    Round {(activeRound?.roundIndex ?? 0) + 1} of {activeInterview.rounds.length}
                  </span>
                  {isRecordingActive && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                      {recSnap.state === 'paused' ? 'REC PAUSED' : `REC ${formatDurationClock(recSnap.elapsedSec)}`}
                    </span>
                  )}
                </div>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[var(--ink-primary)]">
                  {activeRound?.interviewer.name || 'AI Coordinator'} ({activeRound?.interviewer.title || 'AI Simulation Guide'}) — {activeInterview.role}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-bold ${
                      speakingAi
                        ? 'bg-[#DBEAFE] text-[#1E3A8A]'
                        : submitting
                        ? 'bg-[#FFFBEB] text-[#B45309]'
                        : listeningMic || vadSpeaking
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    Turn State:{' '}
                    {speakingAi
                      ? 'AI Speaking (Mic Dictation Paused)'
                      : submitting
                      ? 'Evaluating Response...'
                      : listeningMic || vadSpeaking
                      ? 'Listening to You'
                      : 'Waiting for Your Answer'}
                  </span>
                  <span className="text-[var(--ink-secondary)]">
                    {activeInterview.companyStyleNotice}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-muted)] px-3 py-1.5 font-mono text-xs font-bold text-[var(--ink-primary)]">
                  <Clock className="h-3.5 w-3.5 text-[#DC415F]" />
                  {formatDurationClock(elapsedSec)}
                </span>

                <button
                  type="button"
                  onClick={() => void toggleMicHardware()}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    micStream && !micMuted
                      ? 'border-[#DC415F] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                  }`}
                >
                  {micStream && !micMuted ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                  {micStream ? (micMuted ? 'Unmute' : 'Mic On') : micStatus === 'denied' ? 'Mic Denied' : 'Enable Mic'}
                </button>

                <button
                  type="button"
                  onClick={() => void toggleCameraLive()}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    camStream && camEnabled
                      ? 'border-[#DC415F] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                  }`}
                >
                  {camStream && camEnabled ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
                  {camStream && camEnabled ? 'Cam On' : camStatus === 'denied' ? 'Cam Denied' : 'Cam Off'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !aiVoiceEnabled;
                    setAiVoiceEnabled(next);
                    if (!next) {
                      voiceEngine.stop();
                      setSpeakingAi(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                >
                  {aiVoiceEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#DC415F]" /> : <VolumeX className="h-3.5 w-3.5" />}
                  {aiVoiceEnabled ? 'Speaker On' : 'Speaker Off'}
                </button>

                <button
                  type="button"
                  onClick={() => setCaptionsEnabled((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                >
                  <Subtitles className="h-3.5 w-3.5 text-[#DC415F]" />
                  {captionsEnabled ? 'Captions' : 'No Captions'}
                </button>

                {isRecordingActive && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        recSnap.state === 'paused' ? recorderRef.current?.resume() : recorderRef.current?.pause()
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-3 py-1.5 text-xs font-bold text-[#B45309]"
                    >
                      {recSnap.state === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                      {recSnap.state === 'paused' ? 'Resume Rec' : 'Pause Rec'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleWithdrawRecording()}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1.5 text-xs font-bold text-[#991B1B]"
                    >
                      <ShieldOff className="h-3.5 w-3.5" /> Stop Rec
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSessionPaused((p) => !p)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    sessionPaused
                      ? 'border-[#DC415F] bg-[#DC415F] text-white'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                  }`}
                >
                  {sessionPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {sessionPaused ? 'Resume Timer' : 'Pause'}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmSessionAction('finish')}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1E40AF] px-3 py-1.5 text-xs font-bold text-white"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Finish &amp; Report
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmSessionAction('exit')}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  <LogOut className="h-3.5 w-3.5" /> Exit
                </button>
              </div>
            </div>

            {confirmSessionAction && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
                <span>
                  {confirmSessionAction === 'finish'
                    ? 'End this interview now and generate your round evaluation report?'
                    : 'Leave the live interview room? Camera/mic streams will stop immediately.'}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const act = confirmSessionAction;
                      setConfirmSessionAction(null);
                      if (act === 'finish') {
                        void handleFinishEarly();
                      } else {
                        void releaseHardwareAndRecorder(false);
                        setActiveInterview(null);
                      }
                    }}
                    className="rounded-lg bg-[#DC415F] px-3 py-1 font-bold text-white"
                  >
                    {confirmSessionAction === 'finish' ? 'Confirm Finish & Grade' : 'Confirm Exit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSessionAction(null)}
                    className="rounded-lg border border-amber-400 bg-white px-3 py-1 font-semibold"
                  >
                    Continue Session
                  </button>
                </div>
              </div>
            )}

            {/* Video Meeting Stage: AI Interviewer + Live Candidate Camera */}
            {!activeInterview.report && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 rounded-2xl bg-[#0F172A] p-4 text-white">
                <div className="md:col-span-8 flex flex-col justify-between gap-3 rounded-2xl bg-[#1E293B] p-4">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="font-bold text-[#F5B0BE]">
                      {activeRound?.interviewer.name || 'AI Coordinator'} · {activeRound?.interviewer.title || 'AI Panel'}
                    </span>
                    <span>
                      {speakingAi
                        ? 'Speaking...'
                        : submitting
                        ? 'Evaluating answer...'
                        : vadSpeaking
                        ? 'Listening to you...'
                        : 'Ready for your response'}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4 py-2">
                    <InterviewerAvatar
                      animal={currentInterviewer}
                      speaking={speakingAi}
                      listening={listeningMic || vadSpeaking}
                      thinking={submitting || clarifying}
                      reducedMotion={reducedMotion}
                      size="lg"
                    />
                    <div className="flex-1 space-y-2 text-center sm:text-left">
                      <p className="text-xs text-slate-300">
                        {activeRound?.interviewer.style || 'Natural adaptive recruitment conversation.'}
                      </p>
                      <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          disabled={clarifying || !pendingTurn}
                          onClick={() => void handleClarifyOrRepeat('repeat')}
                          className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-bold hover:bg-white/20 disabled:opacity-50"
                        >
                          <RefreshCw className="h-3 w-3" /> Repeat Question
                        </button>
                        <button
                          type="button"
                          disabled={clarifying || !pendingTurn}
                          onClick={() => void handleClarifyOrRepeat('clarify')}
                          className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-bold hover:bg-white/20 disabled:opacity-50"
                        >
                          <HelpCircle className="h-3 w-3" /> Interrupt &amp; Clarify
                        </button>
                      </div>
                    </div>
                  </div>

                  {captionsEnabled && (liveCaptionText || pendingTurn?.questionText) && (
                    <div className="rounded-xl bg-black/50 px-3 py-2 text-xs text-slate-100 leading-relaxed">
                      <span className="font-bold text-[#F5B0BE] mr-1.5">Live Caption:</span>
                      {liveCaptionText || pendingTurn?.questionText}
                    </div>
                  )}
                </div>

                {/* Candidate Live Camera Preview */}
                <div className="md:col-span-4 relative flex flex-col justify-between overflow-hidden rounded-2xl bg-black min-h-[210px]">
                  {camStream && camEnabled ? (
                    <video
                      ref={candidateVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-cover scale-x-[-1]"
                    />
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center p-4 text-center text-xs text-slate-300 space-y-1.5">
                      <CameraOff className="h-7 w-7 text-slate-400" />
                      <div className="font-bold">Camera Off / Text-Supported</div>
                      <div className="text-[11px] text-slate-400">
                        {camStatus === 'denied'
                          ? 'Camera permission denied; interview works fully via mic or text.'
                          : 'Click Cam On above anytime to show video.'}
                      </div>
                    </div>
                  )}
                  <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between rounded-xl bg-black/70 px-2.5 py-1.5 text-[10px]">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          vadSpeaking ? 'bg-[#10B981]' : micStream && !micMuted ? 'bg-[#38BDF8]' : 'bg-slate-500'
                        }`}
                      />
                      You · {micStream && !micMuted ? `Mic ${vadLevel}%` : 'Mic Muted/Off'}
                    </span>
                    {vadSilenceCue && <span className="text-[#FDE68A]">Pause detected</span>}
                  </div>
                </div>
              </div>
            )}

            {roundNotice && !activeInterview.report && (
              <div className="rounded-2xl border border-[#6EE7B7] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#065F46]">
                {roundNotice}
              </div>
            )}

            {/* Round Progress Bar */}
            <div className="flex flex-wrap gap-2">
              {activeInterview.rounds.map((r, idx) => (
                <div
                  key={r.id}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
                    r.status === 'passed'
                      ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                      : r.status === 'failed'
                      ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
                      : r.status === 'active'
                      ? 'border-[#DC415F] bg-[#DC415F]/10 text-[var(--ink-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] opacity-70'
                  }`}
                >
                  {r.status === 'passed' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : r.status === 'failed' ? (
                    <XCircle className="h-3.5 w-3.5" />
                  ) : r.status === 'locked' ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#DC415F]" />
                  )}
                  <span>
                    {idx + 1}. {r.title}
                  </span>
                  {r.passingThreshold && (
                    <span className="opacity-70 text-[10px]">
                      (Min {r.passingThreshold}%)
                    </span>
                  )}
                  {r.score > 0 && <span className="font-mono">({r.score})</span>}
                </div>
              ))}
            </div>
          </div>

          {/* Failed Round Recovery */}
          {failedRound && !activeInterview.report && (
            <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-xs text-[#7F1D1D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold">Round Gate Not Met: {failedRound.title}</div>
                <p className="mt-1">{failedRound.feedback}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void apiClient.retakeInterviewRound(activeInterview.id).then((d) => setActiveInterview(d))
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#991B1B] px-4 py-2 font-bold text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retake Round
              </button>
            </div>
          )}

          {/* Active Question + MCQ / Code + Transcript */}
          {!activeInterview.report && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-4">
                {activeRound?.roundType === 'presentation' && activeInterview.activePresentation && (
                  <PresentationRoundPanel
                    interviewId={activeInterview.id}
                    presentation={activeInterview.activePresentation}
                    durationLimitSec={activeRound.durationLimitSec || 300}
                    reducedMotion={reducedMotion}
                    micActive={listeningMic}
                    liveTranscript={[answerText, interimSpeech].filter(Boolean).join(' ')}
                    onToggleMic={toggleMicSpeechToText}
                    onInterviewUpdated={setActiveInterview}
                  />
                )}
                {pendingTurn && (
                  <motion.div
                    key={pendingTurn.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-3xl border border-[#DC415F]/35 bg-[var(--bg-surface)] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#DC415F]">
                      <span>
                        {pendingTurn.speakerName} · {pendingTurn.category}
                        {pendingTurn.questionKind === 'mcq' ? ' · MCQ Assessment' : ''}
                      </span>
                      <span>Question #{pendingTurn.turnIndex + 1}</span>
                    </div>
                    <p className="font-display text-base font-bold leading-relaxed text-[var(--ink-primary)]">
                      {pendingTurn.questionText}
                    </p>

                    {pendingTurn.questionKind === 'mcq' && pendingTurn.mcqOptions.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {pendingTurn.mcqOptions.map((opt, idx) => (
                          <label
                            key={idx}
                            className={`flex items-start gap-2.5 rounded-2xl border p-3 text-xs cursor-pointer transition-colors ${
                              selectedMcqIdx === idx
                                ? 'border-[#DC415F] bg-[#FDF2F4] dark:bg-[#2A151B]/50 font-semibold text-[var(--ink-primary)]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`mcq-${pendingTurn.id}`}
                              checked={selectedMcqIdx === idx}
                              onChange={() => setSelectedMcqIdx(idx)}
                              className="mt-0.5"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {activeInterview.mode === 'preparation' && pendingTurn.whyAsked && (
                      <div className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-3 text-xs space-y-1">
                        <div>
                          <strong className="text-[#DC415F]">Why this is asked: </strong>
                          <span className="text-[var(--ink-secondary)]">{pendingTurn.whyAsked}</span>
                        </div>
                        {pendingTurn.competencies.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {pendingTurn.competencies.map((c) => (
                              <span
                                key={c}
                                className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-primary)]"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}

                {activeRound?.roundType === 'live_coding' && activeInterview.codingProblem && (
                  <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[var(--ink-primary)]">
                        Live Coding Sandbox
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <LanguageSelector
                          value={activeCodeLang}
                          onChange={(nextL) => {
                            setActiveCodeLang(nextL);
                            setCodeSubmission(
                              activeInterview.codingProblem?.starterCode[nextL] ||
                                LANGUAGE_MAP[nextL]?.defaultTemplate ||
                                codeSubmission
                            );
                          }}
                          runtimeCatalog={runtimeCatalog}
                          allowedCategories={['executable', 'query']}
                          compact
                          ariaLabel="Live coding interview language"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRunLiveCodingSandbox()}
                          disabled={runningSandbox}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#1E40AF] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Play className="h-3 w-3" /> {runningSandbox ? 'Running...' : 'Test Run'}
                        </button>
                      </div>
                    </div>
                    <CodeEditorPane
                      code={codeSubmission}
                      language={activeCodeLang}
                      onChange={setCodeSubmission}
                      themeMode={themeMode}
                      height="250px"
                    />
                    {sandboxRunResult && (
                      <pre className="max-h-32 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 font-mono text-[11px] text-[var(--ink-primary)]">
                        {sandboxRunResult.error
                          ? `Error: ${sandboxRunResult.error.message}`
                          : sandboxRunResult.stdout.join('\n') || '(no stdout)'}
                      </pre>
                    )}
                  </div>
                )}

                {pendingTurn && pendingTurn.questionKind !== 'presentation' && (
                  <form
                    onSubmit={(e) => void handleSubmitAnswer(e)}
                    className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3"
                  >
                    {listeningMic && (
                      <div className="rounded-xl border border-[#DC415F]/30 bg-[#FDF2F4] dark:bg-[#2A151B]/50 px-3 py-2 text-xs text-[#DC415F] dark:text-[#F5B0BE]">
                        <strong className="mr-1.5">Hearing live:</strong>
                        <span className="italic">
                          {interimSpeech || 'Listening... speak naturally; finalized sentences commit below without duplicates.'}
                        </span>
                      </div>
                    )}

                    <textarea
                      rows={pendingTurn.questionKind === 'mcq' ? 2 : 4}
                      value={answerText}
                      onChange={(e) => {
                        setAnswerText(e.target.value);
                        speechCtrlRef.current?.syncTypedText(e.target.value);
                      }}
                      placeholder={
                        pendingTurn.questionKind === 'mcq'
                          ? 'Optional: explain why you chose that MCQ option...'
                          : 'Click "Speak Answer" to dictate naturally or type your response here...'
                      }
                      className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--ink-primary)] focus:border-[#DC415F] focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={toggleMicSpeechToText}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                            listeningMic
                              ? 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                          }`}
                        >
                          {listeningMic ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                          {listeningMic ? 'Stop Live Dictation' : 'Speak Answer (Live STT)'}
                        </button>

                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
                          <MessageSquare className="h-3.5 w-3.5" />
                          {activeInterview.mode === 'simulation'
                            ? 'Submit to evaluate & advance'
                            : 'Submit for coaching feedback'}
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {submitting ? 'Evaluating Answer...' : 'Submit Response'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Latest Evaluation + Live Timeline Transcript */}
              <div className="lg:col-span-5 space-y-4">
                {lastAnsweredTurn?.evaluation?.overallScore !== undefined && (
                  <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--ink-primary)]">Last Response Evaluation</span>
                      <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-bold text-[#065F46]">
                        {lastAnsweredTurn.evaluation.overallScore}/100
                      </span>
                    </div>
                    <p className="text-[var(--ink-secondary)]">{lastAnsweredTurn.evaluation.summary}</p>
                    {lastAnsweredTurn.evaluation.strengths && lastAnsweredTurn.evaluation.strengths.length > 0 && (
                      <div className="text-[11px] text-[#065F46]">
                        <strong>Strengths:</strong> {lastAnsweredTurn.evaluation.strengths.join(' ')}
                      </div>
                    )}
                    {lastAnsweredTurn.evaluation.gaps && lastAnsweredTurn.evaluation.gaps.length > 0 && (
                      <div className="text-[11px] text-[#B45309]">
                        <strong>Improve:</strong> {lastAnsweredTurn.evaluation.gaps.join(' ')}
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
                  <div className="text-xs font-bold text-[var(--ink-primary)]">Complete Interview Timeline</div>
                  <div className="max-h-96 overflow-y-auto space-y-2">
                    {activeInterview.turns.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#DC415F]">{t.speakerName}</span>
                          {t.timestampOffsetSec > 0 && (
                            <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                              {formatDurationClock(t.timestampOffsetSec)}
                            </span>
                          )}
                        </div>
                        <div className="text-[var(--ink-primary)]">{t.questionText}</div>
                        {t.candidateAnswer && t.speaker === 'interviewer' && (
                          <div className="mt-1 rounded-lg bg-[var(--bg-muted)] p-2 text-[11px] text-[var(--ink-primary)]">
                            <strong>You:</strong> {t.candidateAnswer}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Final Comprehensive Report + 30-Minute Replay Banner */}
          {activeInterview.report && (
            <motion.section
              initial={reducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5"
            >
              {activeInterview.latestRecording && (
                <div className="rounded-2xl border border-[#DC415F]/40 bg-[#FDF2F4] dark:bg-[#2A151B]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 text-xs">
                    <div className="font-bold text-[#DC415F] dark:text-[#F5B0BE]">
                      {activeInterview.latestRecording.availableForReplay
                        ? 'Your latest interview recording is ready for the next 30 minutes'
                        : 'Temporary audio/video recording expired or deleted — your full report & transcript remain permanently saved'}
                    </div>
                    {activeInterview.latestRecording.availableForReplay && (
                      <div className="text-[var(--ink-secondary)]">
                        Remaining window:{' '}
                        <strong className="font-mono">
                          {
                            formatCountdownRemaining(
                              activeInterview.latestRecording.expiresAt,
                              activeInterview.latestRecording.remainingSeconds
                            ).label
                          }
                        </strong>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void openReplayForInterview(activeInterview.latestRecording!, activeInterview)
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {activeInterview.latestRecording.availableForReplay
                        ? 'Replay & Download Recording'
                        : 'Open Timeline Review'}
                    </button>
                    {activeInterview.latestRecording.availableForReplay && (
                      confirmDeleteRecId === activeInterview.latestRecording.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            const recId = activeInterview.latestRecording!.id;
                            void apiClient.deleteRecording(recId).then(() => {
                              setConfirmDeleteRecId(null);
                              void loadCatalogAndHistory();
                              void apiClient.getInterviewDetail(activeInterview.id).then((d) => setActiveInterview(d));
                            });
                          }}
                          className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white"
                        >
                          Confirm Delete Recording
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRecId(activeInterview.latestRecording!.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-300 bg-white px-3 py-2 text-xs font-bold text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete Video
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Round-by-Round Performance Breakdown */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {activeInterview.rounds.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold text-[var(--ink-primary)]">
                      <span>{r.title}</span>
                      <span className="font-mono text-[#DC415F]">{r.score}/100</span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      Status: <strong className="uppercase">{r.status}</strong> · {r.feedback || 'Completed in session'}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-[var(--ink-primary)]">
                    Interview Report — {activeInterview.report.role}
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1">
                    {activeInterview.report.disclaimer}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-2xl px-4 py-2 font-display text-lg font-extrabold ${
                      activeInterview.report.passed
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#FFFBEB] text-[#92400E]'
                    }`}
                  >
                    {activeInterview.report.overallScore}/100
                  </span>
                  <button
                    type="button"
                    onClick={downloadReport}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Report
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#6EE7B7] bg-[#ECFDF5]/60 p-4 text-xs space-y-1.5">
                  <div className="font-bold text-[#065F46]">Strengths</div>
                  {activeInterview.report.strengths.map((s, i) => (
                    <div key={i}>• {s}</div>
                  ))}
                </div>
                <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB]/60 p-4 text-xs space-y-1.5">
                  <div className="font-bold text-[#92400E]">Weaknesses &amp; Technical Gaps</div>
                  {activeInterview.report.weaknesses.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
                <div>
                  <strong>Recommended Next Roadmaps:</strong>{' '}
                  {activeInterview.report.recommendedRoadmaps.join(', ').toUpperCase()}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveInterview(null);
                    setShowConsentModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-bold text-[#DC415F] hover:bg-[#DC415F] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retake With Unseen Questions
                </button>
              </div>
            </motion.section>
          )}
        </div>
      )}

      {showConsentModal && (
        <ConsentAndSafetyModal
          mode={mode === 'simulation' ? 'simulator' : 'preparation'}
          roleLabel={role}
          reducedMotion={reducedMotion}
          onCancel={() => setShowConsentModal(false)}
          onConfirm={(res) => void handleConfirmAndStart(res)}
        />
      )}
    </div>
  );
};
