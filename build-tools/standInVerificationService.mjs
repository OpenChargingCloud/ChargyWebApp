/*
 * A stand-in for the verification service of decision D1. DEVELOPMENT ONLY.
 *
 * Why this is a separate process, and not a module of the application: the signature of
 * decision D1 comes from the service precisely because a page in a browser cannot hold a
 * key that identifies its operator. A stand-in that signed inside the page would take away
 * the one property the whole flow rests on, and would test nothing. So the package really
 * leaves the page over HTTP, is replayed here by a process of its own, and comes back with
 * a signature the page checks against a key it was given beforehand.
 *
 * What it is not: a service. It replays with the same implementation the application uses,
 * so its report matches byte for byte, which no independent implementation would manage.
 * It accepts one policy. It keeps nothing, publishes nothing and knows no release but the
 * ones in standInKnownReleases.json.
 *
 * THE KEYS ARE PUBLIC TEST KEYS, derived from a constant scalar - they are the ones
 * ChargyCore.TS uses for its own flow fixtures, so a fixture chain also verifies against
 * them. Anyone can sign with them. They are never a trust root of a shipped application,
 * and the application only ever pins the PUBLIC half (see src/ts/standInServiceKeys.ts).
 *
 *     node build-tools/standInVerificationService.mjs
 *     node build-tools/standInVerificationService.mjs --refuse
 *     node build-tools/standInVerificationService.mjs --print-keys
 *
 * The application reaches it through the dev server, which proxies /verification-service
 * to this port, so the page talks to its own origin and no CSP or CORS rule has to be
 * relaxed for it. Start the page with: npm run start:verification-service
 */

import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { CoseAlgorithms, CoseCurves, CoseKey } from '@vanaheimr/cose';
import {
    appendEvidenceEndorsement, appendTimeRound, createEvidenceEndorsement, createEvidenceTimeRequest,
    createTimeRoundRequest, decodeVerificationEvidencePackage, extractOriginalEvidencePackage,
    longTermKeyId, reproduceEvidencePackage, signTimeRound
} from '@open-charging-cloud/chargy-core';

/** Public TEST keys. The scalar is a constant, so every checkout derives the same key. */
const testKey = fill => CoseKey.fromPrivateScalar(CoseCurves.P384, new Uint8Array(48).fill(fill),
                                                  { algorithm: CoseAlgorithms.ES384 });

/** Same scalars as the ChargyCore.TS flow fixtures, so those chains verify against them too. */
export const standInSigningKeys = { service: testKey(10), timeAuthority: testKey(4) };

/** What an application may pin: the public halves, as hex of the COSE key and its thumbprint. */
export function standInPublicKeys() {
    const entry = key => ({ keyId: longTermKeyId(key.publicKey()),
                            coseKey: Buffer.from(key.publicKey().toBytes()).toString('hex') });
    return { service: entry(standInSigningKeys.service), timeAuthority: entry(standInSigningKeys.timeAuthority) };
}

const here           = path => new URL(path, import.meta.url);
const knownReleases  = () => Uint8Array.from(readFileSync(here('./standInKnownReleases.json')));
const approvedPolicies = () => JSON.parse(readFileSync(here('./standInApprovedPolicies.json'), 'utf8')).policies;

const unsigned = { allowUnsigned: true };
const sha256Hex = bytes => createHash('sha256').update(bytes).digest('hex');

/** A submission is either a package or a chain around one. Only a package can be replayed. */
function innerPackage(submitted) {
    try {
        return { bytes: submitted, opened: decodeVerificationEvidencePackage(submitted, unsigned), isChain: false };
    } catch {
        const bytes = extractOriginalEvidencePackage(submitted);
        return { bytes, opened: decodeVerificationEvidencePackage(bytes, unsigned), isChain: true };
    }
}

/**
 * A time round wraps the chain in parallel, and an endorsement can only be appended to a
 * package or to its serial chain: appendEvidenceEndorsement refuses a time-round archive
 * with "Expected an evidence package". Every answer of this service carries a round, so a
 * second opinion on an answered package is not possible at all - say so instead of failing
 * somewhere deeper. createEvidenceTimeRequest throws on exactly those archives, which is
 * the cheapest way to recognise one.
 */
function carriesTimeRound(submitted) {
    try { createEvidenceTimeRequest(submitted); return false; } catch { return true; }
}

/** The release list this service holds, matched by name and version only. Nothing is verified. */
function applicationCheck(opened) {
    const reference = knownReleases();
    const claimed   = opened.application?.application ?? null;
    const releases  = JSON.parse(new TextDecoder().decode(reference)).releases;
    const known     = claimed !== null && releases.some(release => release.name    === claimed.name &&
                                                                  release.version === claimed.version);
    return { result: known ? 'knownRelease' : 'unknownRelease', reference };
}

/**
 * The answer of the service: replay, sign the statement, append it and fetch a time round.
 *
 * `approved` are the archived-policy digests this service accepts; a package whose policy
 * is not among them is replayed with the service's own settings instead, which is what
 * produces a signed refusal rather than a confirmation of findings it never checked.
 */
export async function endorseSubmission(submitted, options = {}) {
    const { refuse = false, approved = approvedPolicies(), stampedAt = Date.now(),
            signer = standInSigningKeys.service, timeAuthority = standInSigningKeys.timeAuthority } = options;

    if (carriesTimeRound(submitted))
        throw Object.assign(new Error('This chain already carries a time round. An endorsement can only be ' +
            'appended to a package or to its serial chain, so no further signature can be added to it.'),
            { status: 409 });

    const { bytes: pkg, opened, isChain } = innerPackage(submitted);
    const policyDigest = sha256Hex(Buffer.from(opened.policyJSON, 'utf8'));
    const ownSettings  = refuse || !approved.includes(policyDigest);
    // Its own settings know no meter key trust, so the findings differ and the statement refuses.
    const reproduction = await reproduceEvidencePackage(pkg, ownSettings
        ? { trust: unsigned, verification: {} }
        : { trust: unsigned, approvedPolicySha256: policyDigest });

    const endorsement = createEvidenceEndorsement(submitted, {
        role:        'service',
        statement:   'replayed',
        reproduction,
        application: { application: { name: 'Chargy stand-in verification service', version: '0.1.0' },
                       runtime: { kind: 'node', description: process.version }, origin: 'http://127.0.0.1:1609' },
        authority:   'Stand-in service of the ChargyWebApp development build. Not a verification service.',
        applicationCheck: applicationCheck(opened)
    }, signer);

    // The signer's own report travels beside the signature, so a refusal can be read.
    const chain   = appendEvidenceEndorsement(submitted, endorsement, reproduction.actualReport);
    const request = createTimeRoundRequest(chain);
    const answer  = appendTimeRound(chain, request, [signTimeRound(request, stampedAt, 50, timeAuthority)]);
    return {
        evidence: answer, isChain, policyDigest, reproduction,
        note: ownSettings
            ? (refuse ? 'Replayed with the settings of the service, as asked of this stand-in.'
                      : 'The policy of this package is not one this service approves, so it replayed with its own settings.')
            : 'Replayed with the policy archived in the package, which this service approves.'
    };
}

function readBody(request, limit = 32 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
        const chunks = []; let size = 0;
        request.on('data', chunk => {
            size += chunk.length;
            if (size > limit) { reject(Object.assign(new Error('Package too large'), { status: 413 })); request.destroy(); }
            else chunks.push(chunk);
        });
        request.on('end',   () => { resolve(Uint8Array.from(Buffer.concat(chunks))); });
        request.on('error', reject);
    });
}

function main() {
    const { values } = parseArgs({ options: {
        port:         { type: 'string',  default: '1609' },
        refuse:       { type: 'boolean', default: false },
        'print-keys': { type: 'boolean', default: false }
    } });

    const keys = standInPublicKeys();
    if (values['print-keys']) { console.log(JSON.stringify(keys, null, 2)); return; }

    const server = createServer((request, response) => {
        const send = (status, type, body) => {
            response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
            response.end(body);
        };
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        if (request.method === 'GET' && url.pathname === '/key')
            return send(200, 'application/json', JSON.stringify(keys, null, 2));
        if (request.method !== 'POST' || url.pathname !== '/endorse')
            return send(404, 'application/json', JSON.stringify({ reason: 'POST /endorse or GET /key' }));

        void readBody(request).then(async submitted => {
            const started = Date.now();
            const answer  = await endorseSubmission(submitted, { refuse: values.refuse || url.searchParams.has('refuse') });
            console.log(`  endorse: ${submitted.byteLength} B ${answer.isChain ? 'chain' : 'package'}` +
                        ` -> ${answer.evidence.byteLength} B, findings ` +
                        `${answer.reproduction.findingsMatch ? 'confirmed' : 'REFUSED'}, ${Date.now() - started} ms`);
            response.writeHead(200, {
                'content-type': 'application/octet-stream',
                'cache-control': 'no-store',
                // The service's own words. Whether it confirmed is read from the signature, never from this.
                'x-chargy-service-note': answer.note
            });
            response.end(Buffer.from(answer.evidence));
        }).catch(error => {
            console.error('  refused:', error.message);
            send(typeof error.status === 'number' ? error.status : 500, 'application/json',
                 JSON.stringify({ reason: error.message }));
        });
    });

    server.listen(Number(values.port), '127.0.0.1', () => {
        console.log('\n  Chargy stand-in verification service - DEVELOPMENT ONLY, PUBLIC TEST KEY');
        console.log(`  http://127.0.0.1:${values.port}/endorse` + (values.refuse ? '   (refusing every package)' : ''));
        console.log(`  service key      ${keys.service.keyId}`);
        console.log(`  time authority   ${keys.timeAuthority.keyId}`);
        console.log(`  approved policy  ${approvedPolicies().join(', ')}\n`);
    });
}

if (import.meta.url === `file:///${process.argv[1]?.replaceAll('\\', '/')}`) main();
