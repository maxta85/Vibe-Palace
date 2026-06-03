const STORAGE_KEY = "mindpalace-data";

export const storage = {
  async get(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { value: raw } : null;
    } catch {
      return null;
    }
  },

  async set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.error("Save failed", e);
    }
  },

  async delete(key) {
    try {
      localStorage.removeItem(key);
    } catch {}
  },

  async list() {
    try {
      return Object.keys(localStorage).map((key) => ({ key }));
    } catch {
      return [];
    }
  },
};

export async function loadData() {
  try {
    const r = await storage.get(STORAGE_KEY);
    return r ? JSON.parse(r.value) : { ideas: [], threads: [] };
  } catch {
    return { ideas: [], threads: [] };
  }
}

export async function saveData(data) {
  try {
    await storage.set(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("Save failed", e);
  }
}
