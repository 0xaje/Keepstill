import { appendAttempt } from './attempts.ts';
import { useCallback } from 'react';
import { GRID } from '../core/picture/objects.ts';
import { markMoments } from '../core/session/rehearsal.ts';
import { picturePng } from './pictures.ts';
import { Rehearsal } from './rehearsal.ts';
import { BodyRehearsal } from './bodyRehearsal.ts';
import { BODY_LIMITS, linesPerHold, markBodyMoments } from '../core/session/body.ts';
import { analyse, pictureLabel } from './results.tsx';
import { DemoRun } from './demoRun.ts';
import { type PracticeState } from './practiceState.tsx';

export function useResults(state: PracticeState) {
  const { setLimitNote, setScreen, setAttempts, pictures, voice, rehearsal, settings } = state;

  const finished = useCallback(async () => {
    const r = rehearsal.current;
    void window.keepstill.stop();
    setLimitNote(r instanceof BodyRehearsal && r.limitReached);
    if (!r || r.results.length === 0) { setScreen('home'); return; }
    setScreen('working');
    const scale = await pictures.scale(r.object);
    const head = r instanceof Rehearsal ? r : null;
    const body = r instanceof BodyRehearsal ? r : null;
    const demo = r instanceof DemoRun ? r : null;
    const limits = head?.limits ?? demo?.limits ?? { shiftLimitMm: 0.5, tiltLimitDeg: 0.3 };
    const parts = await analyse(pictures, r.object, r.results,
      (res) => (body ? markBodyMoments(res, linesPerHold(body.plan)) : markMoments(res, limits)));
    if (rehearsal.current !== r) return;
    // Test switch only (main drops it otherwise): what the results show, for the hand check.
    const used: { shiftLimitMm: number; tiltLimitDeg: number; stretchLimit?: number } = body ? BODY_LIMITS : limits;
    parts.forEach((p, part) => window.keepstill.note({
      k: 'result', body: !!body, part, lineSeconds: p.result.lineSeconds, waitingMs: p.result.waitingMs, scanningMs: p.result.scanningMs,
      shiftLimitMm: used.shiftLimitMm, tiltLimitDeg: used.tiltLimitDeg, stretchLimit: used.stretchLimit ?? -1,
      poses: p.result.poses.flatMap((q) => [q.dxMm, q.dyMm, q.tiltDeg, q.stretch]),
      moments: p.moments.flatMap((m) => [m.startLine, m.endLine, m.atSeconds, m.sizeMm, m.tiltDeg]),
      order: p.order,
    }));
    setAttempts((prev) => appendAttempt(prev, {
      number: 1, object: r.object, kind: r.kind, scale, parts,
      partSeconds: head?.plan.partSeconds ?? demo?.partSeconds ?? 0,
      demo: !!demo, limitReached: body?.limitReached,
      pattern: body?.pattern,
      perHold: body ? linesPerHold(body.plan) : GRID,
      holdSeconds: body?.holdSeconds ?? 0,
    }));
    rehearsal.current = null;
    voice.say(demo ? 'Here is the demo picture.' : 'Here is your picture.');
    setScreen('reveal');
    // Contact sheet (spec feature 17): only when the person turned it on in Settings.
    if (settings.keepPictures) {
      const attempt = { number: 0, object: r.object, kind: r.kind, scale, parts, partSeconds: 0, perHold: GRID, holdSeconds: 0, demo: !!demo };
      for (const p of parts) {
        const png = await picturePng(p.picture, scale, pictureLabel(attempt, p));
        await window.keepstill.keepPicture({ object: r.object, kind: r.kind, moments: p.moments.length, demo: !!demo }, png);
      }
    }
  }, [pictures, voice, settings.keepPictures]);

  return { finished };
}
