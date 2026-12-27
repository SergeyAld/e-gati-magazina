export function stored(key: string) {
  try { return localStorage.getItem(key); }
  catch (error) {
    console.warn("Cannot read browser storage:", key, error);
    return null;
  }
}

export function persist(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch (error) {
    console.warn("Cannot update browser storage:", key, error);
  }
}

const positive = (n: unknown) => Number.isSafeInteger(n) && Number(n) > 0;
export function read(key: "cart" | "likes" | "recent") {
  const raw = stored(key);
  if (raw === null) return [];
  try {
    const value: unknown = raw.trim() ? JSON.parse(raw) : null;
    if (Array.isArray(value) && value.every(item => key === "cart"
      ? positive(item?.id) && positive(item.q) && typeof item.variant === "string"
      : positive(item))) return value;
    console.warn("Ignoring invalid stored list:", key);
  } catch {
    console.warn("Ignoring malformed JSON in browser storage:", key);
  }
  return [];
}
