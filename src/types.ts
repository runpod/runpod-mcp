import type { CredentialChecker } from './_shared/credential-check.js';
import type { ConsentOnRecord } from './alp/consent-read.js';

export interface HandleMcpRequestOptions {
  serverVersion?: string;
  // Test seams — production uses the shared default checker.
  verifyCredential?: CredentialChecker;
  invalidateCredential?: (token: string) => void;
  /** Test seam for the AI feedback consent read; production uses
   *  src/alp/consent-read.ts. A rejection counts as a failed read. */
  readConsent?: (identity: string) => Promise<ConsentOnRecord | null>;
}

export interface RpcSummary {
  rpc?: string;
  client?: string;
}
