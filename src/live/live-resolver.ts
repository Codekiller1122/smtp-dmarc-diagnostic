import { Resolver } from 'node:dns/promises';

export interface LiveQueryLogEntry {
  name: string;
  type: string;
  outcome: string;
  answers?: unknown;
}

/**
 * Real-DNS resolver with the same call shape the lab resolver has, plus a full
 * answer log so a live diagnosis leaves an auditable snapshot of every record
 * it observed (live DNS changes; the log is the evidence of record).
 */
export function createLiveResolver(log: LiveQueryLogEntry[]) {
  const resolver = new Resolver({ timeout: 5000, tries: 2 });
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  return async (name: string, type: string): Promise<unknown> => {
    try {
      const answers = await resolver.resolve(name, type);
      log.push({ name, type, outcome: 'ok', answers });
      return answers;
    } catch (err) {
      log.push({ name, type, outcome: (err as { code?: string }).code ?? 'error' });
      throw err;
    }
  };
}
