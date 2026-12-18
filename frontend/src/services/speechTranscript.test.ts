import { describe, expect, it } from 'vitest';
import {
  mergeFinalSegmentWithoutOverlap,
  SpeechTranscriptAccumulator,
} from './speechTranscript';

describe('SpeechTranscriptAccumulator & deduplication', () => {
  it('updates interim text dynamically without duplicating partial words in committed transcript', () => {
    const acc = new SpeechTranscriptAccumulator();

    // Classic incremental interim emissions from Chrome / Android WebView
    let snap = acc.processResultList([{ isFinal: false, 0: { transcript: 'Myself' } }], 0);
    expect(snap.committed).toBe('');
    expect(snap.interim).toBe('Myself');

    snap = acc.processResultList([{ isFinal: false, 0: { transcript: 'Myself pra' } }], 0);
    expect(snap.committed).toBe('');
    expect(snap.interim).toBe('Myself pra');

    snap = acc.processResultList([{ isFinal: false, 0: { transcript: 'Myself pragad' } }], 0);
    expect(snap.committed).toBe('');
    expect(snap.interim).toBe('Myself pragad');

    snap = acc.processResultList([{ isFinal: false, 0: { transcript: 'Myself pradesh' } }], 0);
    expect(snap.committed).toBe('');
    expect(snap.interim).toBe('Myself pradesh');
    expect(snap.preview).toBe('Myself pradesh');

    // Finalized event arrives
    snap = acc.processResultList([{ isFinal: true, 0: { transcript: 'Myself pradesh.' } }], 0);
    expect(snap.committed).toBe('Myself pradesh.');
    expect(snap.interim).toBe('');
  });

  it('prevents duplicate partial or cumulative results across multiple SpeechRecognition frames', () => {
    const acc = new SpeechTranscriptAccumulator();

    acc.processResultList(
      [{ isFinal: true, 0: { transcript: 'I built a Python FastAPI service' } }],
      0
    );
    // Browser emits cumulative list indices 0 + 1
    let snap = acc.processResultList(
      [
        { isFinal: true, 0: { transcript: 'I built a Python FastAPI service' } },
        { isFinal: false, 0: { transcript: 'for user authentication' } },
      ],
      0
    );
    expect(snap.committed).toBe('I built a Python FastAPI service');
    expect(snap.interim).toBe('for user authentication');

    snap = acc.processResultList(
      [
        { isFinal: true, 0: { transcript: 'I built a Python FastAPI service' } },
        { isFinal: true, 0: { transcript: 'for user authentication and SQL storage.' } },
      ],
      1
    );
    expect(snap.committed).toBe('I built a Python FastAPI service for user authentication and SQL storage.');
    expect(snap.interim).toBe('');
  });

  it('handles pauses, restarts, and overlapping phrase boundaries without repeating words', () => {
    const merged = mergeFinalSegmentWithoutOverlap(
      'I chose PostgreSQL because of transactions.',
      'because of transactions and foreign key integrity.'
    );
    expect(merged).toBe('I chose PostgreSQL because of transactions. and foreign key integrity.');

    const exactDup = mergeFinalSegmentWithoutOverlap('Hello world', 'hello world');
    expect(exactDup).toBe('Hello world');

    const acc = new SpeechTranscriptAccumulator();
    acc.processResultList([{ isFinal: true, 0: { transcript: 'First I check logs' } }], 0);
    // Simulate pause -> browser auto-restart where WebView re-emits tail
    acc.onNewRecognitionSessionStarted();
    const snap = acc.processResultList(
      [{ isFinal: true, 0: { transcript: 'I check logs then inspect timeouts.' } }],
      0
    );
    expect(snap.committed).toBe('First I check logs then inspect timeouts.');
  });
});
