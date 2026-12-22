import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { DOMImplementation } from "@oozcitak/dom";
import coreI18n from "@open-charging-cloud/chargy-gui/i18n.json";
import {
    applicationBuildDigest,
    longTermKeyId,
    submitForEndorsement,
    type IApplicationIdentityInput,
    type IFileInfo,
    type IVerificationServiceConfig,
    type IVerificationServiceResult,
    type ReviewExport,
    type ServiceResponse
} from "@open-charging-cloud/chargy-gui";
import {
    createVerificationReport,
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

/** A charge transparency record as the application loads it, with its original bytes. */
function loadedFile(): IFileInfo {
    const name = "chargeIT-Testdata-02.chargy";
    return {
        name,
        path: "file://" + name,
        type: "application/json",
        data: Uint8Array.from(readFileSync(new URL("../chargeIT/" + name, folder)))
    };
}

/** What the application says about itself; the real one is built from the running page. */
const testIdentity: IApplicationIdentityInput = {
    application: { name: "ChargyWebApp", version: "1.6.0", commit: null },
    components:  [ { name: "@open-charging-cloud/chargy-gui", version: "0.9.0" } ],
    artifacts:   [ { path:   "index.html",
                     bytes:  18,
                     sha256: "03177744232ae062e284caf9ef78e6b5816c6e64786a6d010879e4d1c70d30c1",
                     sha512: "f".repeat(128) } ],
    runtime:     { kind: "browser", description: "Mozilla/5.0 (probe)" },
    origin:      "https://chargy.charging.cloud"
};

const createdAt = new Date("2026-12-18T09:00:00.000Z");

function createDoc(): Document {
    return new DOMImplementation().createHTMLDocument("ChargyWebApp verification report") as unknown as Document;
}

function actionButtons(root: HTMLElement): string[] {
    return Array.from(root.getElementsByTagName("button"))
                .map(button => button.getAttribute("data-action"))
                .filter((name): name is string => name !== null);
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

        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep", origin: "opened" });

        expect(root.getAttribute("data-report-kind")).toBe("vep");
        expect(root.getElementsByTagName("section")[0]?.getAttribute("class")).toBe("verificationReview");
        expect(root.textContent).toContain("Prüfbericht");
        expect(root.textContent).toContain("Unsigniert");
        expect(signatureRows(root)).toHaveLength(0);

    });

    test("shows the service signature of a chain as unchecked, because no key is pinned", () => {

        const review = openVerificationReport(bytesOf("step2-endorsed.vepl"));
        expect(review.hasChain).toBe(true);

        const root = renderVerificationReport(review, createDoc(), { language: "en", kind: "vepl", origin: "opened" });
        const rows = signatureRows(root);

        expect(rows).toHaveLength(1);
        expect(rows[0]?.getAttribute("data-signature")).toBe("unchecked");
        expect(rows[0]?.getAttribute("data-findings")).toBeNull();
        expect(rows[0]?.textContent).toContain("Verification service");
        expect(rows[0]?.textContent).toContain("Example Open Source Services");

    });

    test("shows a signed refusal as a refusal, with the differences recomputed here", () => {

        const review = openVerificationReport(bytesOf("step2-refused.vepl"));
        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vepl", origin: "opened" });
        const row = signatureRows(root)[0];

        expect(row?.getAttribute("data-signature")).toBe("unchecked");
        expect(row?.getAttribute("data-findings")).toBe("differ");
        expect(row?.textContent).toContain("nicht bestätigt");

        for (const path of expected["step2-refused.vepl"]?.endorsements?.[0]?.differences ?? [])
            expect(row?.textContent).toContain(path);

    });

    test("draws the same report in either language, so a switch can redraw it", () => {

        const review = openVerificationReport(bytesOf("step2-endorsed.vepl"));

        const german  = renderVerificationReport(review, createDoc(), { language: "de", kind: "vepl", origin: "opened" });
        const english = renderVerificationReport(review, createDoc(), { language: "en", kind: "vepl", origin: "opened" });

        expect(german.textContent).toContain("Prüfbericht");
        expect(german.textContent).toContain("Prüfdienst");
        expect(english.textContent).toContain("Verification report");
        expect(english.textContent).toContain("Verification service");
        expect(german.textContent).not.toContain("Verification report");
        expect(english.textContent).not.toContain("Prüfbericht");

    });

    test("names the algorithm in the digest, never in the label", () => {

        const review = openVerificationReport(bytesOf("step1-export.vep"));
        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep", origin: "opened" });

        for (const label of Array.from(root.getElementsByTagName("dt")))
            expect(label.textContent).not.toMatch(/SHA-\d/u);

        expect(root.textContent).toContain("SHA-256:" + review.decisionLog.reportSha256);

    });

    test("refuses a file that is not a report at all", () => {
        expect(() => openVerificationReport(Uint8Array.from([ 1, 2, 3, 4 ]))).toThrow();
    });

    test("without a service there is no notice at all, and nothing could be sent", () => {

        const review = openVerificationReport(bytesOf("step1-export.vep"));
        const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep", origin: "opened" });

        expect(sectionOf(root, "submissionNotice")).toBeUndefined();
        expect(sectionOf(root, "serviceResult")).toBeUndefined();

    });

    describe("with the stand-in verification service of a development build", () => {

        test("names what leaves the device, and against which key the answer is checked", () => {

            const service = standInService();
            const review = openVerificationReport(bytesOf("step1-export.vep"));
            const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep", origin: "opened", service });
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
                                                  { language: "de", kind: "vep", origin: "opened", service, serviceResult: result });
            const answer = sectionOf(root, "serviceResult");

            expect(answer?.getAttribute("data-signed")).toBe("yes");
            expect(answer?.textContent).toContain("Vom Prüfdienst signiert");
            expect(answer?.textContent).toContain("Stand-in time stamp service");
            // The notice is gone: the package was sent, there is nothing left to confirm.
            expect(sectionOf(root, "submissionNotice")).toBeUndefined();
            // The answer wrapped the package, so the chain is now shown with a checked signature.
            expect(signatureRows(root).map(row => row.getAttribute("data-signature"))).toStrictEqual([ "verified" ]);

            // What the service says about the identity: the release it found by name and
            // version, the document it consulted, and that the link alone proves nothing.
            // Asserted on the rendered text because a view built against an older chargy-gui
            // printed "[object Object]" here and every test still passed.
            expect(result.claim?.applicationCheck?.result).toBe("knownRelease");
            expect(answer?.textContent).toContain("ChargyWebApp · 1.6.0");
            expect(answer?.textContent).toContain("https://releases.example.org/chargy-webapp/1.6.0/release.json");
            expect(answer?.textContent).toContain("Der Link allein belegt nichts");
            expect(answer?.textContent).not.toContain("[object Object]");
            expect(answer?.textContent).toContain("assets/index.js");
            expect(answer?.textContent).toMatch(/SHA-256:145b87d3/u);

        });

        test("shows a signed refusal as a refusal, with what the service found instead", async () => {

            const review = openVerificationReport(bytesOf("step1-export.vep"));
            const result = await submitForEndorsement(review, standInService({ refuse: true }));

            expect(result.outcome).toBe("refused");
            expect(result.signature).toBe("verified");
            expect(result.claim?.replay?.findingsMatch).toBe(false);
            expect(result.report).not.toBeNull();
            expect(result.differences.length).toBeGreaterThan(0);

            const root = renderVerificationReport(review, createDoc(), { language: "de", kind: "vep", origin: "opened",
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
                                                  { language: "en", kind: "vepl", origin: "opened", service: standInService(),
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
                                                     { language: "de", kind: "vep", origin: "opened", service, serviceResult: result });
            const english = renderVerificationReport(review, createDoc(),
                                                     { language: "en", kind: "vep", origin: "opened", service, serviceResult: result });

            expect(german.textContent).toContain("Vom Prüfdienst signiert");
            expect(english.textContent).toContain("Signed by the verification service");
            expect(german.textContent).not.toContain("Signed by the verification service");

        });

    });


    //#region Creating a report over the files that were checked

    describe("created reports", () => {

        test("packages a fresh run over the loaded bytes, with this application's identity", async () => {

            const review = await createVerificationReport([ loadedFile() ], testIdentity, { createdAt });

            expect(review.hasPackage).toBe(true);
            expect(review.hasChain).toBe(false);
            // A web application holds no key that identifies its operator, so nothing here is
            // signed - not the manifest and not the report.
            expect(review.manifestSignature).toBe("unsigned");
            expect(review.reportSignature).toBe("unsigned");
            expect(review.report.createdAt).toBe("2026-12-18T09:00:00.000Z");

            expect(review.application?.application).toEqual({ name: "ChargyWebApp", version: "1.6.0", commit: null });
            expect(review.application?.components.map(component => component.name)).toContain("@open-charging-cloud/chargy-core");
            expect(review.application?.artifacts.map(artifact => artifact.path)).toEqual([ "index.html" ]);
            expect(review.application?.origin).toBe("https://chargy.charging.cloud");

            // Since chargy-core 0.24.1 one value pins all delivered files of a build, and the
            // report view shows it. Asserted on the rendered text: a chargy-gui that did not fit
            // its Core once already showed a field as "[object Object]" with every test still
            // green.
            const digest = applicationBuildDigest(review.application?.artifacts ?? []);
            expect(digest).toMatch(/^SHA-512:[0-9a-f]{128}$/u);
            const root = renderVerificationReport(review, createDoc(),
                                                  { language: "de", kind: "vep", origin: "created" });
            expect(sectionOf(root, "application")?.textContent).toContain(digest);

        });

        // Core checks every calibration certificate a record names, whether or not laboratory
        // keys are configured. This application configures none, so a certificate can be intact
        // and still must not read as trusted.
        test("shows the calibration certificates of a session as checked but not trusted", async () => {

            const dcc   = new URL("../DCC/", folder);
            const files = [ "session.json", "station-meter-dcc.xml", "ev-inlet-meter-dcc.xml" ].map((name): IFileInfo => ({
                name,
                path: "file://" + name,
                type: name.endsWith(".xml") ? "application/xml" : "application/json",
                data: Uint8Array.from(readFileSync(new URL(name, dcc)))
            }));

            const review = await createVerificationReport(files, testIdentity, { createdAt });
            const texts  = coreI18n as Record<string, { readonly de?: string } | undefined>;
            const root   = renderVerificationReport(review, createDoc(), {
                               language: "de", kind: "vep", origin: "created",
                               localize: key => texts[key]?.de ?? key
                           });

            const cards  = Array.from(root.getElementsByTagName("article"))
                                .filter(card => card.getAttribute("class") === "dccMeterCard");
            expect(cards).toHaveLength(2);
            expect(new Set(cards.map(card => card.getAttribute("data-role")))).toEqual(new Set([ "station", "vehicle" ]));
            for (const card of cards) {
                expect(card.getAttribute("data-trusted")).toBe("false");
                expect(card.getAttribute("data-content-basis")).toBe("unauthenticated");
                const field = (name: string): string | null | undefined =>
                    Array.from(card.getElementsByTagName("dd"))
                         .find(entry => entry.getAttribute("data-field") === name)?.textContent;
                expect(field("binding")).toBe("Entspricht dem angegebenen Digest");
                expect(field("signature")).toBe("Unversehrt");
                expect(field("signer")).toBe("Keine Laborschlüssel hinterlegt");
            }

            // The finding code comes with the explanation the host has for it.
            expect(root.textContent).toContain("DCC_NO_TRUST_ANCHORS " + String(texts["DCC_NO_TRUST_ANCHORS"]?.de));

        });

        test("the exported package reproduces from the archived files alone", async () => {

            const created = await createVerificationReport([ loadedFile() ], testIdentity, { createdAt });
            const exported = created.exportFile("vep");

            expect(exported.name).toBe("verification.vep");
            expect(exported.mediaType).toBe("application/zip");

            // What someone else does with the file: open it and run the verification again,
            // with their own settings rather than the pin the archive carries.
            const opened = openVerificationReport(exported.data);
            const replay = await opened.replay({ trust: { allowUnsigned: true }, verification: {} });

            expect(replay.reproduced).toBe(true);
            expect(replay.reportMatches).toBe(true);
            expect(replay.policyMatches).toBe(true);
            expect(replay.findingsMatch).toBe(true);
            expect(replay.differences).toEqual([]);
            expect(opened.packageSha512).toBe(created.packageSha512);

        });

        test("a dated report still reproduces, so the date costs nothing", async () => {

            const created = await createVerificationReport([ loadedFile() ], testIdentity, { createdAt });
            const later   = await createVerificationReport([ loadedFile() ], testIdentity,
                                                           { createdAt: new Date("2027-01-01T00:00:00.000Z") });

            // Two runs over the same bytes differ only in the date they state.
            expect(created.packageSha512).not.toBe(later.packageSha512);
            expect(created.differencesFrom(later.report).differences).toEqual([ "/createdAt" ]);

            const replay = await openVerificationReport(later.exportFile("vep").data)
                               .replay({ trust: { allowUnsigned: true }, verification: {} });
            expect(replay.reportMatches).toBe(true);

        });

        test("says what a created report is, and offers saving and replaying it", async () => {

            const review  = await createVerificationReport([ loadedFile() ], testIdentity, { createdAt });
            const saved: ReviewExport[] = [];

            const root = renderVerificationReport(review, createDoc(), {
                             language: "de",
                             kind:     "vep",
                             origin:   "created",
                             note:     "Dieser Prüfbericht ist von niemandem signiert.",
                             onExport: (file): void => { saved.push(file); },
                             replayOptions: () => ({ trust: { allowUnsigned: true }, verification: {} })
                         });

            expect(root.getAttribute("data-report-origin")).toBe("created");
            expect(root.getElementsByTagName("p")[0]?.getAttribute("class")).toBe("verificationReportNote");
            expect(root.textContent).toContain("von niemandem signiert");

            // No chain yet, so no VEPL to save; the replay is offered because there is a package.
            expect(actionButtons(root)).toEqual([ "report", "mcbor", "decisions", "vep", "replay" ]);

        });

        test("an opened report gets no note of this application's own", () => {

            const root = renderVerificationReport(openVerificationReport(bytesOf("step1-export.vep")), createDoc(),
                                                  { language: "de", kind: "vep", origin: "opened" });

            expect(root.getAttribute("data-report-origin")).toBe("opened");
            expect(root.getElementsByTagName("p")[0]?.getAttribute("class")).not.toBe("verificationReportNote");
            // Without onExport nothing can be saved, and the view offers nothing it cannot do.
            expect(actionButtons(root)).toEqual([]);

        });

        test("a created report goes to the verification service and comes back signed", async () => {

            const review  = await createVerificationReport([ loadedFile() ], testIdentity, { createdAt });
            const service = standInService();
            const answer  = await submitForEndorsement(review, service);

            expect(answer.outcome).toBe("endorsed");
            expect(answer.signature).toBe("verified");
            expect(answer.samePackage).toBe(true);
            // The service replayed and found the same, so there is nothing to differ about.
            expect(answer.differences).toEqual([]);
            expect(answer.report).not.toBeNull();
            expect(answer.signedBy).toBe(longTermKeyId(standInServiceKey()));

            // The signed chain is what can now be saved, and the view says so.
            const root = renderVerificationReport(review, createDoc(), {
                             language:      "de",
                             kind:          "vep",
                             origin:        "created",
                             service,
                             serviceResult: answer,
                             onExport:      (): void => { /* only the offer is asserted */ },
                             replayOptions: () => ({ trust: { allowUnsigned: true }, verification: {} })
                         });

            expect(actionButtons(root)).toContain("vepl");
            expect(signatureRows(root)[0]?.getAttribute("data-signature")).toBe("verified");

        });

        test("inputs that cannot be captured whole yield no report at all", async () => {

            const failed: IFileInfo = { name: "broken.chargy", type: "application/json", error: "unreadable" };

            await expect(createVerificationReport([ failed ], testIdentity, { createdAt }))
                .rejects.toThrow(/original input bytes/);
            await expect(createVerificationReport([], testIdentity, { createdAt }))
                .rejects.toThrow(/input count/);

        });

    });

    //#endregion


});
