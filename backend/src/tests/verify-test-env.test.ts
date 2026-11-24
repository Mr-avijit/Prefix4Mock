import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { validatePhase21DatabaseSafety, assertPhase21DatabaseSafety } from '../config/phase21-database-guard';

const envFilePath = path.resolve(__dirname, '../../.env.phase21.test');

if (!fs.existsSync(envFilePath)) {
  console.error('[FAIL] .env.phase21.test does not exist!');
  process.exit(1);
}

const envContent = fs.readFileSync(envFilePath, 'utf8');
const testEnv = dotenv.parse(envContent);

const result = validatePhase21DatabaseSafety(testEnv.TEST_DATABASE_URL, testEnv);

console.log('--- TEST_DATABASE_URL Guard Verification ---');
console.log('isSafe:        ', result.isSafe);
console.log('host:          ', result.host);
console.log('port:          ', result.port);
console.log('databaseName:  ', result.databaseName);

if (!result.isSafe) {
  console.error('[FAIL] Test database URL rejected: ' + result.rejectionReason);
  process.exit(1);
}

try {
  assertPhase21DatabaseSafety(testEnv.TEST_DATABASE_URL, testEnv);
  console.log('[PASS] assertPhase21DatabaseSafety succeeded without throwing.');
} catch (err: any) {
  console.error('[FAIL] Assertion threw: ' + err.message);
  process.exit(1);
}

console.log('[SUCCESS] backend/.env.phase21.test is 100% compliant with Phase 21 Database Safety Guard!');
