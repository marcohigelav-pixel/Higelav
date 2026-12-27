import { AppState, SessionState } from '../types';
import { createInitialState } from '../data/seed';

const STORAGE_KEY = 'agenda_facil_studio_state_v1';
const SESSION_KEY = 'agenda_facil_studio_session_v1';

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createInitialState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const fallback = createInitialState();
    const mergedProfile = { ...fallback.profile, ...(parsed.profile || {}) };
    const shouldMigrateBrand =
      mergedProfile.companyName === 'Agenda Fácil Studio' ||
      mergedProfile.logoUrl === '/src/assets/images/company_logo_1798318371556.jpg';

    if (shouldMigrateBrand) {
      mergedProfile.companyName = fallback.profile.companyName;
      mergedProfile.logoUrl = fallback.profile.logoUrl;
    }

    const nextState: AppState = {
      ...fallback,
      ...parsed,
      profile: mergedProfile,
      schedule: { ...fallback.schedule, ...(parsed.schedule || {}) },
      bulletins: Array.isArray(parsed.bulletins) ? parsed.bulletins : fallback.bulletins,
      services: Array.isArray(parsed.services) ? parsed.services : fallback.services,
      clients: Array.isArray(parsed.clients) ? parsed.clients : fallback.clients,
      paymentMethods: Array.isArray(parsed.paymentMethods) && parsed.paymentMethods.length > 0
        ? parsed.paymentMethods
        : fallback.paymentMethods,
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : fallback.appointments,
    };

    if (shouldMigrateBrand) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    }

    return nextState;
  } catch {
    return createInitialState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle storage quota silently
  }
}

export function loadSession(): SessionState {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return { role: 'visitor' };
    const parsed = JSON.parse(raw) as SessionState;
    if (parsed.role === 'admin' || parsed.role === 'client' || parsed.role === 'visitor') {
      return parsed;
    }
    return { role: 'visitor' };
  } catch {
    return { role: 'visitor' };
  }
}

export function saveSession(session: SessionState): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}
