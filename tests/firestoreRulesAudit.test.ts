import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces global default-deny, email-verified ownership, and strict cross-account isolation', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');

  // 1. Global default-deny safety net
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // 2. Email-verified owner guard
  assert.match(rules, /request\.auth != null && request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isOwner\(userId\)\s*\{\s*return isSignedIn\(\) && request\.auth\.uid == userId;/);

  // 3. Every user-scoped resource path exists and requires isOwner(userId)
  const requiredMatches = [
    'match /users/{userId}',
    'match /appData/profile',
    'match /appData/goal',
    'match /appData/consent',
    'match /appData/smartwatch',
    'match /plans/{planId}',
    'match /dailyGoals/{dateKey}',
  ];
  for (const matcher of requiredMatches) {
    assert.ok(rules.includes(matcher), `Missing Firestore rule block: ${matcher}`);
  }

  // 4. Consent document validation enforces strict schema & immutable ownership
  assert.ok(rules.includes('function isValidAiConsentRecord(data, userId)'));
  assert.ok(rules.includes("'aiHealthDataConsent'"));
  assert.ok(rules.includes("'guardianConsentConfirmed'"));
  assert.ok(rules.includes("'medicalClearanceAcknowledged'"));
  assert.ok(rules.includes('function isUpdateAiConsentAction()'));

  // 5. Secure list queries on plans and dailyGoals strictly enforce existing().uid == request.auth.uid
  const secureListMatches =
    rules.match(/allow list:\s*if\s+isOwner\(userId\)\s*&&\s*existing\(\)\.uid == request\.auth\.uid;/g) ??
    [];
  assert.ok(
    secureListMatches.length >= 2,
    'Both plans and dailyGoals list rules must enforce owner-scoped existing().uid == request.auth.uid'
  );

  // 6. No unrestricted allow true; deletes are owner-only (self-service erasure) or denied
  assert.equal(/allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true\b/.test(rules), false);
  const deleteRules = rules.match(/allow delete:[^;]*;/g) ?? [];
  assert.ok(deleteRules.length >= 9, 'Every collection must declare an explicit delete rule');
  for (const rule of deleteRules) {
    assert.ok(
      /if\s+false;/.test(rule) || /isOwner\(userId\)/.test(rule) || /isSignedIn\(\)/.test(rule),
      `Delete rule must be owner-scoped or denied: ${rule}`
    );
  }
  const ownerErasureMatches =
    rules.match(/allow delete:\s*if\s+isOwner\(userId\)\s*&&\s*isValidId\(userId\)/g) ?? [];
  assert.ok(
    ownerErasureMatches.length >= 7,
    'User root, appData/*, plans and dailyGoals must let the verified owner erase their own data'
  );
  // Shared squad documents and nudges stay non-deletable by clients
  const usersBlock = rules.slice(rules.indexOf('match /users/{userId}'), rules.indexOf('match /squads/{squadId}'));
  assert.equal(/allow delete:\s*if\s+false;/.test(usersBlock), false, 'No user-owned path may block self-erasure');
  const squadsBlock = rules.slice(rules.indexOf('match /squads/{squadId}'));
  assert.ok((squadsBlock.match(/allow delete:\s*if\s+false;/g) ?? []).length >= 2);

  // 7. Server timestamp enforcement on create/update
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rules.includes('incoming().uid == existing().uid'));

  // 8. Sprint 02 optional field validators (multi-sport, measurable goal, schedule preferences, strategyV2, versioning)
  assert.ok(rules.includes('function isValidSportsList(sports)'));
  assert.ok(rules.includes('function isValidMeasurableGoal(goal)'));
  assert.ok(rules.includes('function isValidSchedulePreferences(pref)'));
  assert.ok(rules.includes('function isValidStrategyV2(strategy)'));
  assert.ok(rules.includes("'versionNumber'"));
  assert.ok(rules.includes("'strategyV2'"));
});

test('firebase-blueprint.json stays synchronized with firestore.rules entities and paths', () => {
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
    entities: Record<string, { properties?: Record<string, unknown> }>;
    firestore: Record<string, unknown>;
  };

  assert.ok(blueprint.entities.UserProfile);
  assert.ok(blueprint.entities.FitnessProfile);
  assert.ok(blueprint.entities.FitnessGoal);
  assert.ok(blueprint.entities.AiConsentRecord);
  assert.ok(blueprint.entities.SmartwatchConnection);
  assert.ok(blueprint.entities.WorkoutPlan);
  assert.ok(blueprint.entities.DailyGoal);

  // Sprint 02 optional fields present in blueprint
  assert.ok(blueprint.entities.FitnessGoal.properties?.sports);
  assert.ok(blueprint.entities.FitnessGoal.properties?.measurableGoal);
  assert.ok(blueprint.entities.FitnessGoal.properties?.schedulePreferences);
  assert.ok(blueprint.entities.WorkoutPlan.properties?.sports);
  assert.ok(blueprint.entities.WorkoutPlan.properties?.versionNumber);
  assert.ok(blueprint.entities.WorkoutPlan.properties?.parentPlanId);
  assert.ok(blueprint.entities.WorkoutPlan.properties?.revisionReason);
  assert.ok(blueprint.entities.WorkoutPlan.properties?.strategyV2);

  assert.ok(blueprint.firestore['/users/{userId}']);
  assert.ok(blueprint.firestore['/users/{userId}/appData/profile']);
  assert.ok(blueprint.firestore['/users/{userId}/appData/goal']);
  assert.ok(blueprint.firestore['/users/{userId}/appData/consent']);
  assert.ok(blueprint.firestore['/users/{userId}/appData/smartwatch']);
  assert.ok(blueprint.firestore['/users/{userId}/plans/{planId}']);
  assert.ok(blueprint.firestore['/users/{userId}/dailyGoals/{dateKey}']);
  assert.ok(blueprint.firestore['/users/{userId}/squadMemberships/{squadId}']);
  assert.ok(blueprint.firestore['/squads/{squadId}']);
  assert.ok(blueprint.firestore['/squads/{squadId}/members/{memberUid}']);
  assert.ok(blueprint.firestore['/squads/{squadId}/nudges/{nudgeId}']);
});

test('Buddy Squad Firestore list queries include where() filters matching security rules', () => {
  const storeSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/buddySquadStore.ts'),
    'utf8'
  );
  assert.match(
    storeSource,
    /collection\(db,\s*'users',\s*uid,\s*'squadMemberships'\),\s*where\('uid',\s*'==',\s*uid\)/
  );
  assert.match(
    storeSource,
    /collection\(db,\s*'squads',\s*code,\s*'members'\),\s*where\('squadId',\s*'==',\s*code\)/
  );
  assert.match(
    storeSource,
    /collection\(db,\s*'squads',\s*code,\s*'nudges'\),\s*where\('squadId',\s*'==',\s*code\)/
  );
});

