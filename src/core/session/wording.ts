// SDK validation codes in plain words (spec section 9). Values from
// @smartspectra/node-sdk 3.5.0 js/index.d.ts (ValidationCode). Shared by stage 0 and the app.

export const VALIDATION_NAMES: Record<number, string> = {
  0: 'ok',
  1: 'no_face',
  2: 'multiple_faces',
  3: 'face_not_centred',
  4: 'face_size_out_of_range',
  5: 'too_dark',
  6: 'too_bright',
  7: 'chest_not_visible',
  10: 'camera_tuning',
  11: 'frame_rate_too_low',
  12: 'excessive_motion',
  13: 'face_too_close',
  14: 'face_too_far',
  15: 'face_too_high',
  16: 'face_too_low',
  17: 'face_not_forward',
};

const WORDS: Record<number, string> = {
  0: 'Seeing you.',
  1: 'Move so I can see your face.',
  2: 'Only one person in view, please.',
  3: 'Shift slightly to the middle.',
  4: 'Move back a little, or come a little closer.',
  5: 'Add a light in front of you.',
  6: 'Reduce the light.',
  7: 'Tilt the camera so I can see your chest.',
  10: 'One moment. The camera is adjusting.',
  11: 'The camera is slow. Add light or close other apps.',
  // Not an error during a scan (spec section 9). Shown here only so stage 0 can see it.
  12: 'Movement noticed.',
  13: 'Move back a little.',
  14: 'Come a little closer.',
  15: 'Shift slightly to the middle.',
  16: 'Shift slightly to the middle.',
  // Not in the spec's table. Wording is a proposal for review.
  17: 'Face the camera.',
};

export function plainWords(code: number): string {
  return WORDS[code] ?? `Unknown camera status (${code}).`;
}

export function validationName(code: number): string {
  return VALIDATION_NAMES[code] ?? `unknown_${code}`;
}

/** SDK error codes in plain words (spec section 17). Values from SmartSpectraErrorCode in SDK 3.5.0. */
const ERROR_WORDS: Record<number, string> = {
  2: 'That Presage key was not accepted. Check it in Settings.',
  4: 'Your Presage credits have run out. The demo still works.',
  5: 'Presage needs a connection to begin.',
  6: 'Presage could not be reached. Try again in a moment.',
  7: 'Another app is using the camera. Close it and retry.',
  13: 'This Presage key is not allowed one of the signals Keepstill needs.',
  14: 'The camera is slow. Add light or close other apps.',
};

export function errorWords(code: number): string {
  return ERROR_WORDS[code] ?? 'Something went wrong with the camera reading. Try again.';
}
