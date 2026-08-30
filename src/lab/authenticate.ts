import { authenticate } from 'mailauth';
import type { FixtureResolver } from './zone.js';
import type { SendScenario, AuthVerdict } from './types.js';
import { fromDomain } from './compose.js';

export const LAB_MTA = 'mx.recipient-corp.example';

/**
 * Authenticates a composed message exactly as a receiving MTA would:
 * SPF from the connecting IP + MAIL FROM, DKIM from the signatures,
 * DMARC from the alignment of both — all resolved against the fixture zone.
 */
export async function authenticateMessage(
  message: string,
  scenario: SendScenario,
  resolver: FixtureResolver
): Promise<AuthVerdict> {
  const res = await authenticate(message, {
    ip: scenario.ip,
    helo: scenario.helo,
    sender: scenario.mailFrom,
    mta: LAB_MTA,
    resolver,
    disableArc: true,
    disableBimi: true,
  });

  const headerFrom = fromDomain(scenario);

  const dkim = (res.dkim?.results ?? []).map((r: any) => {
    const signingDomain = (r.signingDomain ?? '').toLowerCase();
    return {
      signingDomain,
      selector: r.selector ?? '',
      status: r.status?.result ?? 'none',
      aligned: Boolean(r.status?.aligned) || signingDomain === headerFrom,
      info: r.info ?? '',
    };
  });

  const dmarcAlignment = res.dmarc?.alignment ?? {};

  return {
    spf: {
      status: res.spf?.status?.result ?? 'none',
      domain: res.spf?.domain ?? null,
      info: res.spf?.info ?? '',
    },
    dkim,
    dmarc: {
      status: res.dmarc?.status?.result ?? 'none',
      policy: res.dmarc?.policy ?? null,
      alignedSpf: Boolean(dmarcAlignment.spf?.result),
      alignedDkim: Boolean(dmarcAlignment.dkim?.result),
      info: res.dmarc?.info ?? '',
    },
    authenticationResults: res.headers ?? '',
  };
}
