export const DEFAULT_FEATURE_FLAGS = Object.freeze({
  HOW_WELL_DO_YOU_KNOW_ME: true,
  SAME_PAGE: true,
  DATE_NIGHT_ROULETTE: true,
  DAILY_CONNECTION: true,
  SECRET_SIDE_QUESTS: true,
  DECODE_MY_MOOD: true,
  OUR_STORY: true,
  DATA_EXPORT: true,
  GENTLE_REMINDERS: true,
  PASS_THE_PHONE_FALLBACK: true
});

export class FeatureFlagManager {
  constructor(initialFlags = {}) {
    this.flags = { ...DEFAULT_FEATURE_FLAGS, ...initialFlags };
    this.listeners = new Set();
  }

  isEnabled(flagKey) {
    if (!(flagKey in this.flags)) {
      console.warn(`[FeatureFlags] Unknown flag: "${flagKey}". Defaulting to false.`);
      return false;
    }
    return !!this.flags[flagKey];
  }

  setFlag(flagKey, value) {
    this.flags[flagKey] = !!value;
    this.notify();
  }

  setFlags(flagMap) {
    Object.assign(this.flags, flagMap);
    this.notify();
  }

  getAll() {
    return { ...this.flags };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.getAll());
      } catch (e) {
        console.error('[FeatureFlags] Listener error:', e);
      }
    }
  }

  reset() {
    this.flags = { ...DEFAULT_FEATURE_FLAGS };
    this.notify();
  }
}

export const featureFlags = new FeatureFlagManager();
