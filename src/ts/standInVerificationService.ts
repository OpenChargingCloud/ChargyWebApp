/*
 * Copyright (c) 2018-2026 GraphDefined GmbH <achim.friedland@graphdefined.com>
 * This file is part of Chargy WebApp <https://github.com/OpenChargingCloud/ChargyWebApp>
 *
 * Licensed under the Affero GPL license, Version 3.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.gnu.org/licenses/agpl.html
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { CoseKey }                              from '@vanaheimr/cose';
import {
    hexToBytes,
    longTermKeyId,
    type IVerificationServiceConfig,
    type LongTermReviewOptions,
    type ServiceResponse,
    type ServiceTransport
}                                               from '@open-charging-cloud/chargy-gui';
import { standInVerificationService }           from './buildFlags';

/*
 * The verification service of decision D1, as a stand-in, for a DEVELOPMENT BUILD ONLY.
 *
 * The signature of that decision comes from the service and not from this application
 * because a page in a browser cannot hold a key that identifies its operator. So the
 * stand-in is a process of its own - build-tools/standInVerificationService.mjs - and this
 * module holds nothing but the PUBLIC half of its key, the same way a release would carry
 * the public key of a real service. That is what G13 leaves open: how key and fingerprint
 * reach the application. Here they are built into the bundle of a development build, which
 * is one of the answers G13 lists, and the least of them: it needs a new release per key.
 *
 * THE KEYS BELOW ARE PUBLIC TEST KEYS. They are derived from a constant scalar and are the
 * ones ChargyCore.TS signs its flow fixtures with, so anyone can sign with them and a
 * fixture chain also verifies against them. They are never a trust root of a shipped
 * application: __CHARGY_STANDIN_VERIFICATION_SERVICE__ is false in every production build,
 * webpack refuses the switch there, and without it this module configures nothing.
 */

/** Public COSE key of the stand-in, thumbprint ac18ed39…1b16. Checked against the service in the tests. */
const standInServiceKeyHex =
    'a501020338222002215830ecffa06f38615b8b08c17475fde4932e5043f9262893596942ee62a075794bb7' +
    '5f35075130bde1bf02d62d6eb7cdb1892258307aa02a21d8c13fa827304bbcde03929ff37ec5f1ef7e0e2e' +
    'd527db9ab12027acaae382dcf9b3413412d02101649b8a95';

/** Public COSE key of the stand-in's time stamp service, thumbprint cd6205f9…82ce. */
const standInTimeAuthorityKeyHex =
    'a501020338222002215830e5144d40fd1eb3c01a48b64f0d1f9567609988efee351080b8cfd582bc6d3fd2' +
    '23d7e691eff5e3d456beb0d25473274c225830e28505c985677cb152f9f2dcafec4380129c6df067aad57d' +
    'd80b7e622110de1ee94b1194375c1169af245d4c2fc6d52f';

/** Same origin as the page: the dev server proxies it to 127.0.0.1:1609, so no CSP rule is relaxed. */
const standInEndpoint = '/verification-service/endorse';

export function standInServiceKey(): CoseKey {
    return CoseKey.parse(hexToBytes(standInServiceKeyHex));
}

export function standInTimeAuthorityKey(): CoseKey {
    return CoseKey.parse(hexToBytes(standInTimeAuthorityKeyHex));
}

/**
 * What the response of a stand-in says. The GUI never reads whether the service confirmed
 * from the transport - that is read from the signed endorsement - so this maps only the two
 * cases the transport itself can tell apart: an archive came back, or none did.
 */
export async function readStandInAnswer(response: Response): Promise<ServiceResponse> {

    // The service's own words, shown as text next to a signature that is checked separately.
    const note = response.headers.get('x-chargy-service-note');

    if (!response.ok)
    {
        const said = await response.text().catch(() => '');
        // The service says why in JSON; anything else is shown as the text it sent.
        const reason = ((): string => {
            try {
                const stated = (JSON.parse(said) as { reason?: unknown }).reason;
                return typeof stated === 'string' ? stated : said;
            }
            catch { return said; }
        })();
        return { outcome: 'failed', reason: reason === '' ? 'HTTP ' + String(response.status) : reason };
    }

    const evidence = new Uint8Array(await response.arrayBuffer());

    return note === null ? { outcome: 'answered', evidence } : { outcome: 'answered', evidence, reason: note };

}

const sendToStandIn: ServiceTransport = async submission => {
    try {
        return await readStandInAnswer(await fetch(standInEndpoint, {
            method:  'POST',
            headers: { 'content-type': 'application/octet-stream' },
            body:    submission.evidence as BodyInit,
            cache:   'no-store'
        }));
    }
    catch (exception) {
        // A stand-in that is not running looks exactly like a service that cannot be reached.
        return { outcome: 'failed', reason: exception instanceof Error ? exception.message : String(exception) };
    }
};

/**
 * The time services of G14, for the stand-in only: its own time stamp service, a quorum of
 * one, and a policy that accepts the algorithms of the flow. A deployment would have to say
 * where all of this comes from and who updates it; nothing of the kind is decided here.
 *
 * No verification settings are configured, so the assessment reproduces nothing and reports
 * `reproduced: false`. Only its time evidence is read, which is what the result view shows.
 */
export function standInTimeServices(): LongTermReviewOptions {

    const authority = standInTimeAuthorityKey();
    const keyId     = longTermKeyId(authority);

    return {
        trust:        { allowUnsigned: true },
        verification: {},
        policy: {
            id:         'chargy-webapp-standin',
            version:    1,
            algorithms: [ 'ES384', 'SHA-384', 'SHA-512', 'ECDSA-secp256r1-SHA256' ].map(algorithm => ({
                algorithm, validFrom: Date.UTC(2020, 0, 1), deprecatedFrom: null, forbiddenFrom: null
            })),
            keys: [ {
                keyId, validFrom: Date.UTC(2020, 0, 1), validUntil: Date.UTC(2060, 0, 1),
                revokedFrom: null, checkedThrough: Date.UTC(2050, 0, 1)
            } ]
        },
        evaluatedAt:     Date.now(),
        history:         { bindings: [] },
        timeAuthorities: [ authority ],
        timeQuorum:      { required: 1, maxUncertaintyMs: 1000,
                           authorities: [ { keyId, holder: 'Stand-in time stamp service' } ] }
    };

}

/**
 * The stand-in, or null in every build that was not told to carry one - which is every
 * production build. The texts come from the host, as decision D6 requires; only the
 * sentence about storage has a default inside the GUI.
 */
export function standInServiceConfig(text: (key: string) => string): IVerificationServiceConfig | null {

    if (!standInVerificationService)
        return null;

    return {
        operator:     text('standInServiceOperator'),
        purpose:      text('standInServicePurpose'),
        serviceKey:   standInServiceKey(),
        keySource:    text('standInServiceKeySource'),
        endpoint:     standInEndpoint,
        retention:    text('standInServiceRetention'),
        send:         sendToStandIn,
        timeServices: standInTimeServices
    };

}
