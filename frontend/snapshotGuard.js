export function guardSnapshot(target, property) {
  let current = target[property];
  const retired = new Set();
  Object.defineProperty(target, property, {
    configurable: true,
    get: () => current,
    set: next => {
      const record = value => value?.round || value?.session || value;
      const a = record(current), b = record(next);
      const id = value => value?.matchId || value?.roundId || value?.sessionId || value?.roomId || value?.id;
      if (b && retired.has(id(b))) return;
      if (a && b && id(a) && id(a) === id(b)) {
        const oldVersion = a.version ?? a.revision ?? a.stateVersion, newVersion = b.version ?? b.revision ?? b.stateVersion;
        if (Number.isFinite(oldVersion) && Number.isFinite(newVersion) && newVersion < oldVersion) return;
      }
      if (a && b && id(a) && id(b) && id(a) !== id(b)) retired.add(id(a));
      current = next;
    }
  });
}
