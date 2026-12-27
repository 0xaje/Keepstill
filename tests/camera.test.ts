import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
import { startSensing, stopSensing } from '../src/main/camera.ts';

const mocks = vi.hoisted(() => ({
  fork: vi.fn(), read: vi.fn(), send: vi.fn(),
}));
vi.mock('electron', () => ({ utilityProcess: { fork: mocks.fork } }));
vi.mock('../src/main/main.ts', () => ({ win: { webContents: { send: mocks.send } } }));
vi.mock('../src/main/keyStore.ts', () => ({ readKey: mocks.read }));
vi.mock('../src/main/recording.ts', () => ({ record: null, openRecord: vi.fn() }));

function child() {
  return Object.assign(new EventEmitter(), { kill: vi.fn(), postMessage: vi.fn() });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue('simulated');
});

it.each(['stop', 'sleep'] as const)('cancels pending startup on %s', async reason => {
  const start = startSensing();
  stopSensing(reason);
  await start;
  expect(mocks.fork).not.toHaveBeenCalled();
  expect(mocks.send).toHaveBeenLastCalledWith('ks:state', expect.objectContaining({ state: 'stopped', reason }));
});

it('ignores a stale key read after a new request', async () => {
  const current = child();
  mocks.fork.mockReturnValue(current);
  const old = startSensing();
  stopSensing();
  await Promise.all([old, startSensing()]);
  expect(mocks.fork).toHaveBeenCalledTimes(1);
  stopSensing();
  current.emit('exit', 0);
});

it('queues a quick Continue until exit and ignores late signals', async () => {
  const first = child(), second = child();
  mocks.fork.mockReturnValueOnce(first).mockReturnValueOnce(second);
  await startSensing();
  stopSensing();
  first.emit('message', { k: 'ready' });
  expect(first.postMessage).not.toHaveBeenCalled();
  await startSensing();
  expect(mocks.fork).toHaveBeenCalledTimes(1);
  first.emit('exit', 0);
  await Promise.resolve();
  expect(mocks.fork).toHaveBeenCalledTimes(2);
  stopSensing();
  second.emit('exit', 0);
});

it('a lock cancels a queued Continue', async () => {
  const first = child();
  mocks.fork.mockReturnValue(first);
  await startSensing();
  stopSensing();
  await startSensing();
  stopSensing('sleep');
  first.emit('exit', 0);
  await Promise.resolve();
  expect(mocks.fork).toHaveBeenCalledTimes(1);
});

it('reports a failed launch and allows retry', async () => {
  mocks.fork.mockImplementationOnce(() => { throw new Error('simulated launch failure'); });
  await startSensing();
  expect(mocks.send).toHaveBeenLastCalledWith('ks:state', { state: 'stopped', reason: 'crash' });
  const second = child();
  mocks.fork.mockReturnValue(second);
  await startSensing();
  expect(mocks.fork).toHaveBeenCalledTimes(2);
  stopSensing();
  second.emit('exit', 0);
});

it('shuts down the camera on an SDK error even without a renderer response', async () => {
  const sdk = child();
  mocks.fork.mockReturnValue(sdk);
  await startSensing();
  sdk.emit('message', { k: 'error', code: 4, message: '', retryable: false });
  expect(sdk.kill).toHaveBeenCalledTimes(1);
  sdk.emit('exit', 0);
  expect(mocks.send).toHaveBeenLastCalledWith('ks:state', expect.objectContaining({ reason: 'stop' }));
});
