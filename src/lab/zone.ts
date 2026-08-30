import { readFileSync } from 'node:fs';
import { createPublicKey } from 'node:crypto';
import { resolve as resolvePath, dirname } from 'node:path';
import type { ZoneFile, ZoneEntry, DkimKeyRef } from './types.js';

/** dns.promises.resolve-compatible resolver over a zone fixture. */
export type FixtureResolver = ((name: string, type: string) => Promise<unknown>) & {
  queryLog: { name: string; type: string; outcome: string }[];
};

function dnsError(code: 'ENOTFOUND' | 'ENODATA', name: string, type: string): Error {
  const err = new Error(`query${type} ${code} ${name}`) as Error & { code: string };
  err.code = code;
  return err;
}

/** Renders a DKIM TXT value from a public key PEM referenced by the zone fixture. */
export function dkimTxtFromPublicKeyPem(pem: string, flags?: string): string {
  const key = createPublicKey(pem);
  const der = key.export({ type: 'spki', format: 'der' });
  const p = der.toString('base64');
  return `v=DKIM1; k=rsa;${flags ? ` ${flags};` : ''} p=${p}`;
}

export function loadZone(zonePath: string, keyBaseDir?: string): ZoneFile {
  const raw = JSON.parse(readFileSync(zonePath, 'utf8')) as ZoneFile;
  const baseDir = keyBaseDir ?? dirname(zonePath);
  const zone: ZoneFile = {};
  for (const [name, entry] of Object.entries(raw)) {
    const e: ZoneEntry = { ...entry };
    if (e.TXT) {
      e.TXT = e.TXT.map(v => {
        if (typeof v === 'object' && v !== null && '$dkim' in v) {
          const ref = v as DkimKeyRef;
          const pem = readFileSync(resolvePath(baseDir, ref.$dkim), 'utf8');
          return dkimTxtFromPublicKeyPem(pem, ref.flags);
        }
        return v;
      });
    }
    zone[name.toLowerCase().replace(/\.$/, '')] = e;
  }
  return zone;
}

/** TXT answers come back from dns.promises.resolve as string[][] (255-byte chunks). */
function chunkTxt(value: string): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += 255) chunks.push(value.slice(i, i + 255));
  return chunks.length ? chunks : [''];
}

/**
 * Builds a resolver over the zone. Follows CNAMEs server-side (invisible to the
 * caller's lookup counter, matching real recursive-resolver behaviour).
 */
export function createResolver(zone: ZoneFile): FixtureResolver {
  const lookup = (name: string, type: string, depth = 0): unknown => {
    if (depth > 8) throw dnsError('ENOTFOUND', name, type);
    const key = name.toLowerCase().replace(/\.$/, '');
    const entry = zone[key];

    if (!entry) throw dnsError('ENOTFOUND', name, type);

    if (type === 'CNAME') {
      if (entry.CNAME?.length) return [...entry.CNAME];
      throw dnsError('ENODATA', name, type);
    }

    const direct = (entry as Record<string, unknown>)[type];
    if (direct !== undefined) {
      if (type === 'TXT') return (direct as string[]).map(chunkTxt);
      if (type === 'MX') return (direct as { exchange: string; priority: number }[]).map(r => ({ ...r }));
      return [...(direct as string[])];
    }

    if (entry.CNAME?.length) return lookup(entry.CNAME[0], type, depth + 1);

    throw dnsError('ENODATA', name, type);
  };

  const resolver = (async (name: string, type: string) => {
    try {
      const result = lookup(name, type);
      resolver.queryLog.push({ name, type, outcome: 'ok' });
      return result;
    } catch (err) {
      resolver.queryLog.push({ name, type, outcome: (err as { code?: string }).code ?? 'error' });
      throw err;
    }
  }) as FixtureResolver;
  resolver.queryLog = [];
  return resolver;
}
