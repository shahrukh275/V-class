#!/usr/bin/env node
/**
 * Issue, renew and revoke a teacher licence, and run the monthly billing round — the manual step
 * that keeps a school's classroom alive: `expiring` names who is close to the end, `invoice` writes the
 * CSV an office can open, `remind` writes the bilingual message.
 *
 * A licence is a teacher token in the gateway's routes file with a last valid day. The gateway
 * enforces it (403 `licence_expired`), so an unpaid classroom stops on its own and a payment is one
 * command. Nothing here talks to a payment provider: the operator takes the money, then runs this.
 *
 *   node scripts/issue-license.mjs issue  --name "Chattogram High School" --shard a --days 30
 *   node scripts/issue-license.mjs list
 *   node scripts/issue-license.mjs renew  --name "Chattogram High School" --days 30
 *   node scripts/issue-license.mjs revoke --name "Chattogram High School"
 *
 * `--routes` defaults to $VCLASS_ROUTES_FILE or deploy/vps/routes.json.
 */
import { randomBytes, createHash } from 'node:crypto';
import { readFile, writeFile, rename, chmod } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const command = args[0];
function flag(name, fallback) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--') ? args[index + 1] : fallback;
}
const routesPath = resolve(flag('routes', process.env.VCLASS_ROUTES_FILE ?? 'deploy/vps/routes.json'));

function today() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function after(days) {
  const day = today();
  day.setUTCDate(day.getUTCDate() + Number(days));
  return day.toISOString().slice(0, 10);
}

function daysLeft(iso) {
  const expires = new Date(`${iso}T00:00:00Z`);
  return Math.ceil((expires - today()) / 86_400_000);
}

async function readRoutes() {
  try {
    return JSON.parse(await readFile(routesPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`${routesPath} does not exist. Copy deploy/vps/routes.example.json first.`);
    }
    throw error;
  }
}

async function writeRoutes(cfg) {
  const temporary = `${routesPath}.tmp`;
  await writeFile(temporary, `${JSON.stringify(cfg, null, 2)}\n`, { mode: 0o600 });
  await rename(temporary, routesPath);
  await chmod(routesPath, 0o600);
}

function fingerprint(token) {
  return createHash('sha256').update(token).digest('hex').slice(0, 12);
}

function newToken() {
  return `vt_${randomBytes(24).toString('hex')}`;
}

function findLicence(cfg, { name, token }) {
  for (const [key, licence] of Object.entries(cfg.licences ?? {})) {
    if (token && key === token) return [key, licence];
    if (name && licence.name.toLowerCase() === name.toLowerCase()) return [key, licence];
  }
  return null;
}

function shards(cfg) {
  return (cfg.shards ?? []).map((shard) => shard.id);
}

function printReceipt(token, licence) {
  const left = daysLeft(licence.expiresAt);
  const state = left >= 0 ? `${left} দিন বাকি · ${left} day(s) left` : `শেষ হয়েছে · expired`;
  console.log('');
  console.log(`  শিক্ষক · teacher : ${licence.name}`);
  console.log(`  token            : ${token}`);
  console.log(`  valid until      : ${licence.expiresAt}  (${state})`);
  console.log(`  shard            : ${licence.shard}`);
  console.log('');
  console.log('  Give the teacher this address and token:');
  console.log(`    https://<your-domain>/  →  শিক্ষক · teacher  →  token: ${token}`);
  console.log('');
}

function requireShard(cfg, shard) {
  const known = shards(cfg);
  if (!known.includes(shard)) {
    throw new Error(`unknown shard "${shard}"; the routes file has: ${known.join(', ') || '(none)'}`);
  }
}

async function main() {
  if (!command || ['-h', '--help', 'help'].includes(command)) {
    console.log('usage: issue-license.mjs <issue|renew|revoke|list|expiring|invoice|remind> [--name X] [--token Y] [--shard a] [--days 30] [--within 7] [--routes path]');
    return command ? 0 : 2;
  }
  const cfg = await readRoutes();
  cfg.licences ??= {};

  if (command === 'list') {
    const rows = Object.entries(cfg.licences).sort((a, b) => a[1].name.localeCompare(b[1].name));
    if (!rows.length) {
      console.log('no licences yet');
      return 0;
    }
    for (const [token, licence] of rows) {
      const left = daysLeft(licence.expiresAt);
      const state = left < 0 ? `EXPIRED ${-left}d ago` : `${left}d left`;
      console.log(`${licence.name.padEnd(28)} ${licence.expiresAt}  ${state.padEnd(18)} shard ${licence.shard}  ${fingerprint(token)}`);
    }
    return 0;
  }

  if (command === 'issue') {
    const name = flag('name');
    if (!name) throw new Error('--name is required');
    if (findLicence(cfg, { name })) throw new Error(`"${name}" already has a licence; use renew`);
    const shard = flag('shard', shards(cfg)[0]);
    requireShard(cfg, shard);
    const token = newToken();
    cfg.licences[token] = { name, shard, expiresAt: after(flag('days', '30')) };
    await writeRoutes(cfg);
    console.log('licence issued');
    printReceipt(token, cfg.licences[token]);
    return 0;
  }

  if (command === 'renew') {
    const found = findLicence(cfg, { name: flag('name'), token: flag('token') });
    if (!found) throw new Error('no such licence; check `list`');
    const [token, licence] = found;
    const base = daysLeft(licence.expiresAt) > 0 ? licence.expiresAt : after('0');
    const day = new Date(`${base}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + Number(flag('days', '30')));
    licence.expiresAt = day.toISOString().slice(0, 10);
    await writeRoutes(cfg);
    console.log('licence renewed');
    printReceipt(token, licence);
    return 0;
  }

  if (command === 'revoke') {
    const found = findLicence(cfg, { name: flag('name'), token: flag('token') });
    if (!found) throw new Error('no such licence; check `list`');
    const [token, licence] = found;
    delete cfg.licences[token];
    await writeRoutes(cfg);
    console.log(`revoked ${licence.name} (${fingerprint(token)}); the classroom stops at the next request`);
    return 0;
  }

  // The month is ending for someone: name them, with the last valid day, so a call can be made before the
  // classroom stops rather than after a teacher cannot start a lesson.
  if (command === 'expiring') {
    const within = Number(flag('within', '7'));
    const rows = Object.entries(cfg.licences)
      .map(([token, licence]) => ({ token, licence, left: daysLeft(licence.expiresAt) }))
      .filter((row) => row.left <= within)
      .sort((a, b) => a.left - b.left);
    if (!rows.length) {
      console.log(`no licence expires within ${within} days`);
      return 0;
    }
    for (const { token, licence, left } of rows) {
      const state = left < 0 ? `EXPIRED ${-left}d ago` : `${left}d left`;
      console.log(`${licence.name.padEnd(28)} ${licence.expiresAt}  ${state.padEnd(18)} shard ${licence.shard}  ${fingerprint(token)}`);
    }
    console.log(`${rows.length} to renew`);
    return 0;
  }

  // A plain CSV a school office can open: no token, only the name, the shard and the month.
  if (command === 'invoice') {
    const rows = Object.entries(cfg.licences).sort((a, b) => a[1].name.localeCompare(b[1].name));
    console.log('name,shard,expiresAt,daysLeft,state');
    for (const [, licence] of rows) {
      const left = daysLeft(licence.expiresAt);
      const state = left < 0 ? 'expired' : left <= 7 ? 'due' : 'active';
      console.log(`${csv(licence.name)},${csv(licence.shard)},${licence.expiresAt},${left},${state}`);
    }
    if (!rows.length) console.log('# no licences yet');
    return 0;
  }

  // The reminder itself, in both languages, ready to paste into a message. It never prints the token.
  if (command === 'remind') {
    const found = findLicence(cfg, { name: flag('name'), token: flag('token') });
    if (!found) throw new Error('no such licence; check `list`');
    const [, licence] = found;
    const left = daysLeft(licence.expiresAt);
    const last = licence.expiresAt;
    console.log(`প্রিয় ${licence.name},\n\nআপনার V-Class মাসিক লাইসেন্স ${last} তারিখে শেষ হবে${
      left < 0 ? ' (ইতিমধ্যে শেষ)' : ` (আর ${left} দিন)`
    }। ক্লাস চালু রাখতে অনুগ্রহ করে নবায়ন করুন।\n\nধন্যবাদ,\nV-Class`);
    console.log('');
    console.log(`Dear ${licence.name},\n\nYour V-Class monthly licence ends on ${last}${
      left < 0 ? ' (already ended)' : ` (${left} days left)`
    }. Please renew it to keep the classroom running.\n\nThank you,\nV-Class`);
    return 0;
  }

  throw new Error(`unknown command "${command}"`);
}

/** A CSV cell that cannot break the row: commas, quotes and newlines are quoted, nothing else changes. */
function csv(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

main().then(
  (code) => process.exit(code ?? 0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
