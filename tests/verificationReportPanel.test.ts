import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { DOMImplementation } from "@oozcitak/dom";
import {
    openVerificationReport,
    renderVerificationReport
} from "../src/ts/verificationReportPanel";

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
            expect(label.textContent ?? "").not.toMatch(/SHA-\d/u);

        expect(root.textContent).toContain("SHA-256:" + review.decisionLog.reportSha256);

    });

    test("refuses a file that is not a report at all", () => {
        expect(() => openVerificationReport(Uint8Array.from([ 1, 2, 3, 4 ]))).toThrow();
    });

});
