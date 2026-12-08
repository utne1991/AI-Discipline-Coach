import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_METRONOME_BPM,
  METRONOME_MAX_BPM,
  METRONOME_MIN_BPM,
  bpmToIntervalMs,
  calculateBpmFromTaps,
  clampMetronomeBpm,
  estimateMaxHeartRate,
  evaluateHeartRateZone,
  sendSmartwatchWristReminder,
} from '../src/lib/focusWorkoutTools.ts';

test('clampMetronomeBpm and bpmToIntervalMs enforce valid tempo bounds', () => {
  assert.equal(clampMetronomeBpm(10), METRONOME_MIN_BPM);
  assert.equal(clampMetronomeBpm(300), METRONOME_MAX_BPM);
  assert.equal(clampMetronomeBpm(Number.NaN), DEFAULT_METRONOME_BPM);
  assert.equal(clampMetronomeBpm(75.4), 75);

  assert.equal(bpmToIntervalMs(60), 1000);
  assert.equal(bpmToIntervalMs(120), 500);
});

test('calculateBpmFromTaps computes accurate BPM using median interval and ignores stale gaps', () => {
  assert.equal(calculateBpmFromTaps([]), null);
  assert.equal(calculateBpmFromTaps([1000]), null);

  // 750ms apart => 80 BPM
  assert.equal(calculateBpmFromTaps([1000, 1750, 2500, 3250]), 80);

  // Includes a stale 10s gap followed by steady 500ms taps => 120 BPM
  assert.equal(calculateBpmFromTaps([1000, 11000, 11500, 12000, 12500]), 120);
});

test('evaluateHeartRateZone computes age-based zones and stricter cautious-mode safety threshold', () => {
  assert.equal(estimateMaxHeartRate(40), 180);

  // Age 40 => HRmax 180. Cautious cap = 75% (135 BPM). Standard cap = 90% (162 BPM).
  const cautiousExceeded = evaluateHeartRateZone(142, 40, true);
  assert.equal(cautiousExceeded.safeUpperBpm, 135);
  assert.equal(cautiousExceeded.isAboveSafeThreshold, true);
  assert.equal(cautiousExceeded.zone, 3);

  const standardSafe = evaluateHeartRateZone(142, 40, false);
  assert.equal(standardSafe.safeUpperBpm, 162);
  assert.equal(standardSafe.isAboveSafeThreshold, false);

  const zone5Alert = evaluateHeartRateZone(170, 40, false);
  assert.equal(zone5Alert.zone, 5);
  assert.equal(zone5Alert.isAboveSafeThreshold, true);
});

test('sendSmartwatchWristReminder degrades gracefully when Notification API is unavailable', () => {
  const result = sendSmartwatchWristReminder({
    title: 'Test Wrist Alert',
    body: 'Body text',
    tag: 'test-tag',
  });
  assert.equal(result.delivered, false);
  assert.ok(result.reason && result.reason.length > 0);
});
