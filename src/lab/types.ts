/** A DNS zone fixture: record name -> records by type. */
export interface ZoneFile {
  [name: string]: ZoneEntry;
}

export interface ZoneEntry {
  /** TXT values; each record is a full string (chunking handled by the resolver). */
  TXT?: (string | DkimKeyRef)[];
  A?: string[];
  AAAA?: string[];
  MX?: { exchange: string; priority: number }[];
  CNAME?: string[];
}

/** Reference to a public key file so zone fixtures stay in sync with generated keys. */
export interface DkimKeyRef {
  $dkim: string; // path to a *.public.pem, relative to the case dir
  flags?: string; // extra tags appended after p=, e.g. "t=y"
}

/** How the sender (the "customer's" mail pipeline) is configured for a case. */
export interface SendScenario {
  /** Envelope MAIL FROM (return-path). Empty string = null sender. */
  mailFrom: string;
  /** RFC5322 From header, e.g. "Acme Widgets <news@acme-widgets.example>" */
  from: string;
  to: string;
  subject: string;
  body: string;
  /** IP the receiving MTA sees connecting (drives SPF). */
  ip: string;
  helo: string;
  /** DKIM signatures applied by the sending pipeline. */
  dkim?: { domain: string; selector: string; privateKey: string }[];
  extraHeaders?: Record<string, string>;
  /** Simulates middleware that rewrites the body AFTER signing (breaks body hash). */
  bodyAppendAfterSigning?: string;
  /** Whether Gmail/Yahoo bulk-sender requirements apply to this sender. */
  bulk: boolean;
}

export interface AuthVerdict {
  spf: {
    status: string; // pass | fail | softfail | neutral | permerror | temperror | none
    domain: string | null;
    info: string;
  };
  dkim: {
    signingDomain: string;
    selector: string;
    status: string; // pass | fail | neutral | policy | permerror | temperror
    aligned: boolean;
    info: string;
  }[];
  dmarc: {
    status: string; // pass | fail | none | permerror | temperror
    policy: string | null;
    alignedSpf: boolean;
    alignedDkim: boolean;
    info: string;
  };
  /** Raw Authentication-Results (and friends) header block from mailauth. */
  authenticationResults: string;
}

export interface RuleFinding {
  rule: string;
  ok: boolean;
  detail: string;
}

export interface CheckSuiteResult {
  verdict: AuthVerdict;
  providerRules: RuleFinding[];
  zoneChecks: RuleFinding[];
  allGreen: boolean;
  failures: string[];
}
