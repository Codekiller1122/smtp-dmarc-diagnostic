import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { dkimTxtFromPublicKeyPem } from '../lab/zone.js';
import type { ZoneFile } from '../lab/types.js';

/**
 * The remediation vocabulary shared by BOTH arms. The agent invokes these as
 * tools; the baseline emits them as JSON; the same executor applies them to the
 * working state. This keeps the resolution metric mechanically identical and
 * keeps every remediation typed, auditable, and sandbox-contained (no arbitrary
 * code or DNS outside the case's working copy).
 */
export type Action =
  | { action: 'set_txt'; name: string; values: string[] }
  | { action: 'enable_dkim_signing'; domain: string; selector: string }
  | { action: 'publish_pipeline_dkim_key'; domain: string; selector: string }
  | { action: 'add_message_headers'; headers: Record<string, string> }
  | { action: 'remove_post_sign_append' }
  | { action: 'set_mail_from'; address: string }
  | { action: 'no_changes'; reason: string };

interface ScenarioDisk {
  mailFrom: string;
  dkim?: { domain: string; selector: string; keyFile: string }[];
  extraHeaders?: Record<string, string>;
  bodyAppendAfterSigning?: string;
  body: string;
  [k: string]: unknown;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}
function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

/** Applies one action to the working state dir. Returns a human-readable result. */
export function applyAction(stateDir: string, act: Action): { ok: boolean; detail: string; mutating: boolean } {
  const zonePath = join(stateDir, 'zone.json');
  const scenarioPath = join(stateDir, 'scenario.json');

  switch (act.action) {
    case 'no_changes':
      return { ok: true, detail: `No changes: ${act.reason}`, mutating: false };

    case 'set_txt': {
      const zone = readJson<ZoneFile>(zonePath);
      const key = act.name.toLowerCase().replace(/\.$/, '');
      if (!act.values.length) {
        delete zone[key];
      } else {
        zone[key] = { ...(zone[key] ?? {}), TXT: act.values };
      }
      writeJson(zonePath, zone);
      return { ok: true, detail: `TXT at ${key} set to ${JSON.stringify(act.values)}`, mutating: true };
    }

    case 'enable_dkim_signing': {
      const scenario = readJson<ScenarioDisk>(scenarioPath);
      const keyName = `gen-${act.selector}-${act.domain.replace(/\./g, '-')}`;
      const privPath = join(stateDir, 'keys', `${keyName}.private.pem`);
      if (!existsSync(privPath)) {
        const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
        writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }) as string);
        writeFileSync(
          join(stateDir, 'keys', `${keyName}.public.pem`),
          publicKey.export({ type: 'spki', format: 'pem' }) as string
        );
      }
      const publicPem = readFileSync(join(stateDir, 'keys', `${keyName}.public.pem`), 'utf8');
      const txt = dkimTxtFromPublicKeyPem(publicPem);
      const zone = readJson<ZoneFile>(zonePath);
      zone[`${act.selector}._domainkey.${act.domain}`.toLowerCase()] = { TXT: [txt] };
      writeJson(zonePath, zone);
      scenario.dkim = [
        { domain: act.domain, selector: act.selector, keyFile: `keys/${keyName}.private.pem` },
        ...(scenario.dkim ?? []),
      ];
      writeJson(scenarioPath, scenario);
      return {
        ok: true,
        detail: `DKIM signing enabled for d=${act.domain} s=${act.selector}; public key published at ${act.selector}._domainkey.${act.domain}`,
        mutating: true,
      };
    }

    case 'publish_pipeline_dkim_key': {
      const scenario = readJson<ScenarioDisk>(scenarioPath);
      const entry = scenario.dkim?.find(d => d.domain === act.domain && d.selector === act.selector);
      if (!entry) {
        return {
          ok: false,
          detail: `pipeline has no DKIM signing entry for d=${act.domain} s=${act.selector}`,
          mutating: false,
        };
      }
      const publicPem = readFileSync(join(stateDir, entry.keyFile.replace(/private\.pem$/, 'public.pem')), 'utf8');
      const txt = dkimTxtFromPublicKeyPem(publicPem);
      const zone = readJson<ZoneFile>(zonePath);
      zone[`${act.selector}._domainkey.${act.domain}`.toLowerCase()] = { TXT: [txt] };
      writeJson(zonePath, zone);
      return {
        ok: true,
        detail: `published the pipeline's current public key at ${act.selector}._domainkey.${act.domain}`,
        mutating: true,
      };
    }

    case 'add_message_headers': {
      const scenario = readJson<ScenarioDisk>(scenarioPath);
      scenario.extraHeaders = { ...(scenario.extraHeaders ?? {}), ...act.headers };
      writeJson(scenarioPath, scenario);
      return { ok: true, detail: `headers added: ${Object.keys(act.headers).join(', ')}`, mutating: true };
    }

    case 'remove_post_sign_append': {
      const scenario = readJson<ScenarioDisk>(scenarioPath);
      if (!scenario.bodyAppendAfterSigning) {
        return { ok: false, detail: 'pipeline has no post-signing body modification', mutating: false };
      }
      scenario.body = scenario.body + scenario.bodyAppendAfterSigning;
      delete scenario.bodyAppendAfterSigning;
      writeJson(scenarioPath, scenario);
      return {
        ok: true,
        detail: 'gateway reconfigured: footer now added before DKIM signing (folded into signed body)',
        mutating: true,
      };
    }

    case 'set_mail_from': {
      const scenario = readJson<ScenarioDisk>(scenarioPath);
      scenario.mailFrom = act.address;
      writeJson(scenarioPath, scenario);
      return { ok: true, detail: `envelope MAIL FROM set to ${act.address}`, mutating: true };
    }
  }
}
