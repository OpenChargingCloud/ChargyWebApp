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

import type { IApplicationIdentityInput }   from '@open-charging-cloud/chargy-gui';
import {
    collectApplicationIntegrityAssets,
    fetchApplicationArtifacts,
    type ApplicationArtifactDigests,
    type IntegrityDocumentLike
}                                           from './applicationIntegrity';

/**
 * What this application says about itself in a verification report.
 *
 * Every field here is a claim of this build about this build, and a modified build can copy
 * all of them. That is why the identity is not evidence of anything on its own: it names the
 * release someone else has to obtain independently in order to replay the report. The
 * artifact digests are the part that makes that possible - they say which files were served,
 * one by one, so a rebuild of the named release can be compared file by file.
 */

/**
 * Two constants of the build, read with the same `typeof` guard as the build flags: where
 * the DefinePlugin did not run - a unit test, another bundler - they read as "not stated"
 * rather than as a wrong claim.
 *
 * `CHARGY_COMMIT=<full sha>` in the environment of the build is how a release states which
 * commit it was built from; without it the report says so by writing null.
 */
export const buildCommit: string | null =
    typeof __CHARGY_COMMIT__ !== "undefined" ? __CHARGY_COMMIT__ : null;

/** Exact version of the chargy-gui build that is bundled, not the range package.json asks for. */
export const guiVersion: string | null =
    typeof __CHARGY_GUI_VERSION__ !== "undefined" ? __CHARGY_GUI_VERSION__ : null;

export interface ApplicationIdentitySources {

    /** As the release names itself, matched by a service against the releases it knows. */
    readonly name: string;

    readonly version: string;

    /** Full Git commit of the release, or null where the build was not told one. */
    readonly commit: string | null;

    /** Exact version of the view layer that drove this run, or null if the build has none. */
    readonly guiVersion: string | null;

    /** What ran it, e.g. the user agent, or null. See the note on `runtimeDescription` below. */
    readonly runtimeDescription: string | null;

    /** Where the application was served from. */
    readonly origin: string | null;

    readonly artifacts: readonly ApplicationArtifactDigests[];

}

/**
 * A commit as Core accepts it: 40 or 64 lowercase hexadecimal digits. Anything else becomes
 * null rather than a claim nobody can resolve - an abbreviated hash, a tag, a branch name or
 * the placeholder of a build that was never given one.
 */
export function normalizeCommit(raw: unknown): string | null {

    if (typeof raw !== 'string')
        return null;

    const trimmed = raw.trim().toLowerCase();

    return /^[0-9a-f]{40}$|^[0-9a-f]{64}$/.test(trimmed) ? trimmed : null;

}

/**
 * Assembles the claim. Core normalizes and freezes it when the package is created, and
 * rejects a claimed chargy-core version of its own, so only the versions this build really
 * knows are stated here.
 */
export function applicationIdentityInput(sources: ApplicationIdentitySources): IApplicationIdentityInput {

    return {
        application: {
            name:    sources.name,
            version: sources.version,
            commit:  normalizeCommit(sources.commit)
        },
        // chargy-core is added by Core itself, from the build that is actually running.
        components:  sources.guiVersion === null
                         ? []
                         : [ { name: '@open-charging-cloud/chargy-gui', version: sources.guiVersion } ],
        artifacts:   [ ...sources.artifacts ],
        runtime:     {
            kind:        'browser',
            // Nothing said beats a blank claim.
            description: sources.runtimeDescription === null || sources.runtimeDescription.trim() === ''
                             ? null
                             : sources.runtimeDescription
        },
        origin:      sources.origin
    };

}

/**
 * The identity of the application as it is running right now: the assets the page actually
 * loaded, digested one by one, and the versions the build was given.
 *
 * `runtimeDescription` is the user agent. A replay wants to know which engine produced a
 * report, and the string is one every request to the verification service carries anyway -
 * but it is also the most identifying field of the whole identity, and the notice of D6
 * does not name it yet (G17). Whether an identity should carry the full user agent, a
 * reduced form, or nothing at all, is a question for the specification, not for this file.
 */
export async function currentApplicationIdentity(doc:        IntegrityDocumentLike,
                                                 pageHref:   string,
                                                 name:       string,
                                                 version:    string,
                                                 userAgent:  string | null,
                                                 origin:     string | null,
                                                 fetchImpl:  typeof fetch = fetch): Promise<IApplicationIdentityInput> {

    const assets    = collectApplicationIntegrityAssets(doc, pageHref);
    const artifacts = await fetchApplicationArtifacts(assets, pageHref, fetchImpl);

    return applicationIdentityInput({
        name,
        version,
        commit:             buildCommit,
        guiVersion,
        runtimeDescription: userAgent,
        origin,
        artifacts
    });

}
