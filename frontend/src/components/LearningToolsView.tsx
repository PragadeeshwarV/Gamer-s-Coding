import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  BookMarked,
  CheckCircle2,
  Download,
  Flame,
  NotebookPen,
  Search,
  Trash2,
  Trophy,
} from 'lucide-react';
import { BEGINNER_GLOSSARY } from '@shared/glossary';
import { apiClient } from '../services/api';

interface Props {
  reducedMotion: boolean;
}

export const LearningToolsView: React.FC<Props> = ({ reducedMotion }) => {
  const [tab, setTab] = useState<'quizzes' | 'glossary' | 'notes' | 'progress'>('quizzes');
  const [challenges, setChallenges] = useState<
    Array<{
      id: string;
      type: string;
      title: string;
      code: string;
      question: string;
      options: string[];
    }>
  >([]);
  const [feedback, setFeedback] = useState<Record<string, { correct: boolean; explanation: string }>>({});
  const [glossaryQuery, setGlossaryQuery] = useState('');

  // Notes & Bookmarks
  const [notes, setNotes] = useState<Array<{ id: string; title: string; body: string; conceptTag: string }>>([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [bookmarks, setBookmarks] = useState<Array<{ id: string; title: string; category: string; snippet: string }>>([]);

  // Progress
  const [progress, setProgress] = useState<{
    xp: number;
    streakDays: number;
    completedConcepts: string[];
    achievements: string[];
    quizzesPassed: number;
    tracesRun: number;
    questionsAnalyzed: number;
    dailyGoalTarget: number;
  } | null>(null);

  const loadAll = async () => {
    try {
      const [cRes, nRes, bRes, pRes] = await Promise.all([
        apiClient.getChallenges(),
        apiClient.listNotes(),
        apiClient.listBookmarks(),
        apiClient.getProgress(),
      ]);
      setChallenges(cRes.challenges);
      setNotes(nRes.notes);
      setBookmarks(bRes.bookmarks);
      setProgress(pRes);
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleAnswer = async (challengeId: string, answer: string) => {
    const res = await apiClient.verifyChallenge(challengeId, answer);
    setFeedback((prev) => ({ ...prev, [challengeId]: res }));
    if (res.correct && !reducedMotion) {
      confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    }
    void loadAll();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteBody.trim()) return;
    await apiClient.addNote({ title: noteTitle, body: noteBody, conceptTag: 'study' });
    setNoteTitle('');
    setNoteBody('');
    void loadAll();
  };

  const exportNotesMarkdown = () => {
    const md = notes.map((n) => `## ${n.title}\n\n${n.body}\n`).join('\n---\n\n');
    const blob = new Blob([md || '# CodeSight Study Notes\n'], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'codesight-notes.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredGlossary = BEGINNER_GLOSSARY.filter(
    (g) =>
      g.term.toLowerCase().includes(glossaryQuery.toLowerCase()) ||
      g.shortMeaning.toLowerCase().includes(glossaryQuery.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DFD5] bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-[#1C1917]">Practice, Glossary &amp; Personal Progress</h2>
          <p className="text-sm text-[#57534E]">
            Test your intuition with Predict-the-Output challenges, review plain-English definitions, and track milestones.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-1">
          {(
            [
              ['quizzes', 'Challenges'],
              ['glossary', 'Glossary'],
              ['notes', 'Notes & Bookmarks'],
              ['progress', 'Progress & Badges'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === id ? 'bg-[#1C1917] text-white' : 'text-[#57534E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'quizzes' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {challenges.map((c) => {
            const fb = feedback[c.id];
            return (
              <div key={c.id} className="rounded-2xl border border-[#E5DFD5] bg-white p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#1E3A8A]">
                    {c.type.replace('_', ' ')}
                  </span>
                  <h3 className="text-sm font-bold text-[#1C1917]">{c.title}</h3>
                </div>
                <pre className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3 font-mono text-xs text-[#1C1917]">
                  {c.code}
                </pre>
                <p className="text-xs font-semibold text-[#1C1917]">{c.question}</p>
                <div className="space-y-1.5">
                  {c.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => void handleAnswer(c.id, opt)}
                      className="w-full rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-2 text-left text-xs font-medium hover:border-[#2563EB] hover:bg-[#EFF6FF]"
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
              </div>
            );
          })}
        </div>
      )}

      {tab === 'glossary' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-[#E5DFD5] bg-white px-3.5 py-2.5">
            <Search className="h-4 w-4 text-[#78716C]" />
            <input
              value={glossaryQuery}
              onChange={(e) => setGlossaryQuery(e.target.value)}
              placeholder="Search any programming term (Node, Pointer, Loop, Recursion, Big O...)"
              className="w-full text-sm focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredGlossary.map((g) => (
              <div key={g.id} className="rounded-2xl border border-[#E5DFD5] bg-white p-4 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1C1917]">{g.term}</h3>
                  <span className="rounded bg-[#F3EFE9] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#57534E]">
                    {g.category}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#44403C]">{g.shortMeaning}</p>
                <div className="rounded-lg bg-[#FFFBEB] p-2.5 text-[11px] text-[#78350F]">
                  <strong>Real-World Analogy:</strong> {g.beginnerAnalogy}
                </div>
                <pre className="rounded-lg bg-[#FAF8F5] p-2 font-mono text-[11px] text-[#1C1917] border border-[#E5DFD5]">
                  {g.exampleCode}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'notes' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <NotebookPen className="h-4 w-4 text-[#2563EB]" />
                Study Notes
              </h3>
              <button
                type="button"
                onClick={exportNotesMarkdown}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD5] px-2.5 py-1 text-xs font-semibold hover:bg-[#FAF8F5]"
              >
                <Download className="h-3.5 w-3.5" /> Export Markdown
              </button>
            </div>
            <form onSubmit={handleAddNote} className="space-y-2">
              <input
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="w-full rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-2 text-xs"
              />
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                rows={3}
                placeholder="Write what you learned..."
                className="w-full rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Note
              </button>
            </form>
            <div className="space-y-2">
              {notes.map((n) => (
                <div key={n.id} className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-[#1C1917]">
                    <span>{n.title}</span>
                    <button
                      type="button"
                      onClick={() => void apiClient.deleteNote(n.id).then(loadAll)}
                      className="text-[#78716C] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[#44403C]">{n.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
              <BookMarked className="h-4 w-4 text-[#D97706]" />
              Saved Bookmarks
            </h3>
            <div className="space-y-2">
              {bookmarks.map((b) => (
                <div key={b.id} className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3 text-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span>{b.title}</span>
                    <button
                      type="button"
                      onClick={() => void apiClient.deleteBookmark(b.id).then(loadAll)}
                      className="text-[#78716C] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] text-[#44403C]">{b.snippet}</pre>
                </div>
              ))}
              {bookmarks.length === 0 && (
                <p className="text-xs text-[#78716C]">No bookmarks yet. Save any code snippet from Understand My Code!</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'progress' && progress && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#D97706]">
              <Flame className="h-4 w-4" /> Learning Streak &amp; XP
            </div>
            <div className="mt-3 text-3xl font-extrabold text-[#1C1917]">{progress.xp} XP</div>
            <p className="mt-1 text-xs text-[#57534E]">
              {progress.streakDays} day streak • {progress.tracesRun} traces visualized • {progress.questionsAnalyzed} questions decoded
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#059669]">
              <CheckCircle2 className="h-4 w-4" /> Completed Concepts
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {progress.completedConcepts.map((c) => (
                <span key={c} className="rounded-full bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#065F46]">
                  {c}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#2563EB]">
              <Trophy className="h-4 w-4" /> Achievements
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {progress.achievements.map((a) => (
                <span key={a} className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1E3A8A]">
                  <Award className="h-3 w-3" /> {a.replace('_', ' ')}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
