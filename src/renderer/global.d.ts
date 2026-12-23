import type { KeepstillBridge } from '../shared/messages.ts';

declare global {
  interface Window {
    keepstill: KeepstillBridge;
  }
}

export {};
