import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { DOMImplementation } from "@oozcitak/dom";
import {
    longTermKeyId,
    submitForEndorsement,
    type IVerificationServiceConfig,
    type IVerificationServiceResult,
    type ServiceResponse
} from "@open-charging-cloud/chargy-gui";
import {
    openVerificationReport,
    renderVerificationReport
} from "../src/ts/verificationReportPanel";
import { endorseSubmission } from "../build-tools/standInVerificationService.mjs";
import { standInServiceKey, standInTimeServices } from "../src/ts/standInVerificationService";

/**
 * The read path against the flow fixtures of ChargyCore.TS. What is asserted here comes from
 * their `expected.json`, not from this application's own idea of the flow.
 *
 * The path carries no keys, so every signature is shown as unchecked. A refusal is still a
 * refusal: that follows from the signed claim, not from local trust.
 */

const folder = new URL("./fixtures/VerificationReportFlow/", import.meta.url);
const bytesOf = (name: string): Uint8Array => Uint8Array.from(readFileSync(new URL(name, folder)));
const expected = JSON.parse(readFileSync(new URL("expected.json", folder), "utf8")) as
    Record<string, { readonly endorsements?: readonly { readonly differences?: readonly string[] }[] }>;

function createDoc(): Document {
    return new DOMImplementation().createHTMLDocument("ChargyWebApp verification report") as unknown as Document;
}

function signatureRows(root: HTMLElement): HTMLElement[] {
    return Array.from(root.getElementsByTagName("li"))
                .filter(row => row.getAttribute("data-signature") !== null);
}

function sectionOf(root: HTMLElement, name: string): HTMLElement | undefined {
    return Array.from(root.getElementsByTagName("section"))
                .find(section => section.getAttribute("data-section") === name);
}

/**
 * The stand-in as the application reaches it, minus the HTTP hop: the very tool the
 * development build talks to, behind the transport the GUI asks the host for. The key is
 * the one the build pins, so a drift between the two shows up here.
 */
function standInService(options: { readonly refuse?: boolean; readonly stampedAt?: number } = {}):
    IVerificationServiceConfig {
    return {
        operator:  "Stand-in verification service of this development build",
        purpose:   "Exercising the flow",
        serviceKey: standInServiceKey(),
        keySource:  "public TEST KEY",
        endpoint:   "/verification-service/endorse",
        send:       async (submission): Promise<ServiceResponse> => {
            try {
                const answer = await endorseSubmission(submission.evidence, {
                    ...(options.refuse === true ? { refuse: true } : {}),
                    // A round is proof that something existed BEFORE a point in time, so one
                    // stamped at the very instant of evaluation proves nothing yet and Core
                    // reads it as FUTURE_TIME. An answer from this machine arrives inside that
                    // window, which is why these tests stamp a minute ago unless they test it.
                    stampedAt: options.stampedAt ?? Date.now() - 60_000
                });
                return { outcome: "answered", evidence: answer.evidence, reason: answer.note };
            }
            catch (error) {
                return { outcome: "failed", reason: error instanceof Error ? error.message : String(error) };
            }
        },
        timeServices: standInTimeServices
    };
}

describe("verificationReportPanel", () => {

    test("opens an unsigned package a web application created and names it unsigned", () => {

        const review = openVerificationReport(bytesOf("step1-export.vep"));

        expect(review.hasPackage).toBe(true);
        expect(review.hasChain).toBe(false);
        expect(review.manifestSignature).toBe("unsigned");
        expect(review.application?.application.name).toBe("ChargyWebApp");

        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep" });

        expect(root.getAttribute("data-report-kind")).toBe("vep");
        expect(root.getElementsByTagName("section")[0]?.getAttribute("class")).toBe("verificationReview");
        expect(root.textContent).toContain("Prüfbericht");
        expect(root.textContent).toContain("Unsigniert");
        expect(signatureRows(root)).toHaveLength(0);

    });

    test("shows the service signature of a chain as unchecked, because no key is pinned", () => {

        const review = openVerificationReport(bytesOf("step2-endorsed.vepl"));
        expect(review.hasChain).toBe(true);

        const root = renderVerificationReport(review, createDoc(), { language: "en", kind: "vepl" });
        const rows = signatureRows(root);

        expect(rows).toHaveLength(1);
        expect(rows[0]?.getAttribute("data-signature")).toBe("unchecked");
        expect(rows[0]?.getAttribute("data-findings")).toBeNull();
        expect(rows[0]?.textContent).toContain("Verification service");
        expect(rows[0]?.textContent).toContain("Example Open Source Services");

    });

    test("shows a signed refusal as a refusal, with the differences recomputed here", () => {

        const review = openVerificationReport(bytesOf("step2-refused.vepl"));
        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vepl" });
        const row = signatureRows(root)[0];

        expect(row?.getAttribute("data-signature")).toBe("unchecked");
        expect(row?.getAttribute("data-findings")).toBe("differ");
        expect(row?.textContent).toContain("nicht bestätigt");

        for (const path of expected["step2-refused.vepl"]?.endorsements?.[0]?.differences ?? [])
            expect(row?.textContent).toContain(path);

    });

    test("draws the same report in either language, so a switch can redraw it", () => {

        const review = openVerificationReport(bytesOf("step2-endorsed.vepl"));

        const german  = renderVerificationReport(review, createDoc(), { language: "de", kind: "vepl" });
        const english = renderVerificationReport(review, createDoc(), { language: "en", kind: "vepl" });

        expect(german.textContent).toContain("Prüfbericht");
        expect(german.textContent).toContain("Prüfdienst");
        expect(english.textContent).toContain("Verification report");
        expect(english.textContent).toContain("Verification service");
        expect(german.textContent).not.toContain("Verification report");
        expect(english.textContent).not.toContain("Prüfbericht");

    });

    test("names the algorithm in the digest, never in the label", () => {

        const review = openVerificationReport(bytesOf("step1-export.vep"));
        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep" });

        for (const label of Array.from(root.getElementsByTagName("dt")))
            expect(label.textContent).not.toMatch(/SHA-\d/u);

        expect(root.textContent).toContain("SHA-256:" + review.decisionLog.reportSha256);

    });

    test("refuses a file that is not a report at all", () => {
        expect(() => openVerificationReport(Uint8Array.from([ 1, 2, 3, 4 ]))).toThrow();
    });

    test("without a service there is no notice at all, and nothing could be sent", () => {

        const review = openVerificationReport(bytesOf("step1-export.vep"));
        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep" });

        expect(sectionOf(root, "submissionNotice")).toBeUndefined();
        expect(sectionOf(root, "serviceResult")).toBeUndefined();

    });

    describe("with the stand-in verification service of a development build", () => {

        test("names what leaves the device, and against which key the answer is checked", () => {

            const service = standInService();
            const review = openVerificationReport(bytesOf("step1-export.vep"));
            const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep", service });
            const notice = sectionOf(root, "submissionNotice");

            expect(notice?.textContent).toContain("Das vollständige Prüfpaket");
            expect(notice?.textContent).toContain("Stand-in verification service of this development build");
            // Grouped, as the GUI shows a thumbprint, so it can be compared by eye.
            expect(notice?.textContent).toContain(longTermKeyId(service.serviceKey).slice(0, 8));
            expect(Array.from(notice?.getElementsByTagName("button") ?? [])
                        .map(button => button.getAttribute("data-action"))).toStrictEqual([ "submit" ]);

        });

        test("sends the package and shows the signed confirmation, checked against the pinned key",
             async () => {

            const service = standInService();
            const review = openVerificationReport(bytesOf("step1-export.vep"));
            const result: IVerificationServiceResult = await submitForEndorsement(review, service);

            expect(result.outcome).toBe("endorsed");
            expect(result.signature).toBe("verified");
            expect(result.samePackage).toBe(true);
            expect(result.signedBy).toBe(longTermKeyId(service.serviceKey));
            expect(result.claim?.replay?.findingsMatch).toBe(true);
            // The stand-in replays with the same implementation, which no other one would match.
            expect(result.claim?.replay?.reportMatches).toBe(true);
            expect(result.differences).toStrictEqual([]);
            // The time round the stand-in fetched, weighed against the time services of G14.
            expect(result.time?.preservation).toBe("preserved");
            expect(result.timeError).toBeNull();

            const root = renderVerificationReport(review, createDoc(),
                                                  { language: "de", kind: "vep", service, serviceResult: result });
            const answer = sectionOf(root, "serviceResult");

            expect(answer?.getAttribute("data-signed")).toBe("yes");
            expect(answer?.textContent).toContain("Vom Prüfdienst signiert");
            expect(answer?.textContent).toContain("Stand-in time stamp service");
            // The notice is gone: the package was sent, there is nothing left to confirm.
            expect(sectionOf(root, "submissionNotice")).toBeUndefined();
            // The answer wrapped the package, so the chain is now shown with a checked signature.
            expect(signatureRows(root).map(row => row.getAttribute("data-signature"))).toStrictEqual([ "verified" ]);

        });

        test("shows a signed refusal as a refusal, with what the service found instead", async () => {

            const review = openVerificationReport(bytesOf("step1-export.vep"));
            const result = await submitForEndorsement(review, standInService({ refuse: true }));

            expect(result.outcome).toBe("refused");
            expect(result.signature).toBe("verified");
            expect(result.claim?.replay?.findingsMatch).toBe(false);
            expect(result.report).not.toBeNull();
            expect(result.differences.length).toBeGreaterThan(0);

            const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep",
                                                                        service: standInService(), serviceResult: result });
            const answer = sectionOf(root, "serviceResult");

            expect(answer?.getAttribute("data-outcome")).toBe("refused");
            expect(answer?.getAttribute("data-signed")).toBe("no");
            expect(answer?.textContent).toContain("Der Prüfdienst hat eine Ablehnung signiert");
            for (const path of result.differences)
                expect(sectionOf(root, "serviceDifferences")?.textContent).toContain(path);

        });

        test("a chain that already carries a time round cannot be endorsed again, and says so",
             async () => {

            const review = openVerificationReport(bytesOf("step2-endorsed.vepl"));
            const result = await submitForEndorsement(review, standInService());

            expect(result.outcome).toBe("failed");
            expect(result.signature).toBe("missing");
            expect(result.reason).toMatch(/already carries a time round/u);

            const root = renderVerificationReport(review, createDoc(),
                                                  { language: "en", kind: "vepl", service: standInService(),
                                                    serviceResult: result });
            const answer = sectionOf(root, "serviceResult");

            expect(answer?.getAttribute("data-outcome")).toBe("failed");
            expect(answer?.textContent).toContain("Report without a service signature");
            expect(answer?.textContent).toMatch(/already carries a time round/u);

        });

        /**
         * Not a defect of this application: a time round proves that something existed BEFORE a
         * point in time, so a round whose attested instant lies after the evaluation proves
         * nothing yet. A service whose clock runs ahead of the page's - or one on this very
         * machine, answering inside the uncertainty its round declares - produces exactly that,
         * and the view then says the time evidence is broken, which reads as a verdict about
         * the evidence rather than as "too fresh to say". Reported as a finding.
         */
        test("a round from a clock ahead of this one is not yet proof", async () => {

            const review = openVerificationReport(bytesOf("step1-export.vep"));
            const result = await submitForEndorsement(review, standInService({ stampedAt: Date.now() + 5_000 }));

            expect(result.outcome).toBe("endorsed");
            expect(result.signature).toBe("verified");
            expect(result.time?.preservation).toBe("broken");
            expect(result.time?.timeDecisions.map(decision => decision.reason)).toContain("FUTURE_TIME");

        });

        test("draws the answer in either language too", async () => {

            const service = standInService();
            const review = openVerificationReport(bytesOf("step1-export.vep"));
            const result = await submitForEndorsement(review, service);

            const german  = renderVerificationReport(review, createDoc(),
                                                     { language: "de", kind: "vep", service, serviceResult: result });
            const english = renderVerificationReport(review, createDoc(),
                                                     { language: "en", kind: "vep", service, serviceResult: result });

            expect(german.textContent).toContain("Vom Prüfdienst signiert");
            expect(english.textContent).toContain("Signed by the verification service");
            expect(german.textContent).not.toContain("Signed by the verification service");

        });

    });

});
