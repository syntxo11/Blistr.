// Demo data lives only in this frame, separate from the user's account.
const memory = new Map();
export const profileKey = (key) => key;
export const profile = () => ({
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, v) => memory.set(key, v),
  removeItem: (key) => memory.delete(key),
});
