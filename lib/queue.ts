export type RepeatMode = "off" | "all" | "one";
export type Queue = {
  id: string;
  order: string[];
  original: string[];
  shuffled: boolean;
  repeat: RepeatMode;
};
export type SavedPlayer = Queue & { time: number; volume: number; muted: boolean };

export function cleanIds(input: unknown, known: string[]) {
  return Array.isArray(input)
    ? Array.from(new Set(input.filter((id): id is string => typeof id === "string" && known.includes(id))))
    : [];
}

export function restorePlayer(input: unknown, known: string[]): SavedPlayer {
  const value = input && typeof input === "object" ? (input as Partial<SavedPlayer>) : {};
  const ids = cleanIds(value.original, known);
  const original = ids.length ? ids : known;
  const order = cleanIds(value.order, original);
  const shuffled = value.shuffled === true && order.length === original.length;
  const valid = typeof value.id === "string" && original.includes(value.id);
  return {
    id: valid ? (value.id as string) : original[0],
    original,
    order: shuffled ? order : original,
    shuffled,
    repeat: value.repeat === "all" || value.repeat === "one" ? value.repeat : "off",
    volume:
      typeof value.volume === "number" && Number.isFinite(value.volume)
        ? Math.min(1, Math.max(0, value.volume))
        : 0.65,
    time:
      valid && typeof value.time === "number" && Number.isFinite(value.time) ? Math.max(value.time, 0) : 0,
    muted: value.muted === true,
  };
}

// Keep the active song, and store one concrete permutation for Back/Next and reload.
export function shuffleOrder(ids: string[], active: string, random = Math.random) {
  const upcoming = ids.filter((id) => id !== active);
  for (let i = upcoming.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
  }
  return [active, ...upcoming];
}

export function stepQueue(queue: Queue, direction: 1 | -1, automatic = false) {
  const { order, id, repeat } = queue;
  const index = order.indexOf(id);
  if (automatic && repeat === "one") return id;
  if (automatic && repeat === "off" && index === order.length - 1) return null;
  return order[(index + order.length + direction) % order.length];
}

export function enqueueNext(queue: Queue, id: string) {
  const insert = (list: string[]) => {
    const next = list.filter((item) => item !== id);
    next.splice(next.indexOf(queue.id) + 1, 0, id);
    return next;
  };
  if (id === queue.id) return queue;
  return { ...queue, order: insert(queue.order), original: insert(queue.original) };
}
