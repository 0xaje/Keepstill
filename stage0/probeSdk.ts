import { createRequire } from 'node:module';

// The SDK is CommonJS; load it the CommonJS way.
const require = createRequire(import.meta.url);
const SDK = require('@smartspectra/node-sdk') as typeof import('@smartspectra/node-sdk');
export const Messages = require('@smartspectra/node-sdk/messages') as typeof import('@smartspectra/node-sdk/messages');
export const SmartSpectraSDK = SDK.SmartSpectraSDK;
export const CameraSelection = SDK.CameraSelection;
export const MetricType = SDK.MetricType;
export const SmartSpectraErrorCode = SDK.SmartSpectraErrorCode;
export const ProcessingStatus = SDK.ProcessingStatus;
