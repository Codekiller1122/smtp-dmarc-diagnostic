declare module 'mailauth' {
  export interface AuthenticateOptions {
    ip?: string;
    helo?: string;
    sender?: string;
    mta?: string;
    trustReceived?: boolean;
    disableArc?: boolean;
    disableDmarc?: boolean;
    disableBimi?: boolean;
    minBitLength?: number;
    resolver?: (name: string, type: string) => Promise<unknown>;
    maxResolveCount?: number;
    maxVoidCount?: number;
  }
  export function authenticate(
    input: string | Buffer,
    opts: AuthenticateOptions
  ): Promise<{
    dkim: { results: any[] };
    spf: any;
    dmarc: any;
    arc: any;
    bimi: any;
    receivedChain: any[];
    headers: string;
  }>;
}

declare module 'mailauth/lib/dkim/sign' {
  export function dkimSign(
    input: string | Buffer,
    opts: {
      signTime?: Date;
      signatureData: {
        signingDomain: string;
        selector: string;
        privateKey: string | Buffer;
        algorithm?: string;
        canonicalization?: string;
      }[];
    }
  ): Promise<{ signatures: string; errors: any[] }>;
}
