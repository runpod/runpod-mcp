import type { CredentialChecker } from './_shared/credential-check.js';

export interface HandleMcpRequestOptions {
  serverVersion?: string;
  // Test seams — production uses the shared default checker.
  verifyCredential?: CredentialChecker;
  invalidateCredential?: (token: string) => void;
  /** Keeps the function alive for work that finishes after the response,
   *  such as @vercel/functions waitUntil. Without it that work runs
   *  unawaited, which is fine on a long-lived server. */
  waitUntil?: (promise: Promise<unknown>) => void;
}

export interface RpcSummary {
  rpc?: string;
  client?: string;
}
