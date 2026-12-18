import { describe, expect, test } from "vitest";
import { normalizeApplicationIdentity } from "@open-charging-cloud/chargy-gui";
import corePackage from "@open-charging-cloud/chargy-gui/core/package.json" with { type: "json" };
import {
    applicationIdentityInput,
    currentApplicationIdentity,
    normalizeCommit,
    type ApplicationIdentitySources
} from "../src/ts/applicationIdentity";
import type { IntegrityDocumentLike } from "../src/ts/applicationIntegrity";

/**
 * What this application claims about itself in a report. The claims are checked against the
 * one judge that matters: Core, which normalizes and freezes the identity when a package is
 * created. An identity Core rejects would fail at the end of a report, with the loaded files
 * already hashed, so it is checked here instead.
 */

const coreVersion = (corePackage as { readonly version: string }).version;

function fakeDocument(links: readonly string[],
                      scripts: readonly string[]): IntegrityDocumentLike {

    return {
        querySelectorAll(selector: string): Array<{ getAttribute(name: string): string | null }> {
            if (selector.startsWith("link"))
                return links.map(href => ({ getAttribute: (name: string): string | null => (name === "href" ? href : null) }));
            if (selector.startsWith("script"))
                return scripts.map(src => ({ getAttribute: (name: string): string | null => (name === "src" ? src : null) }));
            return [];
        }
    };

}

function fakeFetch(files: ReadonlyMap<string, string>): typeof fetch {

    return async (input): Promise<Response> => {
        await Promise.resolve();
        const url  = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const body = files.get(url);
        return body === undefined
                   ? new Response(null, { status: 404 })
                   : new Response(body, { status: 200 });
    };

}

const sources = (overrides: Partial<ApplicationIdentitySources> = {}): ApplicationIdentitySources => ({
    name:               "ChargyWebApp",
    version:            "1.6.0",
    commit:             null,
    guiVersion:         "0.8.1",
    runtimeDescription: "Mozilla/5.0 (probe)",
    origin:             "https://chargy.charging.cloud",
    artifacts:          [],
    ...overrides
});

describe("applicationIdentity", () => {

    test("accepts only a full commit hash and states none otherwise", () => {

        expect(normalizeCommit("0123456789ABCDEF0123456789abcdef01234567")).toBe("0123456789abcdef0123456789abcdef01234567");
        expect(normalizeCommit(" " + "a".repeat(64) + " ")).toBe("a".repeat(64));

        // An abbreviated hash, a tag, a branch or the placeholder of a build that was never
        // told one: all of them name a commit nobody else can resolve.
        expect(normalizeCommit("abc1234")).toBeNull();
        expect(normalizeCommit("v1.6.0")).toBeNull();
        expect(normalizeCommit("a".repeat(41))).toBeNull();
        expect(normalizeCommit("z".repeat(40))).toBeNull();
        expect(normalizeCommit(undefined)).toBeNull();
        expect(normalizeCommit(null)).toBeNull();

    });

    test("claims chargy-gui but never chargy-core, which Core states itself", () => {

        const identity = normalizeApplicationIdentity(applicationIdentityInput(sources()), coreVersion);

        expect(identity.components).toEqual([
            { name: "@open-charging-cloud/chargy-core", version: coreVersion },
            { name: "@open-charging-cloud/chargy-gui",  version: "0.8.1" }
        ]);

        // A build that does not know the exact version claims nothing instead of a range.
        const withoutGui = normalizeApplicationIdentity(applicationIdentityInput(sources({ guiVersion: null })), coreVersion);
        expect(withoutGui.components).toEqual([ { name: "@open-charging-cloud/chargy-core", version: coreVersion } ]);

    });

    test("collects the served assets as artifacts Core accepts", async () => {

        const files = new Map<string, string>([
            [ "https://chargy.charging.cloud/index.html", "<html>index</html>" ],
            [ "https://chargy.charging.cloud/css/chargy.a1b2c3d4e5f6.css", "body{color:black}" ],
            [ "https://chargy.charging.cloud/chargyWebApp-bundle.0123456789ab.js", "console.log('ok');" ]
        ]);

        const input = await currentApplicationIdentity(
                          fakeDocument([ "css/chargy.a1b2c3d4e5f6.css" ], [ "chargyWebApp-bundle.0123456789ab.js" ]),
                          "https://chargy.charging.cloud/index.html",
                          "ChargyWebApp",
                          "1.6.0",
                          "Mozilla/5.0 (probe)",
                          "https://chargy.charging.cloud",
                          fakeFetch(files)
                      );

        const identity = normalizeApplicationIdentity(input, coreVersion);

        expect(identity.artifacts.map(artifact => artifact.path)).toEqual([
            "chargyWebApp-bundle.0123456789ab.js",
            "css/chargy.a1b2c3d4e5f6.css",
            "index.html"
        ]);
        expect(identity.artifacts.map(artifact => artifact.bytes)).toEqual([ 18, 17, 18 ]);
        for (const artifact of identity.artifacts)
        {
            expect(artifact.sha256).toMatch(/^[0-9a-f]{64}$/);
            expect(artifact.sha512).toMatch(/^[0-9a-f]{128}$/);
        }

        expect(identity.application).toEqual({ name: "ChargyWebApp", version: "1.6.0", commit: null });
        expect(identity.runtime).toEqual({ kind: "browser", description: "Mozilla/5.0 (probe)" });
        expect(identity.origin).toBe("https://chargy.charging.cloud");

    });

    test("states no runtime description rather than an empty one", () => {

        expect(applicationIdentityInput(sources({ runtimeDescription: "   " })).runtime.description).toBeNull();
        expect(normalizeApplicationIdentity(
                   applicationIdentityInput(sources({ runtimeDescription: null })), coreVersion
               ).runtime.description).toBeNull();

    });

    test("a deployment under a sub-path keeps the same relative paths as one at the root", async () => {

        const files = new Map<string, string>([
            [ "https://example.org/apps/chargy/index.html", "<html>index</html>" ],
            [ "https://example.org/apps/chargy/css/chargy.css", "body{color:black}" ],
            [ "https://example.org/apps/chargy/chargyWebApp-bundle.js", "console.log('ok');" ]
        ]);

        const input = await currentApplicationIdentity(
                          fakeDocument([ "css/chargy.css" ], [ "chargyWebApp-bundle.js" ]),
                          "https://example.org/apps/chargy/index.html",
                          "ChargyWebApp",
                          "1.6.0",
                          null,
                          "https://example.org",
                          fakeFetch(files)
                      );

        expect(input.artifacts?.map(artifact => artifact.path)).toEqual([
            "index.html",
            "css/chargy.css",
            "chargyWebApp-bundle.js"
        ]);

    });

});
