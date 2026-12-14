// Pure data logic, ported from the Android app's Logic.kt, Dao.kt and Backup.kt.
// The whole app state has the same shape as a backup file, so export is just JSON.stringify.
import { BUILT_INS, DEFAULT_WORKOUTS, DEFAULT_WORKOUT_EXERCISES } from './generated.js';

export const FORMAT = 'workout-tracker-backup';
export const MUSCLES = ['CHEST', 'BACK', 'SHOULDERS', 'BICEPS', 'TRICEPS', 'FOREARMS', 'CORE', 'QUADS', 'HAMSTRINGS', 'GLUTES', 'CALVES', 'FULL_BODY', 'OTHER'];
export const TYPES = ['PUSH', 'PULL', 'LEGS', 'OTHER'];

// randomUUID only exists on https and localhost; any unique string works as an id.
export const newId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const byPos = (a, b) => a.position - b.position;

// ---- Small rules ----

/** Epley estimated one-rep max; null when the set has no usable weight or reps. */
export function e1rm(weight, reps) {
  if (weight == null || reps == null || weight <= 0 || reps <= 0) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/** The workout after the last one done, in program order; the first one if none was done yet. */
export function nextWorkout(workouts, history) {
  if (!workouts.length) return null;
  const last = history.find(s => workouts.some(w => w.id === s.workoutId));
  if (!last) return workouts[0];
  const i = workouts.findIndex(w => w.id === last.workoutId);
  return workouts[(i + 1) % workouts.length];
}

/** Lowest number in a rep range like "8-12". */
export function repsLow(range) {
  const m = /\d+/.exec(range ?? '');
  return m ? parseInt(m[0], 10) : null;
}

/** Sets of the most recent session in a newest-first exercise history. */
export function lastSession(hist) {
  if (!hist.length) return [];
  const id = hist[0].sessionId;
  const out = [];
  for (const h of hist) { if (h.sessionId !== id) break; out.push(h); }
  return out;
}

/** Weight and reps for n new sets: last time's sets in order, else the bottom of the rep range. */
export function prefill(last, n, reps) {
  return Array.from({ length: n }, (_, i) => {
    const l = last[i] ?? last[last.length - 1];
    return { weight: l?.weight ?? null, reps: l?.reps ?? repsLow(reps) };
  });
}

/** Best set (by estimated 1RM) of each session, newest first. */
export function bestPerSession(hist) {
  const groups = new Map();
  for (const h of hist) (groups.get(h.sessionId) ?? groups.set(h.sessionId, []).get(h.sessionId)).push(h);
  const out = [];
  for (const sets of groups.values()) {
    let best = null;
    for (const s of sets) {
      const e = e1rm(s.weight, s.reps);
      if (e != null && (!best || e > best.e1rm)) best = { ...s, e1rm: e };
    }
    if (best) out.push(best);
  }
  return out;
}

export const volume = sets => sets.filter(s => s.done).reduce((v, s) => v + (s.weight ?? 0) * (s.reps ?? 0), 0);

/** 80 -> "80", 82.5 -> "82.5". */
export function fmtWeight(w) {
  if (w == null) return '';
  return Number.isInteger(w) ? String(w) : w.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/** Parses what the user typed; accepts a comma as decimal mark. Null for blank or nonsense. */
export function parseWeight(text) {
  const t = String(text).trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const v = Number(t);
  return v >= 0 && v < 10000 ? v : null;
}

export function parseReps(text) {
  const t = String(text).trim();
  if (!/^\d+$/.test(t)) return null;
  const v = parseInt(t, 10);
  return v <= 999 ? v : null;
}

// ---- Queries ----

export const workouts = st => [...st.workouts].sort(byPos);
export const workoutItems = (st, id) => st.workoutExercises.filter(x => x.workoutId === id).sort(byPos);
export const active = st => st.sessions.find(s => s.endedAt == null) ?? null;
export const history = st => st.sessions.filter(s => s.endedAt != null).sort((a, b) => b.startedAt - a.startedAt);
export const sessionExercises = (st, sid) => st.sessionExercises.filter(e => e.sessionId === sid).sort(byPos);
export const setsOf = (st, seId) => st.sets.filter(s => s.sessionExerciseId === seId).sort(byPos);
export const sessionSets = (st, sid) => sessionExercises(st, sid).flatMap(e => setsOf(st, e.id));
export const exercise = (st, id) => st.exercises.find(e => e.id === id) ?? null;
export const exercisesSorted = st => [...st.exercises].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
export const sessionUses = (st, id) => st.sessionExercises.filter(e => e.exerciseId === id).length;
export const sameName = (st, name, id) => st.exercises.some(e => e.id !== id && e.name.toLowerCase() === name.toLowerCase());

/** Ticked sets of finished sessions for one exercise, newest session first. */
export function exerciseHistory(st, exerciseId) {
  const hist = history(st);
  const order = new Map(hist.map((s, i) => [s.id, i]));
  const ses = new Map(st.sessionExercises.filter(e => e.exerciseId === exerciseId && order.has(e.sessionId)).map(e => [e.id, e]));
  return st.sets.filter(x => x.done && ses.has(x.sessionExerciseId))
    .map(x => ({ x, e: ses.get(x.sessionExerciseId) }))
    .sort((a, b) => order.get(a.e.sessionId) - order.get(b.e.sessionId) || a.e.position - b.e.position || a.x.position - b.x.position)
    .map(({ x, e }) => {
      const s = hist[order.get(e.sessionId)];
      return { sessionId: s.id, startedAt: s.startedAt, unit: s.unit, weight: x.weight, reps: x.reps };
    });
}

// ---- Changes (each mutates st; the caller saves) ----

export function emptyState() {
  return { format: FORMAT, version: 1, settings: { id: 0, unit: 'kg', theme: 'system' }, exercises: [], workouts: [], workoutExercises: [], sessions: [], sessionExercises: [], sets: [] };
}

/** First run: built-ins and the default program. Later runs: adds built-ins that are missing. */
export function seed(st) {
  const fresh = !st;
  st = st ?? emptyState();
  for (const b of BUILT_INS) if (!st.exercises.some(e => e.id === b.id)) st.exercises.push({ ...b });
  if (fresh) {
    st.workouts = DEFAULT_WORKOUTS.map(w => ({ ...w }));
    st.workoutExercises = DEFAULT_WORKOUT_EXERCISES.map(x => ({ ...x }));
  }
  return st;
}

function addToSession(st, sessionId, position, exerciseId, n, reps, restSec) {
  const se = { id: newId(), sessionId, exerciseId, position, reps, restSec };
  st.sessionExercises.push(se);
  prefill(lastSession(exerciseHistory(st, exerciseId)), n, reps).forEach((p, i) =>
    st.sets.push({ id: newId(), sessionExerciseId: se.id, position: i, weight: p.weight, reps: p.reps, done: false }));
}

/** Starts a workout, or an empty one when workoutId is null. Does nothing if one is already running. */
export function startWorkout(st, workoutId, emptyName, now = Date.now()) {
  if (active(st)) return;
  const w = st.workouts.find(x => x.id === workoutId);
  const s = { id: newId(), workoutId: w?.id ?? null, name: w?.name ?? emptyName, type: w?.type ?? 'OTHER', startedAt: now, endedAt: null, unit: st.settings.unit, notes: '' };
  st.sessions.push(s);
  if (w) for (const x of workoutItems(st, w.id)) addToSession(st, s.id, x.position, x.exerciseId, x.sets, x.reps, x.restSec);
}

export function addExercise(st, sessionId, exerciseId) {
  const pos = Math.max(-1, ...sessionExercises(st, sessionId).map(e => e.position)) + 1;
  addToSession(st, sessionId, pos, exerciseId, 3, '8-12', 90);
}

export function addSet(st, seId) {
  const l = setsOf(st, seId).at(-1);
  st.sets.push({ id: newId(), sessionExerciseId: seId, position: (l?.position ?? -1) + 1, weight: l?.weight ?? null, reps: l?.reps ?? null, done: false });
}

export function removeLastSet(st, seId) {
  const l = setsOf(st, seId);
  if (l.length > 1) st.sets = st.sets.filter(s => s !== l.at(-1));
}

export function removeSessionExercise(st, seId) {
  st.sessionExercises = st.sessionExercises.filter(e => e.id !== seId);
  st.sets = st.sets.filter(s => s.sessionExerciseId !== seId);
}

function move(list, id, by) {
  const i = list.findIndex(x => x.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return;
  list.splice(j, 0, list.splice(i, 1)[0]);
  list.forEach((x, k) => { x.position = k; });
}

export const moveSessionExercise = (st, sessionId, seId, by) => move(sessionExercises(st, sessionId), seId, by);

export function deleteSession(st, id) {
  const seIds = new Set(sessionExercises(st, id).map(e => e.id));
  st.sets = st.sets.filter(s => !seIds.has(s.sessionExerciseId));
  st.sessionExercises = st.sessionExercises.filter(e => e.sessionId !== id);
  st.sessions = st.sessions.filter(s => s.id !== id);
}

/** Keeps only ticked sets. A workout with nothing ticked is dropped. */
export function finish(st, id, now = Date.now()) {
  const s = st.sessions.find(x => x.id === id);
  if (!s) return;
  const seIds = new Set(sessionExercises(st, id).map(e => e.id));
  st.sets = st.sets.filter(x => !seIds.has(x.sessionExerciseId) || x.done);
  const used = new Set(st.sets.map(x => x.sessionExerciseId));
  st.sessionExercises = st.sessionExercises.filter(e => e.sessionId !== id || used.has(e.id));
  if (!sessionExercises(st, id).length) deleteSession(st, id);
  else s.endedAt = now;
}

export function saveWorkout(st, w, items) {
  st.workouts = st.workouts.filter(x => x.id !== w.id).concat(w);
  st.workoutExercises = st.workoutExercises.filter(x => x.workoutId !== w.id)
    .concat(items.map((x, i) => ({ ...x, workoutId: w.id, position: i })));
}

export function deleteWorkout(st, id) {
  st.workoutExercises = st.workoutExercises.filter(x => x.workoutId !== id);
  st.workouts = st.workouts.filter(x => x.id !== id);
  workouts(st).forEach((w, i) => { w.position = i; });
}

export const moveWorkout = (st, id, by) => move(workouts(st), id, by);

/** Deletes an exercise and removes it from the program. Refuses one that is in the history. */
export function deleteExercise(st, id) {
  if (sessionUses(st, id)) return false;
  st.workoutExercises = st.workoutExercises.filter(x => x.exerciseId !== id);
  st.exercises = st.exercises.filter(e => e.id !== id);
  return true;
}

// ---- Backup ----

export const encodeBackup = st => JSON.stringify({ ...st, format: FORMAT, version: 1 }, null, 2);

/**
 * Parses and checks a backup file (from this app or the Android app). Throws an Error with a readable
 * message instead of letting bad data in. mediaExists(path) drops pictures that are not on this phone.
 */
export function decodeBackup(text, mediaExists = () => false) {
  const notBackup = 'This file is not a workout tracker backup.';
  const incomplete = "The backup's history is incomplete.";
  let b;
  try { b = JSON.parse(text); } catch { throw new Error(notBackup); }
  const need = (ok, msg) => { if (!ok) throw new Error(msg); };
  const isStr = v => typeof v === 'string';
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const optNum = v => v == null || isNum(v);
  need(b && typeof b === 'object' && b.format === FORMAT, notBackup);
  need(isNum(b.version) && b.version <= 1, 'This backup was made by a newer version of the app.');
  for (const k of ['exercises', 'workouts', 'workoutExercises', 'sessions', 'sessionExercises', 'sets']) need(Array.isArray(b[k]), notBackup);

  const exercises = b.exercises.map(e => {
    need(e && isStr(e.id) && e.id.trim() && isStr(e.name) && e.name.trim(), 'The backup has an exercise without a name.');
    need(MUSCLES.includes(e.muscle), notBackup);
    const mediaPath = isStr(e.mediaPath) && mediaExists(e.mediaPath) ? e.mediaPath : null;
    return { id: e.id, name: e.name, muscle: e.muscle, demoKey: isStr(e.demoKey) ? e.demoKey : null, mediaPath, custom: e.custom === true };
  });
  const workoutsIn = b.workouts.map(w => {
    need(w && isStr(w.id) && isStr(w.name) && TYPES.includes(w.type) && isNum(w.position), notBackup);
    return { id: w.id, name: w.name, type: w.type, position: w.position };
  });
  const known = new Set([...exercises.map(e => e.id), ...BUILT_INS.map(e => e.id)]);
  const wIds = new Set(workoutsIn.map(w => w.id));
  const workoutExercises = b.workoutExercises.map(x => {
    need(x && wIds.has(x.workoutId) && known.has(x.exerciseId), "The backup's program is incomplete.");
    need(isNum(x.position) && isNum(x.sets) && isStr(x.reps) && isNum(x.restSec), notBackup);
    return { workoutId: x.workoutId, position: x.position, exerciseId: x.exerciseId, sets: x.sets, reps: x.reps, restSec: x.restSec };
  });
  const sessions = b.sessions.map(s => {
    need(s && isStr(s.id) && isStr(s.name) && TYPES.includes(s.type) && isNum(s.startedAt) && optNum(s.endedAt) && isStr(s.unit), notBackup);
    return { id: s.id, workoutId: isStr(s.workoutId) ? s.workoutId : null, name: s.name, type: s.type, startedAt: s.startedAt, endedAt: s.endedAt ?? null, unit: s.unit, notes: isStr(s.notes) ? s.notes : '' };
  });
  const sIds = new Set(sessions.map(s => s.id));
  const sessionExercisesIn = b.sessionExercises.map(e => {
    need(e && isStr(e.id) && sIds.has(e.sessionId) && known.has(e.exerciseId), incomplete);
    need(isNum(e.position) && isStr(e.reps) && isNum(e.restSec), notBackup);
    return { id: e.id, sessionId: e.sessionId, exerciseId: e.exerciseId, position: e.position, reps: e.reps, restSec: e.restSec };
  });
  const seIds = new Set(sessionExercisesIn.map(e => e.id));
  const sets = b.sets.map(x => {
    need(x && isStr(x.id) && seIds.has(x.sessionExerciseId), incomplete);
    need(isNum(x.position) && optNum(x.weight) && optNum(x.reps) && typeof x.done === 'boolean', notBackup);
    return { id: x.id, sessionExerciseId: x.sessionExerciseId, position: x.position, weight: x.weight ?? null, reps: x.reps ?? null, done: x.done };
  });
  need(sessions.filter(s => s.endedAt == null).length <= 1, 'The backup has more than one running workout.');
  const st = b.settings ?? {};
  const settings = { id: 0, unit: st.unit === 'lb' ? 'lb' : 'kg', theme: ['light', 'dark'].includes(st.theme) ? st.theme : 'system' };
  // Built-ins are always there, as on Android.
  return seed({ format: FORMAT, version: 1, settings, exercises, workouts: workoutsIn, workoutExercises, sessions, sessionExercises: sessionExercisesIn, sets });
}
