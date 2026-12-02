const PREFIX = 'purrstudy:timer:v1:';
const VERSION = 1;

function key(mode) {
  return PREFIX + mode;
}

function num(value, fallback, min, max) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

function read(mode) {
  try {
    const raw = window.localStorage.getItem(key(mode));
    if (!raw) return null;
    const saved = JSON.parse(raw);
    return saved && saved.v === VERSION ? saved : null;
  } catch {
    return null;
  }
}

export function saveTimerState(mode, state) {
  try {
    window.localStorage.setItem(
      key(mode),
      JSON.stringify({ v: VERSION, savedAt: Date.now(), ...state })
    );
  } catch {
    // modo privado / storage cheio: o cronômetro funciona, só não sobrevive ao reload
  }
}

// retorna o modo que estava com cronômetro rodando (para reabrir direto nele)
export function getRunningTimerMode() {
  for (const mode of ['pomodoro', 'free']) {
    const saved = read(mode);
    if (saved && saved.running && Number.isFinite(Number(saved.endAt))) return mode;
  }
  return null;
}

// reconstroi o estado inicial dotimer a partir do que foi salvo
export function loadTimerState(mode, now = Date.now()) {
  const pomodoro = mode === 'pomodoro';

  const state = {
    focusMinutes: 25,
    breakMinutes: 5,
    freeMinutes: 60,
    phase: 'focus',
    cycle: 1,
    running: false,
    remaining: 25 * 60,
    elapsed: 0,
    endAt: null,
    completedAway: null, // 'focus' | 'break' se a fase terminou enquanto o app estava fechado
  };

  const saved = read(mode);
  if (!saved) return state;

  state.focusMinutes = num(saved.focusMinutes, 25, 1, 600);
  state.breakMinutes = num(saved.breakMinutes, 5, 1, 600);
  state.freeMinutes = num(saved.freeMinutes, 60, 1, 1440);
  state.phase = saved.phase === 'break' ? 'break' : 'focus';
  state.cycle = num(saved.cycle, 1, 1, 9999);

  const phaseSeconds =
    (state.phase === 'focus' ? state.focusMinutes : state.breakMinutes) * 60;

  if (pomodoro) {
    state.remaining = num(saved.remaining, phaseSeconds, 0, phaseSeconds);
  } else {
    state.remaining = state.freeMinutes * 60;
    state.elapsed = num(saved.elapsed, 0, 0, 7 * 24 * 3600);
  }

  const endAt = Number(saved.endAt);
  if (!saved.running || !Number.isFinite(endAt)) return state;

  if (pomodoro) {
    const left = Math.ceil((endAt - now) / 1000);

    if (left > 0) {
      state.running = true;
      state.endAt = endAt;
      state.remaining = Math.min(left, phaseSeconds);
    } else {
      // a fase acabou enquanto o app estava fechado/descartado
      state.completedAway = state.phase;
      if (state.phase === 'focus') {
        state.phase = 'break';
        state.remaining = state.breakMinutes * 60;
      } else {
        state.phase = 'focus';
        state.cycle += 1;
        state.remaining = state.focusMinutes * 60;
      }
    }
  } else {
    // no cronometro livre, endAt guarda o INÍCIO (agora - tempo decorrido)
    state.running = true;
    state.endAt = endAt;
    state.elapsed = Math.max(0, Math.floor((now - endAt) / 1000));
  }

  return state;
}
