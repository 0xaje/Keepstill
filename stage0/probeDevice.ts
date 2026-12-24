import { SmartSpectraSDK, SmartSpectraErrorCode } from './probeSdk.ts';
import { apiKey, scrub } from './probeArgs.ts';
import { requested, write, nowUs } from './probeFile.ts';
import { live, onMetrics } from './probeMetrics.ts';
import { stopEverything } from './probeStop.ts';

// ---------- SDK -------------------------------------------------------------------

export const sdk = new SmartSpectraSDK({
  apiKey,
  enableTelemetry: false,
  requestedMetrics: requested.map((r) => r.code),
});

sdk.on('metrics', (buf, ts) => {
  try { onMetrics(buf, ts); } catch (e) { console.error('Could not read a metrics packet:', scrub(String(e))); }
});
sdk.on('validationStatus', (code, ts, hint) => {
  live.lastCode = code;
  live.lastHint = scrub(hint ?? '');
  write({ k: 'val', t: ts, rx: nowUs(), code, hint: live.lastHint });
});
sdk.on('processingStatus', (status) => {
  live.status = status;
  write({ k: 'status', rx: nowUs(), status });
});
sdk.on('error', (code, message, retryable) => {
  const msg = scrub(message ?? '');
  write({ k: 'err', rx: nowUs(), code, message: msg, retryable });
  console.error(`\nSDK error ${code}: ${explainError(code, msg)}`);
  if (!retryable) void stopEverything('sdk_error');
});

export function explainError(code: number, msg: string): string {
  switch (code) {
    case SmartSpectraErrorCode.kAuthenticationFailed: return 'That key was not accepted. Check it in .env.';
    case SmartSpectraErrorCode.kCreditExhausted: return 'Your Presage credits have run out.';
    case SmartSpectraErrorCode.kNetworkError: return 'Presage needs a connection to begin.';
    case SmartSpectraErrorCode.kInputUnavailable: return 'Another app may be using the camera. Close it and retry.';
    case SmartSpectraErrorCode.kMetricNotAuthorized: return 'This key is not allowed one of the requested metrics.';
    default: return msg;
  }
}
