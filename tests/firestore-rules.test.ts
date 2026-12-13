import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const rulesText = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8'));
const config = JSON.parse(fs.readFileSync(path.join(root, 'firebase-applet-config.json'), 'utf8'));

test('firebase-applet-config targets requested project and named database', () => {
  assert.ok(typeof config.projectId === 'string' && config.projectId.length > 0);
  assert.ok(config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)');
});

test('firebase-blueprint defines all active Firestore collections with required entities', () => {
  const paths = Object.keys(blueprint.firestore || {});
  assert.deepEqual(paths.sort(), [
    '/admins/{adminId}',
    '/users/{userId}',
    '/users/{userId}/matches/{matchId}',
    '/users/{userId}/questions/{questionId}',
    '/users/{userId}/roomConfigs/{roomId}',
  ]);
  for (const def of Object.values(blueprint.firestore) as Array<{ schema: { $ref: string } }>) {
    const entityName = def.schema.$ref.replace('#/entities/', '');
    assert.ok(blueprint.entities[entityName], `Missing entity ${entityName}`);
  }
});

test('firestore.rules enforces Eight Pillars and Dirty Dozen defenses', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /duoitanlalabautroi@gmail\.com/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /function parentUserExists\(userId\)/);
  assert.match(rulesText, /isValidUser\(incoming\(\), userId\)/);
  assert.match(rulesText, /isValidQuestion\(incoming\(\), userId, questionId\)/);
  assert.match(rulesText, /isValidRoomConfig\(incoming\(\), userId, roomId\)/);
  assert.match(rulesText, /isValidMatchRecord\(incoming\(\), userId, matchId\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesText, /existing\(\)\.status != 'finished'/);
  assert.doesNotMatch(rulesText, /allow\s+(read|list|write)\s*:\s*if\s+true\b/);
  assert.doesNotMatch(rulesText, /allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);
});
