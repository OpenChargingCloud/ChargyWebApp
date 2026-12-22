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

import {
    VerificationReview,
    captureVerificationInputs,
    longTermKeyId,
    renderVerificationReview,
    renderVerificationServiceResult,
    renderVerificationSubmissionNotice,
    submitForEndorsement,
    verificationSubmission,
    type IApplicationIdentityInput,
    type IFileInfo,
    type IValidationRules,
    type IVerificationServiceConfig,
    type IVerificationServiceResult,
    type ReviewEndorsementTrust,
    type ReviewExport,
    type ReviewReplayOptions
}                                       from '@open-charging-cloud/chargy-gui';
import type { VerificationReportKind }  from './verificationReportFiles';

/** Where the shown report comes from. A created one is this application's own fresh run. */
export type VerificationReportOrigin = 'created' | 'opened';

/**
 * A verification report: the one this application just created over the files it checked,
 * or one opened from an archive. Show what it states, replay it against local settings,
 * save it, and - where this build carries a verification service - send it there and show
 * the signed answer.
 *
 * This panel signs nothing itself and never will: the signature of decision D1 comes from
 * the service precisely because a page in a browser cannot hold a key that identifies its
 * operator. What a build may carry is the PUBLIC key of that service, and only a
 * development build does, pinned to the stand-in (see standInVerificationService.ts, G13).
 * Without a service the panel is the read path alone: signatures are listed as unchecked
 * claims, and no time services are configured either (G14).
 */

export interface VerificationReportPanelOptions {

    /** BCP 47 tag of the user interface, as `ChargyApp.UILanguage` holds it. */
    readonly language: string;

    readonly kind: VerificationReportKind;

    /** Whether this application produced the report just now, or read it from a file. */
    readonly origin: VerificationReportOrigin;

    /**
     * One sentence of the host's own, shown above the report: what this report is and is
     * not. The wording belongs to the host, which knows in which language it speaks.
     */
    readonly note?: string | null;

    /**
     * The host's own texts by key. The report view uses them to explain finding codes, such as
     * those of a calibration certificate; without a text only the code is shown.
     */
    readonly localize?: (key: string) => string;

    /** Saves an export. Without it the view offers no save buttons at all. */
    readonly onExport?: (file: ReviewExport) => void | Promise<void>;

    /**
     * Local trust and verification settings for a replay, asked for anew on every click:
     * a replay that took the archive's own policy pin would prove nothing.
     */
    readonly replayOptions?: () => ReviewReplayOptions;

    /** The verification service this build carries, or null in every production build. */
    readonly service?: IVerificationServiceConfig | null;

    /** Its answer, once it came back. The host keeps it so a language switch can draw it again. */
    readonly serviceResult?: IVerificationServiceResult | null;

    /** Receives the answer. The host keeps it and draws the panel anew. */
    readonly onServiceResult?: (result: IVerificationServiceResult) => void;

    /** Receives what no answer at all could be made of, e.g. a package that cannot be exported. */
    readonly onServiceError?: (error: unknown) => void;

}

/**
 * A package a web application created carries no manifest signature, so an unsigned manifest
 * is accepted here and shown as unsigned. What dates such a package is a time round, which
 * only the long-term check can weigh.
 */
export function openVerificationReport(bytes: Uint8Array): VerificationReview {
    return VerificationReview.openPackage(bytes, { allowUnsigned: true });
}

/**
 * Runs a fresh verification over copies of exactly the bytes that were loaded, and packages
 * it. This is not a transcript of the screen: Core verifies the input files offline and on
 * their own, without the live link, the resolved URLs or anything else the application may
 * have fetched while showing them, so the report can state only what those files alone show.
 *
 * `createdAt` dates the report. A replay keeps the date of the original report, so a dated
 * report still reproduces byte for byte - what it costs is reproducibility from the input
 * files alone, and what it buys is a report that says when the check was made.
 *
 * The package is unsigned: a web application has no key that identifies its operator, and the
 * only signature that could be put here would identify nobody.
 */
export async function createVerificationReport(files:       readonly IFileInfo[],
                                               application: IApplicationIdentityInput,
                                               options:     CreateVerificationReportOptions = {}): Promise<VerificationReview> {

    return VerificationReview.create(
               captureVerificationInputs(files),
               {
                   application,
                   verification: {
                       createdAt: options.createdAt ?? new Date(),
                       ...(options.validationRules !== undefined ? { validationRules: options.validationRules } : {})
                   }
               },
               { allowUnsigned: true }
           );

}

export interface CreateVerificationReportOptions {

    /** The rules the application itself verifies with, so the report states the same policy. */
    readonly validationRules?: IValidationRules;

    /** Only tests pass one; the application dates a report with the clock of the device. */
    readonly createdAt?: Date;

}

export function renderVerificationReport(review: VerificationReview,
                                         doc: Document,
                                         options: VerificationReportPanelOptions): HTMLElement {

    const panel = doc.createElement('div');
    panel.className = 'verificationReportPanel';
    panel.setAttribute('data-report-kind',   options.kind);
    panel.setAttribute('data-report-origin', options.origin);

    const service = options.service ?? null;
    const answer  = options.serviceResult ?? null;
    const note    = options.note ?? null;

    //#region What this report is

    if (note !== null && note !== '')
    {
        const intro = panel.appendChild(doc.createElement('p'));
        intro.className   = 'verificationReportNote';
        intro.textContent = note;
    }

    //#endregion

    //#region The report itself, after the answer the one the answer wrapped

    // Only a locally pinned key makes a signature in the chain more than a claim. Without a
    // service there is none, and the review lists every endorsement as unchecked.
    const shown = answer?.review ?? review;
    panel.appendChild(renderVerificationReview(shown, doc, {
        language: options.language,
        ...(options.localize !== undefined ? { localize: options.localize } : {}),
        ...(service === null
                ? {}
                : { endorsementTrust: (): ReviewEndorsementTrust => ({
                        endorsers: [ { role: 'service', key: service.serviceKey } ]
                    }) }),
        // Saving and replaying both act on what is shown: after an answer that is the chain,
        // so the signed chain is what gets saved and what gets replayed (G16).
        ...(options.onExport      !== undefined ? { onExport:      options.onExport      } : {}),
        ...(options.replayOptions !== undefined ? { replayOptions: options.replayOptions } : {})
    }));

    //#endregion

    //#region Sending it, and what came back

    // No decline button: not sending is not clicking. Declining would have to invent a result
    // object that nothing stands behind, and the report is already here without a signature.
    if (service !== null && answer === null)
        panel.appendChild(renderVerificationSubmissionNotice(
            verificationSubmission(review),
            { operator:    service.operator,
              purpose:     service.purpose,
              fingerprint: longTermKeyId(service.serviceKey),
              ...(service.endpoint  !== undefined ? { endpoint:  service.endpoint  } : {}),
              ...(service.retention !== undefined ? { retention: service.retention } : {}),
              ...(service.keySource !== undefined ? { keySource: service.keySource } : {}) },
            doc,
            { language: options.language,
              onSubmit: async (): Promise<void> => {
                  try { options.onServiceResult?.(await submitForEndorsement(review, service)); }
                  catch (exception) { options.onServiceError?.(exception); }
              } }));

    if (service !== null && answer !== null)
        panel.appendChild(renderVerificationServiceResult(answer, service.operator, doc,
                                                          { language: options.language }));

    //#endregion

    return panel;

}
