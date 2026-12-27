const listeners = new Map();

export function on(eventName, fn) {
  if (!listeners.has(eventName)) listeners.set(eventName, new Set());
  listeners.get(eventName).add(fn);
  return () => off(eventName, fn);
}

export function off(eventName, fn) {
  const set = listeners.get(eventName);
  if (set) set.delete(fn);
}

export function emit(eventName, payload) {
  const set = listeners.get(eventName);
  if (!set) return;
  for (const fn of set) {
    fn(payload);
  }
}
