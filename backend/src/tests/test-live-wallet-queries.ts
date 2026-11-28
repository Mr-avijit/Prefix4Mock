import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { WalletService } from '../services/wallet.service';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
}

async function runLiveTests() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  console.log('--- 1. _MIGRATIONS SCHEMA & 0055 RECORD ---');
  const migCols = await client.query(`
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = '_migrations'
    ORDER BY ordinal_position;
  `);
  console.table(migCols.rows);

  const migRows = await client.query(`
    SELECT *
    FROM public._migrations
    WHERE name LIKE '%0055%'
  `);
  console.log('0055 entry in _migrations:');
  console.table(migRows.rows);

  await client.end();

  console.log('\n--- 2. PRISMA CLIENT LIVE QUERIES ---');
  const prisma = new PrismaClient();
  try {
    const wallets = await prisma.user_wallets.findMany({ take: 5 });
    console.log('✓ prisma.user_wallets.findMany() succeeded. Count:', wallets.length);

    const txs = await prisma.wallet_transactions.findMany({ take: 5 });
    console.log('✓ prisma.wallet_transactions.findMany() succeeded. Count:', txs.length);

    const auditLogs = await prisma.wallet_audit_logs.findMany({ take: 5 });
    console.log('✓ prisma.wallet_audit_logs.findMany() succeeded. Count:', auditLogs.length);

    console.log('\n--- 3. VERIFY WALLET SERVICE LOGIC (READ-ONLY) ---');
    const testUserId = '00000000-0000-0000-0000-000000000000';
    const wallet = await WalletService.getWalletByUserId(testUserId);
    console.log('✓ WalletService.getWalletByUserId(testUserId) succeeded (expected null):', wallet);

    const policy = await WalletService.getFinancialPolicy();
    console.log('✓ WalletService.getFinancialPolicy() succeeded:', {
      version: policy.version,
      is_reward_system_active: policy.is_reward_system_active,
      fixed_reward_per_premium_paise: policy.fixed_reward_per_premium_paise,
    });

  } finally {
    await prisma.$disconnect();
  }
}

runLiveTests().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
