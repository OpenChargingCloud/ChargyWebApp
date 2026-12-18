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
 * ones in standInReleaseReference.json.
 *
 * THE KEYS ARE PUBLIC TEST KEYS, derived from a constant scalar - they are the ones
 * ChargyCore.TS uses for its own flow fixtures, so a fixture chain also verifies against
 * them. Anyone can sign with them. They are never a trust root of a shipped application,
 * and the application only ever pins the PUBLIC half (see src/ts/standInServiceKeys.ts).
 *
 *     node build-tools/standInVerificationService.mjs
 *     node build-tools/standInVerificationService.mjs --refuse
 *     node build-tools/standInVerificationService.mjs --releases <file>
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
    appendEvidenceEndorsement, appendTimeRound, chainExtends, createEvidenceEndorsement,
    createEvidenceTimeRequest, createTimeRoundRequest, decodeVerificationEvidencePackage,
    extractOriginalEvidencePackage, identityMatchesRelease, longTermKeyId,
    normalizeApplicationRelease, reproduceEvidencePackage, signTimeRound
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
const releaseReferencePath = () => here('./standInReleaseReference.json');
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

/** The reference document as the service holds it: its bytes, where it is published, its releases. */
export function readReleaseReference(path = releaseReferencePath()) {
    const document = Uint8Array.from(readFileSync(path));
    const parsed   = JSON.parse(new TextDecoder().decode(document));
    return { document, published: parsed.published, releases: parsed.releases };
}

/**
 * What the service can say about the identity inside the package: it looks the claimed build
 * up in its reference of published releases.
 *
 * The comparison is Core's own: same name, version and commit, and every file the identity
 * claims has to be a file of the release with the same size and the same digests. A list of
 * names and versions would not do - two builds of one version are two different things, and
 * telling them apart is the entire point of the check.
 *
 * A package without an identity gets no check at all: the endorsement then says nothing on
 * the subject, which is not the same as saying that no release matches.
 */
function applicationCheck(opened, reference) {
    const identity = opened.application;
    if (!identity) return null;

    const matching = reference.releases
        .map(entry => normalizeApplicationRelease(entry))
        .find(release => identityMatchesRelease(identity, release));

    const uri = { uri: reference.published, document: reference.document };
    return matching ? { result: 'knownRelease',   release: matching, reference: uri }
                    : { result: 'unknownRelease',                    reference: uri };
}

/**
 * Whether what the service is about to hand back still holds everything it was handed, each
 * entry at its place. The application asks the same question of the answer when it arrives, so
 * this adds no trust - what it adds is the moment of asking: a service that notices it dropped
 * something answers with an error, instead of handing out an archive that every reader will
 * reject and nobody can explain. It is also the only check here that covers Core's appending
 * itself, which is why both steps are asked separately: the message says which one lost it.
 */
export function assertAnswerExtends(before, after, step) {
    let extended;
    try {
        extended = chainExtends(before, after);
    } catch (error) {
        throw Object.assign(new Error('The service built an archive that cannot be read, while ' + step +
            ': ' + (error instanceof Error ? error.message : String(error))), { status: 500 });
    }
    if (!extended)
        throw Object.assign(new Error('The service dropped or replaced an entry of the submitted package, while ' +
            step + '. It answers with nothing rather than with that.'), { status: 500 });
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
            reference = readReleaseReference(),
            signer = standInSigningKeys.service, timeAuthority = standInSigningKeys.timeAuthority } = options;

    if (carriesTimeRound(submitted))
        throw Object.assign(new Error('This chain already carries a time round. An endorsement can only be ' +
            'appended to a package or to its serial chain, so no further signature can be added to it.'),
            { status: 409 });

    const { bytes: pkg, opened, isChain } = innerPackage(submitted);
    const check        = applicationCheck(opened, reference);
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
        ...(check ? { applicationCheck: check } : {})
    }, signer);

    // The signer's own report travels beside the signature, so a refusal can be read.
    const chain   = appendEvidenceEndorsement(submitted, endorsement, reproduction.actualReport);
    assertAnswerExtends(submitted, chain, 'appending its endorsement');

    const request = createTimeRoundRequest(chain);
    const answer  = appendTimeRound(chain, request, [signTimeRound(request, stampedAt, 50, timeAuthority)]);
    assertAnswerExtends(chain, answer, 'appending the time round');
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
        releases:     { type: 'string' },
        'print-keys': { type: 'boolean', default: false }
    } });

    const keys = standInPublicKeys();
    if (values['print-keys']) { console.log(JSON.stringify(keys, null, 2)); return; }

    // Read once at startup, so a broken reference fails here and not inside an answer.
    const reference = readReleaseReference(values.releases ?? releaseReferencePath());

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
            const answer  = await endorseSubmission(submitted,
                { refuse: values.refuse || url.searchParams.has('refuse'), reference });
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
        console.log(`  approved policy  ${approvedPolicies().join(', ')}`);
        console.log(`  releases of      ${reference.published}`);
        console.log(`                   ${reference.releases.map(r => r.name + ' ' + r.version).join(', ')}\n`);
    });
}

if (import.meta.url === `file:///${process.argv[1]?.replaceAll('\\', '/')}`) main();
