const DISALLOWED_FIELD_PATTERN = /^(text|answer|choice|prediction|note|message|content|name|display_name|prompt|email|phone)$/i;

class PrivacyTelemetry {
  constructor(maxBufferSize = 100) {
    this.buffer = [];
    this.maxBufferSize = maxBufferSize;
    this.listeners = new Set();
  }

  sanitizePayload(payload) {
    if (!payload || typeof payload !== 'object') {
      return {};
    }

    const safe = {};
    for (const [key, val] of Object.entries(payload)) {
      if (DISALLOWED_FIELD_PATTERN.test(key)) {
        continue;
      }

      if (typeof val === 'string' && val.length > 50) {

        continue;
      }

      if (typeof val === 'object' && val !== null) {

        safe[key] = this.sanitizePayload(val);
      } else {
        safe[key] = val;
      }
    }
    return safe;
  }

  logEvent(eventType, rawPayload = {}) {
    if (!eventType || typeof eventType !== 'string') return null;

    const sanitized = this.sanitizePayload(rawPayload);
    const entry = {
      event: eventType,
      data: sanitized,
      timestamp: Date.now()
    };

    this.buffer.push(entry);
    if (this.buffer.length > this.maxBufferSize) {
      this.buffer.shift();
    }

    for (const listener of this.listeners) {
      try {
        listener(entry);
      } catch (err) {
        console.error('[Telemetry] Listener error:', err);
      }
    }

    return entry;
  }

  getLog() {
    return [...this.buffer];
  }

  clear() {
    this.buffer = [];
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const telemetry = new PrivacyTelemetry();
