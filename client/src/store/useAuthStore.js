import { create } from 'zustand';
import { api, getStoredToken, setStoredToken } from '../api/client.js';

const USER_STORAGE_KEY = 'cosmetics_pos_user';

const readCachedUser = () => {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeCachedUser = (user) => {
  if (user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(USER_STORAGE_KEY);
  }
};

export const useAuthStore = create((set) => ({
  user: readCachedUser(),
  token: getStoredToken(),
  isBootstrapping: true,
  authError: null,

  login: async (username, password) => {
    set({ authError: null });
    const { data } = await api.post('/auth/login', { username, password });
    setStoredToken(data.token);
    writeCachedUser(data.user);
    set({
      token: data.token,
      user: data.user,
      authError: null,
    });
    return data.user;
  },

  logout: () => {
    setStoredToken(null);
    writeCachedUser(null);
    set({
      token: null,
      user: null,
      authError: null,
    });
  },

  bootstrapAuth: async () => {
    const token = getStoredToken();
    if (!token) {
      writeCachedUser(null);
      set({ user: null, token: null, isBootstrapping: false });
      return;
    }

    // If offline, retain cached user session so PWA can operate offline
    if (!navigator.onLine && readCachedUser()) {
      set({ isBootstrapping: false });
      return;
    }

    try {
      const { data } = await api.get('/auth/me');
      writeCachedUser(data.user);
      set({ user: data.user, token, isBootstrapping: false });
    } catch (error) {
      if (!error.response && readCachedUser()) {
        // Network unreachable: keep offline cached user session
        set({ isBootstrapping: false });
      } else {
        setStoredToken(null);
        writeCachedUser(null);
        set({ user: null, token: null, isBootstrapping: false });
      }
    }
  },
}));
