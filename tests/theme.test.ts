import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getChartPalette,
  getThemeColorMeta,
  parseThemeMode,
  resolveThemeMode,
} from '../src/lib/theme.ts';

test('parseThemeMode validates light/dark/system and defaults safely to system', () => {
  assert.equal(parseThemeMode('light'), 'light');
  assert.equal(parseThemeMode('dark'), 'dark');
  assert.equal(parseThemeMode('system'), 'system');
  assert.equal(parseThemeMode('invalid'), 'system');
  assert.equal(parseThemeMode(null), 'system');
});

test('resolveThemeMode honors explicit override and falls back to OS preference in system mode', () => {
  assert.equal(resolveThemeMode('light', true), 'light');
  assert.equal(resolveThemeMode('dark', false), 'dark');
  assert.equal(resolveThemeMode('system', true), 'dark');
  assert.equal(resolveThemeMode('system', false), 'light');
});

test('getThemeColorMeta and getChartPalette return distinct high-contrast Light and Dark tokens', () => {
  assert.equal(getThemeColorMeta('light'), '#F6F7F8');
  assert.equal(getThemeColorMeta('dark'), '#0B1117');

  const lightPalette = getChartPalette('light');
  const darkPalette = getChartPalette('dark');
  assert.notEqual(lightPalette.gridStroke, darkPalette.gridStroke);
  assert.notEqual(lightPalette.barPrimary, darkPalette.barPrimary);
  assert.notEqual(lightPalette.axisTick, darkPalette.axisTick);
});
