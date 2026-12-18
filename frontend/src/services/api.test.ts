import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './api';

describe('apiClient.executeTrace JSON & error handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns parsed ExecutionTraceResponse on valid 200 JSON', async () => {
    const payload = {
      success: true,
      language: 'python',
      totalSteps: 1,
      events: [],
      callGraph: { nodes: [], edges: [] },
      complexityEstimate: { time: 'O(1)', space: 'O(1)', rationale: 'Single step' },
      detectedConcepts: [],
      executionTimeMs: 2,
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const res = await apiClient.executeTrace('x = 1', 'python');
    expect(res.success).toBe(true);
    expect(res.totalSteps).toBe(1);
  });

  it('does not throw Unexpected end of JSON input on empty non-OK response (e.g. 405/502)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('', { status: 502, statusText: 'Bad Gateway' })
    );

    await expect(apiClient.executeTrace('x = 1', 'python')).rejects.toThrow(
      /HTTP 502 Bad Gateway \(empty response from server\)/
    );
  });

  it('does not throw Unexpected end of JSON input on empty 200 response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 200 }));

    await expect(apiClient.executeTrace('x = 1', 'python')).rejects.toThrow(
      /Backend returned an empty response \(HTTP 200\)/
    );
  });

  it('reports clear HTML/VITE_API_URL error instead of JSON parse SyntaxError on HTML response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    await expect(apiClient.executeTrace('x = 1', 'python')).rejects.toThrow(
      /Backend returned HTML instead of JSON/
    );
  });

  it('surfaces FastAPI JSON detail cleanly on error status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Rate limit exceeded. Please pause a moment.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(apiClient.executeTrace('x = 1', 'python')).rejects.toThrow(
      'Rate limit exceeded. Please pause a moment.'
    );
  });
});
