import { dkimSign } from 'mailauth/lib/dkim/sign';
import type { SendScenario } from './types.js';

/** Fixed timestamp so composed messages are byte-stable across runs. */
export const LAB_DATE = new Date('2026-08-15T10:00:00.000Z');

function extractAddress(mailbox: string): string {
  const m = mailbox.match(/<([^>]+)>/);
  return (m ? m[1] : mailbox).trim();
}

export function fromDomain(scenario: SendScenario): string {
  return extractAddress(scenario.from).split('@')[1].toLowerCase();
}

/**
 * Composes the RFC822 message exactly as the scenario's sending pipeline would:
 * headers + body, DKIM signatures applied, then any post-signing mutation
 * (e.g. a footer-injecting middleware) that the real pipeline performs.
 */
export async function composeMessage(scenario: SendScenario, caseId: string): Promise<string> {
  const fromAddr = extractAddress(scenario.from);
  const headers: string[] = [
    `From: ${scenario.from}`,
    `To: ${scenario.to}`,
    `Subject: ${scenario.subject}`,
    `Date: ${LAB_DATE.toUTCString()}`,
    `Message-ID: <${caseId}.0001@${fromAddr.split('@')[1]}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
  ];
  for (const [k, v] of Object.entries(scenario.extraHeaders ?? {})) {
    headers.push(`${k}: ${v}`);
  }

  const body = scenario.body.replace(/\r?\n/g, '\r\n');
  let message = headers.join('\r\n') + '\r\n\r\n' + body;
  if (!message.endsWith('\r\n')) message += '\r\n';

  if (scenario.dkim?.length) {
    const { signatures, errors } = await dkimSign(message, {
      signTime: LAB_DATE,
      signatureData: scenario.dkim.map(d => ({
        signingDomain: d.domain,
        selector: d.selector,
        privateKey: d.privateKey,
        algorithm: 'rsa-sha256',
        canonicalization: 'relaxed/relaxed',
      })),
    });
    if (errors?.length) {
      throw new Error(`DKIM signing failed: ${JSON.stringify(errors)}`);
    }
    message = signatures + message;
  }

  if (scenario.bodyAppendAfterSigning) {
    message += scenario.bodyAppendAfterSigning.replace(/\r?\n/g, '\r\n');
    if (!message.endsWith('\r\n')) message += '\r\n';
  }

  return message;
}
