import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAppLocalStorage,
  deleteAllUserData,
  isDeleteConfirmationValid,
  type AccountDataDeletionDeps,
} from '../src/lib/accountDataDeletion.ts';

function memoryStorage(initial: Record<string, string>) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test('clearAppLocalStorage removes only this app\'s adc_ keys', () => {
  const storage = memoryStorage({
    adc_zero_server_local_vault_v1: '{"profile":{}}',
    adc_theme_mode: 'dark',
    adc_reminder_sent_uid1: '2026-12-14',
    other_app_key: 'keep',
  });
  const removed = clearAppLocalStorage(storage);
  assert.equal(removed, 3);
  assert.deepEqual(Array.from(storage.map.keys()), ['other_app_key']);
});

test('confirmation phrase accepts Vietnamese with or without accents and rejects anything else', () => {
  assert.equal(isDeleteConfirmationValid('XOA DU LIEU'), true);
  assert.equal(isDeleteConfirmationValid('  xóa   dữ liệu '), true);
  assert.equal(isDeleteConfirmationValid('XÓA DỮ LIỆU'), true);
  assert.equal(isDeleteConfirmationValid('xoa'), false);
  assert.equal(isDeleteConfirmationValid(''), false);
});

function buildDeps(overrides: Partial<AccountDataDeletionDeps> = {}) {
  const calls: string[] = [];
  const deps: AccountDataDeletionDeps = {
    driveAccessToken: 'drive-token',
    knownDriveRootFolderId: 'root-known',
    listDriveRootFolderIds: async () => {
      calls.push('drive:list');
      return ['root-known', 'root-duplicate'];
    },
    deleteDriveFile: async (_token, id) => {
      calls.push(`drive:delete:${id}`);
    },
    firestore: {
      listSquadMembershipIds: async () => {
        calls.push('squads:list');
        return ['ABC123', 'XYZ789'];
      },
      leaveSquad: async (id) => {
        calls.push(`squads:leave:${id}`);
      },
      deleteUserDocuments: async () => {
        calls.push('firestore:delete');
        return 3;
      },
    },
    clearDeviceData: () => {
      calls.push('device:clear');
      return 5;
    },
    ...overrides,
  };
  return { deps, calls };
}

test('deleteAllUserData erases Drive, squads, Firestore and device data in order', async () => {
  const { deps, calls } = buildDeps();
  const report = await deleteAllUserData(deps);
  assert.equal(report.ok, true);
  assert.deepEqual(
    report.steps.map((s) => [s.id, s.status]),
    [
      ['drive', 'done'],
      ['squads', 'done'],
      ['firestore', 'done'],
      ['device', 'done'],
    ]
  );
  assert.deepEqual(calls, [
    'drive:list',
    'drive:delete:root-known',
    'drive:delete:root-duplicate',
    'squads:list',
    'squads:leave:ABC123',
    'squads:leave:XYZ789',
    'firestore:delete',
    'device:clear',
  ]);
});

test('device-only users (no Drive token, not signed in) still get their device data cleared', async () => {
  const { deps, calls } = buildDeps({ driveAccessToken: null, firestore: null });
  const report = await deleteAllUserData(deps);
  assert.equal(report.ok, true);
  assert.deepEqual(
    report.steps.map((s) => [s.id, s.status]),
    [
      ['drive', 'skipped'],
      ['squads', 'skipped'],
      ['firestore', 'skipped'],
      ['device', 'done'],
    ]
  );
  assert.deepEqual(calls, ['device:clear']);
});

test('a failing step is reported honestly and the remaining steps still run', async () => {
  const { deps, calls } = buildDeps({
    deleteDriveFile: async () => {
      throw new Error('Phiên kết nối Google Drive đã hết hạn.');
    },
  });
  deps.firestore!.leaveSquad = async (id) => {
    calls.push(`squads:leave:${id}`);
    if (id === 'XYZ789') throw new Error('permission-denied');
  };
  const report = await deleteAllUserData(deps);
  assert.equal(report.ok, false);
  const byId = Object.fromEntries(report.steps.map((s) => [s.id, s]));
  assert.equal(byId.drive.status, 'failed');
  assert.match(byId.drive.detail, /hết hạn/);
  assert.equal(byId.squads.status, 'failed');
  assert.match(byId.squads.detail, /1\/2/);
  assert.equal(byId.firestore.status, 'done');
  assert.equal(byId.device.status, 'done');
  assert.ok(calls.includes('device:clear'));
});
