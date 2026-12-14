import { useState, type SetStateAction } from "react";

export interface EditHistory<T> {
  past: T[];
  present: T;
  future: T[];
  group?: { key: string; time: number };
}

export function initialHistory<T>(present: T): EditHistory<T> {
  return { past: [], present, future: [] };
}

export function recordEdit<T>(history: EditHistory<T>, present: T, group?: EditHistory<T>["group"]): EditHistory<T> {
  if (Object.is(history.present, present)) return history;
  // Keep a typing burst or slider drag together, not every intermediate value.
  const continuous = group && history.group?.key === group.key && group.time - history.group.time < 750;
  const past = continuous ? history.past : [...history.past.slice(-49), history.present];
  return { past, present, future: [], group };
}

export type Direction = "undo" | "redo";

export function stepHistory<T>({ past, present, future }: EditHistory<T>, direction: Direction): EditHistory<T> {
  if (direction === "undo" && past.length) {
    return { past: past.slice(0, -1), present: past[past.length - 1], future: [...future, present] };
  }
  if (direction === "redo" && future.length) {
    return { past: [...past, present], present: future[future.length - 1], future: future.slice(0, -1) };
  }
  return { past, present, future };
}

export function historyActions<T>(history: EditHistory<T>, step: (direction: Direction) => void) {
  return { canUndo: !!history.past.length, canRedo: !!history.future.length, step };
}

export function useEditHistory<T>(initial: T) {
  const [history, setHistory] = useState(() => initialHistory(initial));
  function edit(action: SetStateAction<T>, key?: string) {
    const group = key === undefined ? undefined : { key, time: performance.now() };
    setHistory((current) => recordEdit(current, typeof action === "function"
      ? (action as (value: T) => T)(current.present) : action, group));
  }
  const actions = historyActions(history, (direction) => setHistory((current) => stepHistory(current, direction)));
  return [history.present, edit, actions] as const;
}
