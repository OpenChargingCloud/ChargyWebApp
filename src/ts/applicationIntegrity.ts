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

const chargyStylesheetPattern = /(^|\/)css\/chargy(?:\.[0-9a-f]+)?\.css$/i;
const chargyBundleScriptPattern = /(^|\/)chargyWebApp-bundle(?:\.[0-9a-f]+)?\.js$/i;
const contentHashedAssetPattern = /\.[0-9a-f]{8,}\.(js|css)$/i;

export interface IntegrityDocumentLike {
    querySelectorAll(selector: string): Iterable<{ getAttribute(name: string): string | null }>;
}

function sameOriginAssetPath(rawAttribute: string | null,
                             pageURL: URL,
                             pattern: RegExp): string | undefined {

    if (rawAttribute === null)
        return undefined;

    const trimmed = rawAttribute.trim();
    if (trimmed === "")
        return undefined;

    try
    {
        const resolved = new URL(trimmed, pageURL);
        if (resolved.origin !== pageURL.origin)
            return undefined;

        if (!pattern.test(resolved.pathname))
            return undefined;

        return resolved.origin + resolved.pathname;
    }
    catch
    {
        return undefined;
    }

}

/**
 * Collects the active same-origin application assets referenced by the running
 * page so integrity hashing works identically with content-hashed production
 * bundles and unhashed development builds.
 */
export function collectApplicationIntegrityAssets(doc: IntegrityDocumentLike,
                                                  pageHref: string): string[] {

    const pageURL = new URL(pageHref);
    const indexURL = new URL("index.html", pageURL);
    const entryIndex = indexURL.origin + indexURL.pathname;

    const stylesheets = new Set<string>();
    for (const element of doc.querySelectorAll("link[rel='stylesheet'][href]"))
    {
        const asset = sameOriginAssetPath(element.getAttribute("href"), pageURL, chargyStylesheetPattern);
        if (asset !== undefined)
            stylesheets.add(asset);
    }

    const scripts = new Set<string>();
    for (const element of doc.querySelectorAll("script[src]"))
    {
        const asset = sameOriginAssetPath(element.getAttribute("src"), pageURL, chargyBundleScriptPattern);
        if (asset !== undefined)
            scripts.add(asset);
    }

    return [
        entryIndex,
        ...[ ...stylesheets ].sort((left, right) => left.localeCompare(right)),
        ...[ ...scripts ].sort((left, right) => left.localeCompare(right))
    ];

}

export function isContentHashedAsset(assetURL: string): boolean {

    try
    {
        const parsed = new URL(assetURL, "https://local.invalid/");
        return contentHashedAssetPattern.test(parsed.pathname);
    }
    catch
    {
        return false;
    }

}

function bytesToHex(bytes: Uint8Array): string {

    let hex = "";
    for (const byte of bytes)
        hex += byte.toString(16).padStart(2, "0");
    return hex;

}

function concatenateDigestBuffers(buffers: readonly ArrayBuffer[]): Uint8Array<ArrayBuffer> {

    const totalLength = buffers.reduce((sum, buffer) => sum + buffer.byteLength, 0);
    const combined = new Uint8Array(new ArrayBuffer(totalLength));

    let offset = 0;
    for (const buffer of buffers)
    {
        combined.set(new Uint8Array(buffer), offset);
        offset += buffer.byteLength;
    }

    return combined;

}

/**
 * Computes the combined SHA-512 hash over the active application assets.
 * Unhashed entry files (such as index.html) are always revalidated with
 * `cache: "no-cache"`, while content-hashed JS/CSS bundles can safely reuse
 * immutable browser caches.
 */
export async function computeApplicationSHA512(assetURLs: readonly string[],
                                               fetchImpl: typeof fetch = fetch): Promise<string> {

    if (assetURLs.length === 0)
        throw new Error("No application assets available for integrity hashing");

    const fileHashes = await Promise.all(assetURLs.map(async assetURL => {
        const response = await fetchImpl(assetURL, {
            cache:       isContentHashedAsset(assetURL) ? "default" : "no-cache",
            credentials: "same-origin"
        });

        if (!response.ok)
            throw new Error(`Failed to fetch application asset ${assetURL}: HTTP ${response.status}`);

        const bytes = await response.arrayBuffer();
        return crypto.subtle.digest("SHA-512", bytes);
    }));

    const combined = concatenateDigestBuffers(fileHashes);
    const finalDigest = await crypto.subtle.digest("SHA-512", combined);

    return bytesToHex(new Uint8Array(finalDigest));

}

export function normalizeSHA512(hash: string): string {
    return hash.replace(/^0x/i, "").replace(/\s/g, "").toLowerCase();
}

/**
 * What comparing a delivery with the published build came out as.
 *
 * Deliberately four cases and not a boolean: a published value that could not be fetched,
 * found or read is not a value that differs, and a check value this application failed to
 * compute says nothing about the files either. A boolean answers all three with `false`.
 */
export type VersionCheckOutcome = "matches" | "differs" | "noPublishedValue" | "notComputed";

export function versionCheckOutcome(localHash:     string,
                                    publishedHash: string | undefined): VersionCheckOutcome {

    if (normalizeSHA512(localHash) === "")
        return "notComputed";

    if (publishedHash === undefined || publishedHash === "")
        return "noPublishedValue";

    return hashesMatch(localHash, publishedHash) ? "matches" : "differs";

}

export function hashesMatch(localHash: string,
                            remoteHash: string | undefined): boolean {

    if (remoteHash === undefined)
        return false;

    const normalizedLocal = normalizeSHA512(localHash);
    const normalizedRemote = normalizeSHA512(remoteHash);

    return normalizedLocal !== "" && normalizedLocal === normalizedRemote;

}

export function formatSHA512Groups(hash: string): string {
    return hash.match(/.{1,8}/g)?.join(" ") ?? "";
}

export function buildVersionInfoURL(versionsURL: string,
                                    appVersion: string): string {

    const trimmedBase = versionsURL.replace(/\/+$/, "");
    return trimmedBase + "/" + encodeURIComponent(appVersion);

}


//#region Per-file digests of the served assets, for an application identity

/**
 * One delivered file of this build, as Core's `IApplicationArtifact` wants it: a relative
 * path, the byte count and both digests. The combined SHA-512 above answers "is this the
 * release it claims to be"; these answer "which files is that, one by one", which is what
 * someone rebuilding the release compares against.
 */
export interface ApplicationArtifactDigests {
    readonly path:   string;
    readonly bytes:  number;
    readonly sha256: string;
    readonly sha512: string;
}

/**
 * The path of an asset relative to the page that loaded it, which is the only form Core
 * accepts: no leading slash, forward slashes, and no empty, `.` or `..` segment. The origin
 * is a field of its own in the identity, and a deployment under a sub-path keeps the same
 * relative paths as one at the root, so two deployments of one release stay comparable.
 */
export function applicationArtifactPath(assetURL: string,
                                        pageHref: string): string {

    const pageURL  = new URL(pageHref);
    const baseDir  = new URL("./", pageURL).pathname;
    const assetPath = new URL(assetURL, pageURL).pathname;

    const relative = assetPath.startsWith(baseDir)
                         ? assetPath.slice(baseDir.length)
                         : assetPath.replace(/^\/+/, "");

    // Core rejects such a path when the package is created. Failing here says which asset
    // is at fault, instead of letting a whole report fail with a path out of context.
    if (relative === "" || relative.split("/").some(segment => segment === "" || segment === "." || segment === ".."))
        throw new Error(`Application asset ${assetURL} has no usable relative path below ${pageHref}`);

    return relative;

}

function hexOf(digest: ArrayBuffer): string {
    return bytesToHex(new Uint8Array(digest));
}

/**
 * Fetches every active asset once and digests it twice. Caching follows the rule of the
 * combined hash above: a content-hashed bundle may come from the immutable browser cache,
 * an unhashed entry file is always revalidated.
 */
export async function fetchApplicationArtifacts(assetURLs: readonly string[],
                                                pageHref: string,
                                                fetchImpl: typeof fetch = fetch): Promise<ApplicationArtifactDigests[]> {

    if (assetURLs.length === 0)
        throw new Error("No application assets available for an application identity");

    return Promise.all(assetURLs.map(async assetURL => {

        const path     = applicationArtifactPath(assetURL, pageHref);
        const response = await fetchImpl(assetURL, {
            cache:       isContentHashedAsset(assetURL) ? "default" : "no-cache",
            credentials: "same-origin"
        });

        if (!response.ok)
            throw new Error(`Failed to fetch application asset ${assetURL}: HTTP ${response.status}`);

        const bytes = await response.arrayBuffer();

        return {
            path,
            bytes:  bytes.byteLength,
            sha256: hexOf(await crypto.subtle.digest("SHA-256", bytes)),
            sha512: hexOf(await crypto.subtle.digest("SHA-512", bytes))
        };

    }));

}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {

    const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));

    for (let index = 0; index < bytes.length; index++)
        bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);

    return bytes;

}

/**
 * The value of the **version check**, `computeApplicationSHA512`, derived from the per-file
 * digests instead of from the files. Both are in the identity of a report, so a test compares
 * them: were they ever to drift apart, the report would state one build and the version check
 * another, and nothing in the running application would say which.
 *
 * Not a build digest, which is why it is not called one. It answers "are these delivered bytes
 * the build published under this version" - its counterpart is published, and signed, per
 * version at `versions/<version>`, so its byte form is not ours to change. The question "which
 * files does this build consist of" is answered by Core's `applicationBuildDigest`, over the
 * same files in a form specified for everyone: canonical JSON of the list sorted by path. Two
 * questions, two values, and they are never equal - this one even changes with the order the
 * page loaded the files.
 */
export async function versionCheckHashOfArtifacts(artifacts: readonly ApplicationArtifactDigests[]): Promise<string> {

    const combined = concatenateDigestBuffers(
                         artifacts.map(artifact => hexToBytes(artifact.sha512).buffer)
                     );

    return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-512", combined)));

}

//#endregion
