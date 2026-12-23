import { DEFAULT_ANSWERS } from './prompts';
import type { AppState } from './types';

const STORAGE_KEY = 'wrapped-2026-state-v1';

export function createInitialState(): AppState {
  // Check URL ?s= param first for shared receipts
  const params = new URLSearchParams(window.location.search);
  const shared = params.get('s');
  if (shared) {
    const decoded = decodeSharedState(shared);
    if (decoded) {
      return {
        ...decoded,
        stage: 'view',
      };
    }
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      return {
        stage: parsed.stage && parsed.stage !== 'printing' ? parsed.stage : 'landing',
        answers: { ...DEFAULT_ANSWERS, ...(parsed.answers ?? {}) },
        ink: parsed.ink || '#2a4fa6',
        photoDataUrl: parsed.photoDataUrl ?? null,
        stickers: Array.isArray(parsed.stickers) ? parsed.stickers : [],
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    stage: 'landing',
    answers: { ...DEFAULT_ANSWERS },
    ink: '#2a4fa6',
    photoDataUrl: null,
    stickers: [],
  };
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function encodeSharedState(state: AppState): string {
  const payload = {
    a: state.answers,
    i: state.ink,
    k: state.stickers,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSharedState(token: string): AppState | null {
  try {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as {
      a?: Partial<AppState['answers']>;
      i?: string;
      k?: AppState['stickers'];
    };
    return {
      stage: 'view',
      answers: { ...DEFAULT_ANSWERS, ...(parsed.a ?? {}) },
      ink: parsed.i || '#2a4fa6',
      photoDataUrl: null,
      stickers: Array.isArray(parsed.k) ? parsed.k : [],
    };
  } catch {
    return null;
  }
}
