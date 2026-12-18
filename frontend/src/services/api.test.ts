import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  getTraceWebSocketUrl,
  setAuthToken,
  setCustomApiBase,
  setRefreshToken,
} from './api';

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

  it('recovers from stale localStorage custom API URL Failed to fetch on web origin', async () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    const storage = new Map<string, string>([
      ['gamers_coding_api_url', 'http://127.0.0.1:59999'],
    ]);
    (globalThis as { window?: unknown }).window = {
      location: { protocol: 'http:' },
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
      },
    };
    const payload = {
      success: true,
      language: 'python',
      totalSteps: 1,
      events: [],
      callGraph: { nodes: [], edges: [] },
      complexityEstimate: { time: 'O(1)', space: 'O(1)', rationale: 'ok' },
      detectedConcepts: [],
      executionTimeMs: 1,
    };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const target = String(input);
      if (target.startsWith('http://127.0.0.1:59999')) {
        throw new TypeError('Failed to fetch');
      }
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      const res = await apiClient.executeTrace('x = 1', 'python');
      expect(res.success).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(storage.has('gamers_coding_api_url')).toBe(false);
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });

  it('derives /ws/trace URLs cleanly for same-origin HTTPS/HTTP and custom API base', () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    const storage = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      location: { protocol: 'https:', host: 'gamers-coding.up.railway.app' },
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
      },
    };
    try {
      expect(getTraceWebSocketUrl()).toBe('wss://gamers-coding.up.railway.app/ws/trace');

      (globalThis as { window?: { location: { protocol: string; host: string } } }).window!.location = {
        protocol: 'http:',
        host: 'localhost:8000',
      };
      expect(getTraceWebSocketUrl()).toBe('ws://localhost:8000/ws/trace');

      setCustomApiBase('https://custom.up.railway.app/');
      expect(getTraceWebSocketUrl()).toBe('wss://custom.up.railway.app/ws/trace');
      setCustomApiBase('');

      setAuthToken('tok_ws_123');
      expect(getTraceWebSocketUrl()).toBe('ws://localhost:8000/ws/trace?token=tok_ws_123');
      setAuthToken(null);
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });

  it('refreshes expired access token automatically via /api/auth/refresh on 401 and retries', async () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    const storage = new Map<string, string>([
      ['gamers_coding_auth_token', 'expired_access_tok'],
      ['gamers_coding_refresh_token', 'valid_refresh_tok'],
    ]);
    (globalThis as { window?: unknown }).window = {
      location: { protocol: 'http:', host: 'localhost:8000' },
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
      },
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh')) {
        return new Response(
          JSON.stringify({ token: 'fresh_access_tok', refreshToken: 'fresh_refresh_tok' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/notes')) {
        const callNum = fetchSpy.mock.calls.filter((c) => String(c[0]).endsWith('/api/notes')).length;
        if (callNum === 1) {
          return new Response(JSON.stringify({ detail: 'Expired token' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ notes: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    });

    try {
      const res = await apiClient.listNotes();
      expect(res.notes).toEqual([]);
      expect(storage.get('gamers_coding_auth_token')).toBe('fresh_access_tok');
      expect(storage.get('gamers_coding_refresh_token')).toBe('fresh_refresh_tok');
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    } finally {
      setAuthToken(null);
      setRefreshToken(null);
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });
});
