import { useCallback, useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { COLUMN_META, COLUMN_ORDER, DEFAULT_WIDTHS, type DataColumnId } from './spreadsheet-model';

const STORAGE_KEY = 'finace.spreadsheet.prefs';
const MAX_WIDTH = 480;

interface WorkspacePrefs {
  hidden: DataColumnId[];
  widths: Partial<Record<DataColumnId, number>>;
}

interface SpreadsheetPrefsStore {
  byWorkspace: Record<string, WorkspacePrefs>;
  setColumnVisible: (workspaceId: string, id: DataColumnId, visible: boolean) => void;
  setColumnWidth: (workspaceId: string, id: DataColumnId, width: number) => void;
  resetWorkspace: (workspaceId: string) => void;
}

const EMPTY_PREFS: WorkspacePrefs = { hidden: ['paymentMethod'], widths: {} };

function clampWidth(id: DataColumnId, width: number): number {
  const meta = COLUMN_META[id];
  return Math.round(Math.min(MAX_WIDTH, Math.max(meta.minWidth, width)));
}

function isDataColumn(value: unknown): value is DataColumnId {
  return typeof value === 'string' && (COLUMN_ORDER as string[]).includes(value);
}

/** Preferências de colunas persistidas por workspace (localStorage). */
export const useSpreadsheetPrefsStore = create<SpreadsheetPrefsStore>()(
  persist(
    (set) => ({
      byWorkspace: {},
      setColumnVisible: (workspaceId, id, visible) =>
        set((state) => {
          if (COLUMN_META[id].locked) return state;
          const current = state.byWorkspace[workspaceId] ?? EMPTY_PREFS;
          const hiddenSet = new Set(current.hidden);
          if (visible) hiddenSet.delete(id);
          else hiddenSet.add(id);
          return {
            byWorkspace: {
              ...state.byWorkspace,
              [workspaceId]: { ...current, hidden: [...hiddenSet] },
            },
          };
        }),
      setColumnWidth: (workspaceId, id, width) =>
        set((state) => {
          const current = state.byWorkspace[workspaceId] ?? EMPTY_PREFS;
          return {
            byWorkspace: {
              ...state.byWorkspace,
              [workspaceId]: {
                ...current,
                widths: { ...current.widths, [id]: clampWidth(id, width) },
              },
            },
          };
        }),
      resetWorkspace: (workspaceId) =>
        set((state) => {
          const next = { ...state.byWorkspace };
          delete next[workspaceId];
          return { byWorkspace: next };
        }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ byWorkspace: state.byWorkspace }),
      merge: (persisted, current) => {
        const raw = (persisted as { byWorkspace?: unknown } | undefined)?.byWorkspace;
        const byWorkspace: Record<string, WorkspacePrefs> = {};
        if (raw && typeof raw === 'object') {
          for (const [workspaceId, value] of Object.entries(raw as Record<string, unknown>)) {
            if (!value || typeof value !== 'object') continue;
            const prefs = value as { hidden?: unknown; widths?: unknown };
            const hidden = Array.isArray(prefs.hidden)
              ? prefs.hidden.filter(
                  (id): id is DataColumnId => isDataColumn(id) && !COLUMN_META[id].locked,
                )
              : [];
            const widths: Partial<Record<DataColumnId, number>> = {};
            if (prefs.widths && typeof prefs.widths === 'object') {
              for (const [id, width] of Object.entries(prefs.widths as Record<string, unknown>)) {
                if (isDataColumn(id) && typeof width === 'number' && Number.isFinite(width)) {
                  widths[id] = clampWidth(id, width);
                }
              }
            }
            byWorkspace[workspaceId] = { hidden, widths };
          }
        }
        return { ...current, byWorkspace };
      },
    },
  ),
);

export interface WorkspaceColumns {
  visible: DataColumnId[];
  hidden: Set<DataColumnId>;
  widths: Record<DataColumnId, number>;
  setColumnVisible: (id: DataColumnId, visible: boolean) => void;
  setColumnWidth: (id: DataColumnId, width: number) => void;
  reset: () => void;
}

export function useWorkspaceColumns(workspaceId: string | undefined): WorkspaceColumns {
  const key = workspaceId ?? 'anonymous';
  const prefs = useSpreadsheetPrefsStore((state) => state.byWorkspace[key]);
  const setColumnVisibleStore = useSpreadsheetPrefsStore((state) => state.setColumnVisible);
  const setColumnWidthStore = useSpreadsheetPrefsStore((state) => state.setColumnWidth);
  const resetStore = useSpreadsheetPrefsStore((state) => state.resetWorkspace);

  const hidden = useMemo(() => {
    const result = new Set<DataColumnId>();
    for (const id of prefs?.hidden ?? []) {
      if (isDataColumn(id) && !COLUMN_META[id].locked) result.add(id);
    }
    return result;
  }, [prefs]);

  const visible = useMemo(() => COLUMN_ORDER.filter((id) => !hidden.has(id)), [hidden]);

  const widths = useMemo(() => {
    const result = { ...DEFAULT_WIDTHS };
    for (const id of COLUMN_ORDER) {
      const value = prefs?.widths[id];
      if (typeof value === 'number' && Number.isFinite(value)) result[id] = clampWidth(id, value);
    }
    return result;
  }, [prefs]);

  const setColumnVisible = useCallback(
    (id: DataColumnId, value: boolean) => setColumnVisibleStore(key, id, value),
    [key, setColumnVisibleStore],
  );
  const setColumnWidth = useCallback(
    (id: DataColumnId, width: number) => setColumnWidthStore(key, id, width),
    [key, setColumnWidthStore],
  );
  const reset = useCallback(() => resetStore(key), [key, resetStore]);

  return { visible, hidden, widths, setColumnVisible, setColumnWidth, reset };
}
