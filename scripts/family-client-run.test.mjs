import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { awaitDriverReport, validateRunOptions } from './family-client-run.mjs';

const options = {
  platform: 'ios',
  device: 'A4643D56-C12B-4181-9E15-E7A08DA42C47',
  timeoutMs: 180000,
  command: 'maestro',
  args: ['--device', 'A4643D56-C12B-4181-9E15-E7A08DA42C47', 'test', 'family-client.yaml'],
};
test('family client runner binds only owned native devices and bounded driver duration', () => {
  assert.doesNotThrow(() => validateRunOptions(options));
  assert.doesNotThrow(() => validateRunOptions({ ...options, platform: 'android', device: 'emulator-5558', args: ['--device', 'emulator-5558', 'test', 'family-client.yaml'] }));
  assert.throws(() => validateRunOptions({ ...options, args: ['--device', 'E2B8BB4F-96E5-4593-8E2C-DF70A14B9A59', 'test', 'family-client.yaml'] }));
  for (const delta of [{ device: 'E2B8BB4F-96E5-4593-8E2C-DF70A14B9A59' }, { platform: 'windows' }, { timeoutMs: 0 }, { timeoutMs: 600001 }, { command: '' }]) {
    assert.throws(() => validateRunOptions({ ...options, ...delta }));
  }
});

test('native requires both the accepted report and successful full Maestro flow', async () => {
  const reports = new EventEmitter();
  const driver = new EventEmitter();
  const result = awaitDriverReport(reports, driver, 1000, 'ios');
  const report = { platform: 'ios', ok: true };
  reports.emit('report-retained', report);
  driver.emit('close', 0);
  assert.equal(await result, report);
  assert.equal(reports.listenerCount('report-retained') + driver.listenerCount('close') + driver.listenerCount('error'), 0);
});

test('desktop finishes against a retained successful report before terminating its shell', async () => {
  const reports = new EventEmitter();
  const driver = new EventEmitter();
  const result = awaitDriverReport(reports, driver, 1000, 'macos');
  const report = { platform: 'macos', ok: true };
  reports.emit('report-retained', report);
  assert.equal(await result, report);
});

test('driver failure, absent report, wrong target and failed report are refused', async () => {
  for (const emit of [
    (_reports, driver) => driver.emit('close', 1),
    (_reports, driver) => driver.emit('close', 0),
    (reports) => reports.emit('report-retained', { platform: 'android', ok: true }),
    (reports) => reports.emit('report-retained', { platform: 'ios', ok: false }),
    (_reports, driver) => driver.emit('error', new Error('not a product failure')),
  ]) {
    const reports = new EventEmitter();
    const driver = new EventEmitter();
    const result = awaitDriverReport(reports, driver, 1000, 'ios');
    emit(reports, driver);
    await assert.rejects(result, /driver-/);
    assert.equal(reports.listenerCount('report-retained') + driver.listenerCount('close') + driver.listenerCount('error'), 0);
  }
});

test('a bounded wait removes native operation listeners', async () => {
  const reports = new EventEmitter();
  const driver = new EventEmitter();
  await assert.rejects(awaitDriverReport(reports, driver, 5, 'ios'), /driver-deadline/);
  assert.equal(reports.listenerCount('report-retained') + driver.listenerCount('close') + driver.listenerCount('error'), 0);
});
