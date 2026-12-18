import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { longTermKeyId, verifyEvidenceEndorsements } from "@open-charging-cloud/chargy-gui";
import {
    assertAnswerExtends, endorseSubmission, readReleaseReference, standInPublicKeys
} from "../build-tools/standInVerificationService.mjs";
import {
    readStandInAnswer,
    standInServiceConfig,
    standInServiceKey,
    standInTimeAuthorityKey
} from "../src/ts/standInVerificationService";

/**
 * The stand-in of decision D1 and the key this build pins for it.
 *
 * The point of these tests is the seam: the application pins a key it was given beforehand,
 * and the service signs with one of its own. If the two ever drift apart, every answer would
 * come back as `unknownSigner` in the running application and nowhere else - so they are
 * compared here instead, against the very tool the development build talks to.
 */

const folder  = new URL("./fixtures/VerificationReportFlow/", import.meta.url);
const bytesOf = (name: string): Uint8Array => Uint8Array.from(readFileSync(new URL(name, folder)));

describe("standInVerificationService", () => {

    test("the application pins exactly the keys the stand-in signs with", () => {

        const keys = standInPublicKeys();

        expect(longTermKeyId(standInServiceKey())).toBe(keys.service.keyId);
        expect(longTermKeyId(standInTimeAuthorityKey())).toBe(keys.timeAuthority.keyId);

        // The fingerprints the source comments name, so a changed key cannot pass unnoticed.
        expect(keys.service.keyId).toBe("ac18ed399979db8495491a245135959600edbe2f04ca310e76500b7838461b16");
        expect(keys.timeAuthority.keyId).toBe("cd6205f9c0baea8e3db6e16994301345c71743dd99b8e3268e05d6d863d682ce");

    });

    test("a build that was not told to carry a service carries none", () => {
        // __CHARGY_STANDIN_VERIFICATION_SERVICE__ is undefined outside webpack, which reads as "no".
        expect(standInServiceConfig(key => key)).toBeNull();
    });

    test("confirms a package whose archived policy it approves", async () => {

        const answer = await endorseSubmission(bytesOf("step1-export.vep"));

        expect(answer.isChain).toBe(false);
        expect(answer.policyDigest).toBe("03edab15e0f46cc45bc8a92327c172633bf9aff7c944c21c2bcc481daea0fbe0");
        expect(answer.reproduction.findingsMatch).toBe(true);
        expect(answer.reproduction.policyMatches).toBe(true);
        expect(answer.evidence.byteLength).toBeGreaterThan(0);

    });

    test("refuses with its own settings when asked, and says what it found instead", async () => {

        const answer = await endorseSubmission(bytesOf("step1-export.vep"), { refuse: true });

        expect(answer.reproduction.findingsMatch).toBe(false);
        expect(answer.reproduction.differences.length).toBeGreaterThan(0);
        expect(answer.note).toContain("settings of the service");

    });

    test("a policy it does not approve is replayed with its own settings, never confirmed", async () => {

        const answer = await endorseSubmission(bytesOf("step1-export.vep"), { approved: [] });

        expect(answer.reproduction.findingsMatch).toBe(false);
        expect(answer.note).toContain("not one this service approves");

    });

    /**
     * A time round wraps the chain in parallel and `appendEvidenceEndorsement` refuses such an
     * archive, so a second opinion on an already answered package cannot be had at all. The
     * stand-in says so rather than failing somewhere deeper; see documentation/VerificationReports.md.
     */
    test("names the release it found and the document it consulted", async () => {

        const answer = await endorseSubmission(bytesOf("step1-export.vep"));
        const check  = verifyEvidenceEndorsements(answer.evidence, { endorsers: [] })
                           .endorsements[0]?.claim.applicationCheck;

        // The identity of that package is in the reference, so the service names the release
        // itself - a reader sees which build was meant without fetching anything.
        expect(check?.result).toBe("knownRelease");
        expect(check?.release).toMatchObject({ name: "ChargyWebApp", version: "1.6.0", commit: null });
        expect(check?.release?.artifacts.map(a => a.path)).toEqual([ "assets/index.js" ]);

        // The link is where the document is published; the digest is what identifies it. The
        // link alone proves nothing, which is why both travel in the endorsement.
        expect(check?.reference.uri).toBe(readReleaseReference().published);
        expect(check?.reference.digest).toMatch(/^SHA-512:[0-9a-f]{128}$/u);

    });

    test("says unknownRelease when its reference holds no matching build", async () => {

        const reference = readReleaseReference();
        const listed    = reference.releases[0];
        if (!listed) throw new Error("The reference document lists no release");
        const other     = { ...reference, releases: [ { ...listed, version: "9.9.9" } ] };
        const answer    = await endorseSubmission(bytesOf("step1-export.vep"), { reference: other });
        const check     = verifyEvidenceEndorsements(answer.evidence, { endorsers: [] })
                              .endorsements[0]?.claim.applicationCheck;

        // No release is named, but the reference still is: a reader can see what was searched.
        expect(check?.result).toBe("unknownRelease");
        expect(check?.release).toBeNull();
        expect(check?.reference.uri).toBe(reference.published);

    });

    test("refuses a chain that already carries a time round, in words", async () => {
        await expect(endorseSubmission(bytesOf("step2-endorsed.vepl")))
            .rejects.toThrow(/already carries a time round/u);
    });

    /**
     * The service asks of its own answer what the application asks of it: did this keep
     * everything that was sent? It cannot fail while Core appends correctly, which is the
     * point - so the guard is called here with a pair that does not extend, the only way to
     * see that it would catch one.
     */
    test("checks its own answer against what it was handed", async () => {

        const submitted = bytesOf("step1-export.vep");
        const answer    = await endorseSubmission(submitted);

        // What the service actually returned extends the submission, both steps included.
        expect(() => { assertAnswerExtends(submitted, answer.evidence, "answering"); }).not.toThrow();

        // An answer that is the bare package again has lost the signature and the round.
        expect(() => { assertAnswerExtends(answer.evidence, submitted, "answering"); })
            .toThrow(/dropped or replaced an entry/u);

        // Two different answers to the same submission: neither extends the other.
        const other = await endorseSubmission(submitted, { refuse: true });
        expect(() => { assertAnswerExtends(answer.evidence, other.evidence, "answering"); })
            .toThrow(/dropped or replaced an entry/u);

        // An archive around other bytes cannot be compared at all, and says so as such.
        expect(() => { assertAnswerExtends(submitted, bytesOf("step2-wrong-package.vepl"), "answering"); })
            .toThrow(/cannot be read/u);

    });

    describe("the answer of the transport", () => {

        test("passes the archive on, with the service's own words as its message", async () => {

            const response = new Response(Uint8Array.from([ 1, 2, 3 ]), {
                status: 200, headers: { "x-chargy-service-note": "Replayed with the archived policy." }
            });

            expect(await readStandInAnswer(response)).toStrictEqual({
                outcome:  "answered",
                evidence: new Uint8Array([ 1, 2, 3 ]),
                reason:   "Replayed with the archived policy."
            });

        });

        test("reports a refusal of the service itself as a failure to answer, with its reason", async () => {

            const response = new Response(JSON.stringify({ reason: "This chain already carries a time round." }),
                                          { status: 409 });

            expect(await readStandInAnswer(response)).toStrictEqual({
                outcome: "failed",
                reason:  "This chain already carries a time round."
            });

        });

        test("keeps a status that says nothing readable", async () => {
            expect(await readStandInAnswer(new Response("", { status: 502 })))
                .toStrictEqual({ outcome: "failed", reason: "HTTP 502" });
        });

    });

});
