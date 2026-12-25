import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookMarked,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  MessageSquare,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BEGINNER_GLOSSARY,
  GLOSSARY_CATEGORIES,
  type GlossaryTerm,
} from '@shared/glossary';
import { apiClient, type ChallengeItem, type NoteItem } from '../services/api';
import { BrandCustomIcon, SectionLogo } from './BrandSystem';
import { MayuraMascot } from './MayuraMascot';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  reducedMotion: boolean;
  onOpenLesson?: (topicId: string) => void;
  onOpenTutor?: (prompt: string, topicTitle?: string) => void;
}

const NOTE_TOPICS = ['all', 'general', 'fundamentals', 'python', 'oop', 'data-structures', 'algorithms', 'study'];
const CHALLENGE_DIFFICULTIES = ['all', 'beginner', 'intermediate', 'advanced'] as const;

export const LearningToolsView: React.FC<Props> = ({ reducedMotion, onOpenLesson, onOpenTutor }) => {
  const [tab, setTab] = useState<'notes' | 'quizzes' | 'glossary'>('notes');
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));

  // Dynamic Challenges state
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [challengeTopics, setChallengeTopics] = useState<Array<{ id: string; label: string }>>([]);
  const [challengeTopic, setChallengeTopic] = useState('all');
  const [challengeDifficulty, setChallengeDifficulty] = useState('all');
  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>([]);
  const [attemptedChallengeIds, setAttemptedChallengeIds] = useState<string[]>([]);
  const [totalBankCount, setTotalBankCount] = useState(0);
  const [loadingChallenges, setLoadingChallenges] = useState(false);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, { correct: boolean; explanation: string }>>({});

  // Glossary state
  const [glossaryTerms, setGlossaryTerms] = useState<GlossaryTerm[]>(BEGINNER_GLOSSARY);
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [glossaryCategory, setGlossaryCategory] = useState<string>('all');
  const [loadingGlossary, setLoadingGlossary] = useState(false);

  // Notes & Bookmarks state
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [noteSearch, setNoteSearch] = useState('');
  const [noteTopicFilter, setNoteTopicFilter] = useState('all');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteTag, setNoteTag] = useState('general');
  const [savingNote, setSavingNote] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  // Edit / delete confirmation state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editTag, setEditTag] = useState('general');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [bookmarks, setBookmarks] = useState<Array<{ id: string; title: string; category: string; targetId: string; snippet: string }>>([]);

  const loadNotesAndBookmarks = useCallback(
    async (q = noteSearch, topic = noteTopicFilter) => {
      setLoadingNotes(true);
      setNoteError(null);
      try {
        const [nRes, bRes] = await Promise.all([
          apiClient.listNotes(q, topic),
          apiClient.listBookmarks(),
        ]);
        setNotes(nRes.notes);
        setBookmarks(bRes.bookmarks);
      } catch (err) {
        setNoteError(err instanceof Error ? err.message : 'Could not load notes from backend.');
      } finally {
        setLoadingNotes(false);
      }
    },
    [noteSearch, noteTopicFilter]
  );

  const loadChallenges = useCallback(
    async (topic = challengeTopic, difficulty = challengeDifficulty, refresh = false) => {
      setLoadingChallenges(true);
      setChallengeError(null);
      try {
        const res = await apiClient.getChallenges({ topic, difficulty, refresh });
        setChallenges(res.challenges);
        setChallengeTopics(res.topics);
        setCompletedChallengeIds(res.completedIds);
        setAttemptedChallengeIds(res.attemptedIds);
        setTotalBankCount(res.totalBankCount);
        if (refresh) setFeedback({});
      } catch (err) {
        setChallengeError(err instanceof Error ? err.message : 'Could not load challenges.');
      } finally {
        setLoadingChallenges(false);
      }
    },
    [challengeTopic, challengeDifficulty]
  );

  const loadGlossary = useCallback(async (q = glossaryQuery, topic = glossaryCategory) => {
    setLoadingGlossary(true);
    try {
      const res = await apiClient.getGlossary(q, topic);
      setGlossaryTerms(res.terms);
    } catch {
      // Offline fallback to shared glossary
      const needle = q.trim().toLowerCase();
      setGlossaryTerms(
        BEGINNER_GLOSSARY.filter((g) => {
          if (topic !== 'all' && g.category !== topic) return false;
          if (!needle) return true;
          return `${g.term} ${g.shortMeaning} ${g.beginnerAnalogy}`.toLowerCase().includes(needle);
        })
      );
    } finally {
      setLoadingGlossary(false);
    }
  }, [glossaryQuery, glossaryCategory]);

  useEffect(() => {
    void loadNotesAndBookmarks(noteSearch, noteTopicFilter);
  }, [noteSearch, noteTopicFilter, loadNotesAndBookmarks]);

  useEffect(() => {
    void loadChallenges(challengeTopic, challengeDifficulty, false);
  }, [challengeTopic, challengeDifficulty, loadChallenges]);

  useEffect(() => {
    void loadGlossary(glossaryQuery, glossaryCategory);
  }, [glossaryQuery, glossaryCategory, loadGlossary]);

  const handleAnswerChallenge = async (challengeId: string, answer: string) => {
    setChallengeError(null);
    try {
      const res = await apiClient.verifyChallenge(challengeId, answer);
      setFeedback((prev) => ({
        ...prev,
        [challengeId]: { correct: res.correct, explanation: res.explanation },
      }));
      setCompletedChallengeIds(res.completedIds);
      setAttemptedChallengeIds(res.attemptedIds);
      setChallenges((prev) =>
        prev.map((c) =>
          c.id === challengeId
            ? { ...c, attempted: true, completed: c.completed || res.correct }
            : c
        )
      );
    } catch (err) {
      setChallengeError(err instanceof Error ? err.message : 'Could not verify your answer.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoteError(null);
    setNoteStatus(null);
    if (!noteTitle.trim() || !noteBody.trim()) {
      setNoteError('Please enter both a note title and body before saving.');
      return;
    }
    setSavingNote(true);
    try {
      await apiClient.addNote({
        title: noteTitle.trim(),
        body: noteBody.trim(),
        conceptTag: noteTag,
      });
      setNoteTitle('');
      setNoteBody('');
      await loadNotesAndBookmarks();
      setNoteStatus('Note saved permanently!');
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Failed to save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    setNoteError(null);
    setNoteStatus(null);
    if (!editTitle.trim() || !editBody.trim()) {
      setNoteError('Title and body cannot be empty.');
      return;
    }
    setSavingEdit(true);
    try {
      await apiClient.updateNote(id, {
        title: editTitle.trim(),
        body: editBody.trim(),
        conceptTag: editTag,
      });
      setEditingNoteId(null);
      await loadNotesAndBookmarks();
      setNoteStatus('Note changes saved!');
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Failed to update note.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    setNoteError(null);
    setNoteStatus(null);
    try {
      await apiClient.deleteNote(id);
      setConfirmDeleteId(null);
      await loadNotesAndBookmarks();
      setNoteStatus('Note deleted.');
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Failed to delete note.');
    }
  };

  const exportNotesMarkdown = () => {
    const md = notes.map((n) => `## ${n.title} [${n.conceptTag}]\n\n${n.body}\n`).join('\n---\n\n');
    const blob = new Blob([md || "# Gamer's Coding Study Notes\n"], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gamers-coding-notes.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {!openingDone ? (
        <FeatureOpeningScene
          scope="notes_glossary"
          reducedMotion={reducedMotion}
          onComplete={() => setOpeningDone(true)}
        />
      ) : (
        <MiniStudioHeader3D
          kind="notes"
          kicker="PERSONAL KNOWLEDGE · DRAFTING NOTEBOOK"
          title="Notes, Challenges & Glossary"
          subtitle="Save permanent study notes, test your skills with rotating challenges, and look up clear computer science definitions."
          reducedMotion={reducedMotion}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <MayuraMascot state="teaching" size="sm" reducedMotion={reducedMotion} />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">Notebook, Drill Bank &amp; Glossary Index</h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Bookmark concepts from any workspace and export Markdown anytime.
            </p>
          </div>
        </div>

        <div className="flex w-full sm:w-auto flex-wrap rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-1 gap-1">
          {(
            [
              ['notes', 'Notes & Bookmarks', 'notes'],
              ['quizzes', 'Challenges', 'challenges'],
              ['glossary', 'Glossary', 'profile'],
            ] as const
          ).map(([id, label, sec]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                tab === id ? 'bg-[#DC415F] text-white' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {id === 'glossary' ? (
                <BrandCustomIcon kind="glossary" size={14} />
              ) : (
                <SectionLogo section={sec} variant="glyph" size={14} />
              )}
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: NOTES & BOOKMARKS */}
      {tab === 'notes' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 lg:col-span-8 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
                <NotebookPen className="h-4 w-4 text-[#DC415F]" />
                Study Notes ({notes.length})
              </h3>
              <button
                type="button"
                onClick={exportNotesMarkdown}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]"
              >
                <Download className="h-3.5 w-3.5" /> Export Markdown
              </button>
            </div>

            {noteError && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                  <span>{noteError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadNotesAndBookmarks()}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#991B1B] border border-[#FCA5A5] hover:bg-[#FEE2E2]"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              </div>
            )}

            {noteStatus && (
              <div className="flex items-center gap-2 rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-2.5 text-xs font-semibold text-[#065F46]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{noteStatus}</span>
              </div>
            )}

            <form onSubmit={handleAddNote} className="space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title (e.g. Binary Tree Base Case)"
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-base sm:text-xs text-[var(--ink-primary)] sm:col-span-2"
                />
                <select
                  value={noteTag}
                  onChange={(e) => setNoteTag(e.target.value)}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-base sm:text-xs font-semibold text-[var(--ink-primary)]"
                >
                  {NOTE_TOPICS.filter((t) => t !== 'all').map((t) => (
                    <option key={t} value={t}>
                      Topic: {t}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                rows={3}
                placeholder="Write what you learned or want to remember..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-base sm:text-xs text-[var(--ink-primary)]"
              />
              <button
                type="submit"
                disabled={savingNote}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {savingNote ? 'Saving Note...' : 'Save Note'}
              </button>
            </form>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2">
                <Search className="h-3.5 w-3.5 text-[var(--ink-secondary)] shrink-0" />
                <input
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  placeholder="Search notes by keyword or lesson..."
                  className="w-full bg-transparent text-base sm:text-xs text-[var(--ink-primary)] focus:outline-none"
                />
              </div>
              <select
                value={noteTopicFilter}
                onChange={(e) => setNoteTopicFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-base sm:text-xs font-semibold text-[var(--ink-primary)]"
              >
                {NOTE_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t === 'all' ? 'All Topics' : t}
                  </option>
                ))}
              </select>
            </div>

            {loadingNotes && notes.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4 text-xs text-[var(--ink-secondary)]">
                Loading your saved notes...
              </div>
            ) : (
              <div className="space-y-2.5">
                {notes.map((n) => (
                  <div key={n.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3.5 text-xs">
                    {editingNoteId === n.id ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="rounded-lg border border-[#DC415F] bg-[var(--bg-surface)] px-2.5 py-1.5 text-base sm:text-xs text-[var(--ink-primary)] sm:col-span-2"
                          />
                          <select
                            value={editTag}
                            onChange={(e) => setEditTag(e.target.value)}
                            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-xs text-[var(--ink-primary)]"
                          >
                            {NOTE_TOPICS.filter((t) => t !== 'all').map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          value={editBody}
                          onChange={(e) => setEditBody(e.target.value)}
                          rows={3}
                          className="w-full rounded-lg border border-[#DC415F] bg-[var(--bg-surface)] p-2.5 text-base sm:text-xs text-[var(--ink-primary)]"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEdit(n.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" /> {savingEdit ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs"
                          >
                            <X className="h-3.5 w-3.5" /> Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[var(--ink-primary)]">{n.title}</span>
                            <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[#DC415F] border border-[var(--border-hairline)]">
                              {n.conceptTag}
                            </span>
                            {n.lessonId && (
                              <button
                                type="button"
                                onClick={() => onOpenLesson?.(n.lessonId!)}
                                className="rounded-full bg-[#FDF2F4] px-2 py-0.5 text-[10px] font-semibold text-[#DC415F] hover:underline"
                              >
                                Lesson: {n.lessonId}
                              </button>
                            )}
                            {n.codeLine && (
                              <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                                Line {n.codeLine}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(n.id);
                                setEditTitle(n.title);
                                setEditBody(n.body);
                                setEditTag(n.conceptTag || 'general');
                                setConfirmDeleteId(null);
                              }}
                              title="Edit note"
                              aria-label="Edit note"
                              className="p-1.5 text-[var(--ink-secondary)] hover:text-[#DC415F]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            {confirmDeleteId === n.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteNote(n.id)}
                                  className="rounded bg-[#DC2626] px-2 py-1 text-[10px] font-bold text-white"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[10px]"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(n.id)}
                                title="Delete note"
                                aria-label="Delete note"
                                className="p-1.5 text-[var(--ink-secondary)] hover:text-[#DC2626]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-[var(--ink-primary)]">{n.body}</p>
                        {(n.updatedAt || n.createdAt) && (
                          <div className="mt-2 text-[10px] text-[var(--ink-secondary)]">
                            Saved {new Date(n.updatedAt || n.createdAt || '').toLocaleString()}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
                {notes.length === 0 && (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    No notes found. Write your first note above or use Quick Note inside any lesson!
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3 lg:col-span-4 min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
              <BookMarked className="h-4 w-4 text-[#D97706]" />
              Saved Bookmarks ({bookmarks.length})
            </h3>
            <div className="space-y-2">
              {bookmarks.map((b) => (
                <div key={b.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-[var(--ink-primary)]">
                    <span>{b.title}</span>
                    <button
                      type="button"
                      onClick={() => void apiClient.deleteBookmark(b.id).then(() => loadNotesAndBookmarks())}
                      aria-label="Delete bookmark"
                      className="p-1 text-[var(--ink-secondary)] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--ink-secondary)] line-clamp-3">{b.snippet}</p>
                  {onOpenLesson && b.targetId && !b.targetId.startsWith('code_') && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(b.targetId)}
                      className="mt-1.5 text-[11px] font-bold text-[#DC415F] hover:underline"
                    >
                      Open Lesson -&gt;
                    </button>
                  )}
                </div>
              ))}
              {bookmarks.length === 0 && (
                <p className="text-xs text-[var(--ink-secondary)]">
                  No bookmarks yet. Bookmark any lesson in the DSA Academy or snippet in Code Studio!
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DYNAMIC CODING CHALLENGES */}
      {tab === 'quizzes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={challengeTopic}
                onChange={(e) => setChallengeTopic(e.target.value)}
                aria-label="Filter challenges by topic"
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-base sm:text-xs font-semibold text-[var(--ink-primary)]"
              >
                {(challengeTopics.length ? challengeTopics : [{ id: 'all', label: 'All Topics' }]).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                value={challengeDifficulty}
                onChange={(e) => setChallengeDifficulty(e.target.value)}
                aria-label="Filter challenges by difficulty"
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-base sm:text-xs font-semibold text-[var(--ink-primary)] capitalize"
              >
                {CHALLENGE_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d === 'all' ? 'All Levels' : d}
                  </option>
                ))}
              </select>
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Solved {completedChallengeIds.length} / {totalBankCount || challenges.length} ({attemptedChallengeIds.length} attempted)
              </span>
            </div>

            <button
              type="button"
              disabled={loadingChallenges}
              onClick={() => void loadChallenges(challengeTopic, challengeDifficulty, true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingChallenges ? 'animate-spin' : ''}`} />
              Load Fresh Challenges
            </button>
          </div>

          {challengeError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
              <span>{challengeError}</span>
              <button
                type="button"
                onClick={() => void loadChallenges(challengeTopic, challengeDifficulty, false)}
                className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold border border-[#FCA5A5]"
              >
                Retry
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {challenges.map((c) => {
              const fb = feedback[c.id];
              return (
                <div
                  key={c.id}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3 shadow-xs min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#1E3A8A] dark:text-[#93C5FD]">
                        {c.type.replace('_', ' ')}
                      </span>
                      <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold capitalize text-[var(--ink-secondary)]">
                        {c.difficulty} · {c.language}
                      </span>
                    </div>
                    {c.completed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#065F46]">
                        <CheckCircle2 className="h-3 w-3" /> Solved
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-[var(--ink-primary)]">{c.title}</h3>

                  <pre className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 font-mono text-xs text-[var(--ink-primary)]">
                    {c.code}
                  </pre>

                  <p className="text-xs font-semibold text-[var(--ink-primary)]">{c.question}</p>

                  <div className="space-y-1.5">
                    {c.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => void handleAnswerChallenge(c.id, opt)}
                        className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink-primary)] hover:border-[#DC415F]"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  {fb && (
                    <div
                      className={`rounded-xl border p-3 text-xs ${
                        fb.correct
                          ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                          : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
                      }`}
                    >
                      <strong>{fb.correct ? 'Correct! ' : 'Not quite: '}</strong>
                      {fb.explanation}
                    </div>
                  )}

                  {c.relatedLessonId && onOpenLesson && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(c.relatedLessonId!)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#DC415F] hover:underline"
                    >
                      Review Lesson: {c.relatedLessonId} <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {!loadingChallenges && challenges.length === 0 && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--ink-secondary)]">
              No challenges match this topic and difficulty filter yet. Switch filters to see more!
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CODING GLOSSARY */}
      {tab === 'glossary' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3.5 py-2.5">
              <Search className="h-4 w-4 text-[var(--ink-secondary)] shrink-0" />
              <input
                value={glossaryQuery}
                onChange={(e) => setGlossaryQuery(e.target.value)}
                placeholder="Search any programming word (Variable, Tuple, Class, Node, Pointer, Binary Tree, Recursion...)"
                className="w-full bg-transparent text-base sm:text-sm text-[var(--ink-primary)] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {GLOSSARY_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setGlossaryCategory(cat.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    glossaryCategory === cat.id
                      ? 'bg-[#DC415F] text-white'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)] hover:border-[#DC415F]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
              <span className="ml-auto text-[11px] font-semibold text-[var(--ink-secondary)]">
                {loadingGlossary ? 'Searching...' : `${glossaryTerms.length} terms`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {glossaryTerms.map((g) => (
              <div
                key={g.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5 shadow-2xs min-w-0"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--ink-primary)]">{g.term}</h3>
                    <span className="shrink-0 rounded bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--ink-secondary)]">
                      {g.category}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--ink-primary)]">{g.shortMeaning}</p>
                  <div className="rounded-lg bg-[#FFFBEB] dark:bg-[#78350F]/30 p-2.5 text-[11px] text-[#78350F] dark:text-[#FDE68A]">
                    <strong>Simple Idea:</strong> {g.beginnerAnalogy}
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-2.5 font-mono text-[11px] text-[var(--ink-primary)]">
                    {g.exampleCode}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
                  {g.relatedLessonId && onOpenLesson ? (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(g.relatedLessonId!)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#DC415F] hover:underline"
                    >
                      Practice Lesson <ArrowRight className="h-3 w-3" />
                    </button>
                  ) : (
                    <span className="text-[10px] capitalize text-[var(--ink-secondary)]">{g.level} concept</span>
                  )}

                  {onOpenTutor && (
                    <button
                      type="button"
                      onClick={() => onOpenTutor(g.relatedQuestionPrompt, g.term)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]"
                    >
                      <MessageSquare className="h-3 w-3 text-[#DC415F]" /> Ask AI Mentor
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {glossaryTerms.length === 0 && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--ink-secondary)]">
              No glossary terms matched &ldquo;{glossaryQuery}&rdquo;. Try clearing your search or choosing All Terms.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
