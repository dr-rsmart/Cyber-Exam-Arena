export type TelemetryLevel = 'info' | 'warn' | 'error';

export interface TelemetryEvent {
  category: 'webgl' | 'storage' | 'runtime' | 'session';
  level: TelemetryLevel;
  message: string;
  context?: Record<string, unknown>;
  timestamp: number;
}

export type TelemetrySink = (event: TelemetryEvent) => void;

const sinks = new Set<TelemetrySink>();

export function registerTelemetrySink(sink: TelemetrySink): () => void {
  sinks.add(sink);
  return () => {
    sinks.delete(sink);
  };
}

export function reportTelemetry(
  category: TelemetryEvent['category'],
  level: TelemetryLevel,
  message: string,
  context?: Record<string, unknown>,
): void {
  const event: TelemetryEvent = {
    category,
    level,
    message,
    context,
    timestamp: Date.now(),
  };

  if (sinks.size > 0) {
    for (const sink of sinks) {
      try {
        sink(event);
      } catch {
        // Never allow a telemetry sink to break gameplay
      }
    }
    return;
  }

  if (typeof console !== 'undefined') {
    const prefix = `[CyberExams:${category}]`;
    if (level === 'error') {
      console.error(prefix, message, context ?? '');
    } else if (level === 'warn') {
      console.warn(prefix, message, context ?? '');
    }
  }
}
