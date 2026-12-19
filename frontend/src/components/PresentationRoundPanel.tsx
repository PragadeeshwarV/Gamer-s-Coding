import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileUp,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  MonitorUp,
  Plus,
  Presentation,
  Trash2,
} from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import {
  apiClient,
  type InterviewPresentationItem,
  type InterviewSessionDetail,
  type PresentationSlide,
} from '../services/api';
import { formatDurationClock } from '../services/interviewMedia';

interface Props {
  interviewId: string;
  presentation: InterviewPresentationItem;
  durationLimitSec: number;
  reducedMotion: boolean;
  micActive: boolean;
  liveTranscript: string;
  onToggleMic?: () => void;
  onInterviewUpdated: (iv: InterviewSessionDetail) => void;
}

export const PresentationRoundPanel: React.FC<Props> = ({
  interviewId,
  presentation,
  durationLimitSec,
  reducedMotion,
  micActive,
  liveTranscript,
  onToggleMic,
  onInterviewUpdated,
}) => {
  const [slides, setSlides] = useState<PresentationSlide[]>(() => presentation.slides || []);
  const [slideIdx, setSlideIdx] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingSlides, setSavingSlides] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [explanation, setExplanation] = useState(() => presentation.explanationTranscript || '');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isPresenting, setIsPresenting] = useState(false);
  const [isFullSlide, setIsFullSlide] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSlides(presentation.slides || []);
    setSlideIdx(0);
    if (presentation.explanationTranscript && !explanation) {
      setExplanation(presentation.explanationTranscript);
    }
  }, [presentation.id, presentation.slides, presentation.explanationTranscript]);

  // Append spoken live transcript cleanly into explanation while presenting
  useEffect(() => {
    if (isPresenting && liveTranscript.trim()) {
      setExplanation(liveTranscript);
    }
  }, [isPresenting, liveTranscript]);

  useEffect(() => {
    if (!isPresenting) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [isPresenting]);

  useEffect(() => {
    return () => {
      screenStream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [screenStream]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiClient.uploadPresentationFile(interviewId, file);
      setSlides(res.presentation.slides || []);
      setSlideIdx(0);
      setStatusMsg(`Loaded ${res.presentation.slideCount} slides from ${res.presentation.fileName}. Explain your slides verbally to complete delivery.`);
      onInterviewUpdated(res.interview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload presentation.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveTemplateSlides = async () => {
    setSavingSlides(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.savePresentationSlides(interviewId, {
        presentationId: presentation.id,
        slides,
      });
      setEditMode(false);
      setStatusMsg('Presentation slides saved.');
      onInterviewUpdated(res.interview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save slides.');
    } finally {
      setSavingSlides(false);
    }
  };

  const handleToggleScreenShare = async () => {
    if (screenStream) {
      screenStream.getTracks().forEach((tr) => tr.stop());
      setScreenStream(null);
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('Screen sharing is not supported in this browser or Android WebView. Use the slide viewer directly.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      setScreenStream(stream);
      stream.getVideoTracks()[0]?.addEventListener('ended', () => setScreenStream(null));
    } catch {
      setErrorMsg('Screen sharing cancelled or permission denied.');
    }
  };

  const handleDeliverPresentation = async () => {
    setDelivering(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiClient.deliverPresentation(interviewId, {
        presentationId: presentation.id,
        explanationTranscript: explanation,
        durationSec: Math.max(10, elapsedSec || 45),
      });
      setIsPresenting(false);
      onInterviewUpdated(res.interview);
      if (res.delivered) {
        setStatusMsg('Presentation delivered! Panel Q&A question generated below based on your slides and explanation.');
      } else {
        const gaps = (res.evaluation?.gaps as string[] | undefined) || [];
        setErrorMsg(gaps[0] || 'Please deliver a clearer verbal explanation covering architecture, decisions, and outcomes.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Presentation delivery failed.');
    } finally {
      setDelivering(false);
    }
  };

  const currentSlide = slides[slideIdx] || { index: 1, title: presentation.topic, bullets: [] };
  const wordCount = explanation.trim() ? explanation.trim().split(/\s+/).length : 0;
  const remainingSec = Math.max(0, durationLimitSec - elapsedSec);

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E]">
            <Presentation className="h-3.5 w-3.5" />
            {presentation.stageFearPractice ? 'Stage-Fear Confidence Practice (Unscored)' : 'Presentation Round'}
          </div>
          <h3 className="mt-1 font-display text-base font-bold text-[var(--ink-primary)]">
            {presentation.topic}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">{presentation.problemStatement}</p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-mono font-bold">
          <Clock className="h-3.5 w-3.5 text-[#0F766E]" />
          <span>{formatDurationClock(remainingSec)} left</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-[11px]">
        <div className="rounded-xl bg-[var(--bg-muted)] p-3">
          <div className="font-bold text-[var(--ink-primary)]">Expected Content</div>
          <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[var(--ink-secondary)]">
            {presentation.expectedContent.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-[var(--bg-muted)] p-3">
          <div className="font-bold text-[var(--ink-primary)]">Evaluation Criteria</div>
          <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[var(--ink-secondary)]">
            {presentation.evaluationCriteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Controls: Upload PPT/PDF, Edit Slides, Screen Share */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#0F766E]">
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5 text-[#0F766E]" />}
          Upload PPT / PPTX / PDF
          <input type="file" accept=".pdf,.pptx,.ppt" onChange={handleUploadFile} className="hidden" />
        </label>

        <button
          type="button"
          onClick={() => setEditMode((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0F766E]"
        >
          <Edit3 className="h-3.5 w-3.5" />
          {editMode ? 'View Deck' : 'Edit / Prepare Slides'}
        </button>

        <button
          type="button"
          onClick={() => void handleToggleScreenShare()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0F766E]"
        >
          <MonitorUp className="h-3.5 w-3.5" />
          {screenStream ? 'Stop Screen Share' : 'Share Screen'}
        </button>

        <button
          type="button"
          onClick={() => setIsFullSlide((v) => !v)}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          {isFullSlide ? 'Exit Expand' : 'Expand Slides'}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs text-[#7F1D1D]">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2 text-xs text-[#065F46]">
          {statusMsg}
        </div>
      )}

      {/* Slide Viewer or Editor */}
      {editMode ? (
        <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
          {slides.map((s, idx) => (
            <div key={idx} className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0F766E]">Slide {idx + 1}</span>
                {slides.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSlides((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-[#B91C1C]"
                    aria-label="Remove slide"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={s.title}
                onChange={(e) =>
                  setSlides((prev) => prev.map((sl, i) => (i === idx ? { ...sl, title: e.target.value } : sl)))
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-bold"
                placeholder="Slide Title"
              />
              <textarea
                rows={3}
                value={(s.bullets || []).join('\n')}
                onChange={(e) =>
                  setSlides((prev) =>
                    prev.map((sl, i) =>
                      i === idx
                        ? { ...sl, bullets: e.target.value.split('\n').filter((x) => x.trim()) }
                        : sl
                    )
                  )
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                placeholder="One bullet point per line"
              />
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setSlides((prev) => [
                  ...prev,
                  { index: prev.length + 1, title: `Slide ${prev.length + 1}`, bullets: ['Key point'] },
                ])
              }
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Slide
            </button>
            <button
              type="button"
              disabled={savingSlides}
              onClick={() => void handleSaveTemplateSlides()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-1.5 text-xs font-bold text-white"
            >
              {savingSlides && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Deck
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`rounded-2xl border border-[var(--border-hairline)] bg-gradient-to-br from-[#0F172A] to-[#134E4A] p-5 text-white ${
            isFullSlide ? 'min-h-[340px]' : 'min-h-[220px]'
          } flex flex-col justify-between`}
        >
          <div className="flex items-center justify-between text-[11px] text-white/75">
            <span>
              {presentation.fileName ? `File: ${presentation.fileName}` : 'Prepared Slide Deck'}
            </span>
            <span>
              Slide {slideIdx + 1} / {Math.max(1, slides.length)}
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${slideIdx}-${currentSlide.title}`}
              initial={reducedMotion ? false : { opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, x: -12 }}
              transition={SPRING_SNAPPY}
              className="my-4 space-y-3"
            >
              <h4 className="font-display text-lg font-extrabold text-white">{currentSlide.title}</h4>
              <ul className="space-y-1.5 text-xs text-white/90 list-disc pl-5">
                {(currentSlide.bullets || []).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={slideIdx <= 0}
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>
            <div className="flex gap-1">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all ${idx === slideIdx ? 'w-5 bg-[#2DD4BF]' : 'w-2 bg-white/30'}`}
                />
              ))}
            </div>
            <button
              type="button"
              disabled={slideIdx >= slides.length - 1}
              onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Presentation Verbal Explanation Delivery */}
      <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[var(--ink-primary)]">
            Present &amp; Explain Your Slides ({wordCount} words recorded — uploading slides alone does not pass)
          </div>
          <div className="flex items-center gap-2">
            {onToggleMic && (
              <button
                type="button"
                onClick={onToggleMic}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-bold ${
                  micActive ? 'bg-[#0F766E] text-white' : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                }`}
              >
                {micActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                {micActive ? 'Mic Active' : 'Start Mic'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsPresenting((v) => !v)}
              className={`rounded-xl px-3 py-1 text-xs font-bold ${
                isPresenting ? 'bg-[#B45309] text-white' : 'bg-[#0F766E]/10 text-[#0F766E]'
              }`}
            >
              {isPresenting ? 'Pause Delivery Timer' : 'Start Presentation Delivery'}
            </button>
          </div>
        </div>

        <textarea
          rows={4}
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          placeholder="Walk through your slides verbally with your microphone or type your structured explanation (problem, architecture choices, challenges solved, results)..."
          className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-primary)] focus:border-[#0F766E] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--ink-secondary)]">
            {presentation.status === 'delivered' || presentation.status === 'evaluated'
              ? 'Presentation explained — now answer the panel Q&A question below.'
              : 'After explaining, submit delivery to generate slide-specific Q&A.'}
          </span>
          <button
            type="button"
            disabled={delivering}
            onClick={() => void handleDeliverPresentation()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
          >
            {delivering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            Submit Presentation Delivery
          </button>
        </div>
      </div>
    </div>
  );
};
