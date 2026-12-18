/*
 * The contract of the stand-in verification service, so the tests can drive the very tool
 * the development build talks to instead of a second copy of its logic.
 * DEVELOPMENT ONLY - see standInVerificationService.mjs for what it is and is not.
 */

import type { IApplicationReleaseInput, IEvidenceReproduction } from '@open-charging-cloud/chargy-core';
import type { CoseKey } from '@vanaheimr/cose';

/**
 * The reference of published releases the service consults, as it holds it: the bytes of the
 * document, where a reader would fetch it, and the releases it lists. The endorsement records
 * the URI and the digest of those bytes, so a reader can tell whether they got the same file.
 */
export interface StandInReleaseReference {
    readonly document:  Uint8Array;
    readonly published: string;
    readonly releases:  readonly IApplicationReleaseInput[];
}

/** Reads the reference document. Defaults to standInReleaseReference.json beside the service. */
export declare function readReleaseReference(path?: string | URL): StandInReleaseReference;

/** Private PUBLIC TEST keys: the scalar is a constant, so anyone can sign with them. */
export declare const standInSigningKeys: {
    readonly service:       CoseKey;
    readonly timeAuthority: CoseKey;
};

/** What an application may pin: the public halves as COSE key hex and thumbprint. */
export declare function standInPublicKeys(): {
    readonly service:       { readonly keyId: string; readonly coseKey: string };
    readonly timeAuthority: { readonly keyId: string; readonly coseKey: string };
};

export declare function endorseSubmission(submitted: Uint8Array, options?: {
    /** Replay with the service's own settings, so the answer is a signed refusal. */
    readonly refuse?:        boolean;
    /** Archived-policy digests this service accepts. Defaults to standInApprovedPolicies.json. */
    readonly approved?:      readonly string[];
    readonly stampedAt?:     number;
    /** The releases to look the claimed identity up in. Defaults to the document on disk. */
    readonly reference?:     StandInReleaseReference;
    readonly signer?:        CoseKey;
    readonly timeAuthority?: CoseKey;
}): Promise<{
    readonly evidence:     Uint8Array;
    readonly isChain:      boolean;
    readonly policyDigest: string;
    readonly reproduction: IEvidenceReproduction;
    /** The service's own words. Whether it confirmed is read from the signature, never from this. */
    readonly note:         string;
}>;
