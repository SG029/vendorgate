// Tiny persistent store: run history + vendor master registry (localStorage).
import { useSyncExternalStore } from 'react';

const RUNS_KEY = 'vg_runs_v1';
const REG_KEY = 'vg_registry_v1';

// Vendors already onboarded in the "procurement system". Used for duplicate detection.
export const SEED_REGISTRY = [
  { id: 'V-1001', name: 'Harborline Logistics Pte', country: 'SG', taxId: '201912345K', bankFingerprint: 'GB29NWBK60161331926819', onboarded: '2025-06-12' },
  { id: 'V-1002', name: 'Atelier Lumière SAS', country: 'FR', taxId: 'FR40303265045', bankFingerprint: 'FR1420041010050500013M02606', onboarded: '2025-09-03' },
  { id: 'V-1003', name: 'Zenith Retail LLP', country: 'IN', taxId: '29AAKFZ1234C1Z5', bankFingerprint: 'ICIC0000104:000401512345', onboarded: '2026-01-21' },
];

const load = (k, fallback) => {
  try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fallback; } catch { return fallback; }
};
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

let state = { runs: load(RUNS_KEY, []), registry: load(REG_KEY, SEED_REGISTRY) };
const listeners = new Set();
const emit = () => { listeners.forEach((l) => l()); };

export const store = {
  get: () => state,
  subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); },
  upsertRun(run) {
    const runs = state.runs.some((r) => r.id === run.id)
      ? state.runs.map((r) => (r.id === run.id ? run : r))
      : [run, ...state.runs];
    state = { ...state, runs };
    save(RUNS_KEY, runs);
    emit();
  },
  addVendor(v) {
    state = { ...state, registry: [...state.registry, v] };
    save(REG_KEY, state.registry);
    emit();
  },
  reset() {
    state = { runs: [], registry: SEED_REGISTRY };
    save(RUNS_KEY, state.runs);
    save(REG_KEY, state.registry);
    emit();
  },
};

export const useStore = () => useSyncExternalStore(store.subscribe, store.get);
