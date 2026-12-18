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
    longTermKeyId,
    renderVerificationReview,
    renderVerificationServiceResult,
    renderVerificationSubmissionNotice,
    submitForEndorsement,
    verificationSubmission,
    type IVerificationServiceConfig,
    type IVerificationServiceResult,
    type ReviewEndorsementTrust
}                                       from '@open-charging-cloud/chargy-gui';
import type { VerificationReportKind }  from './verificationReportFiles';

/**
 * A verification report: open the archive, show what it states, and - where this build
 * carries a verification service - send it there and show the signed answer.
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

export function renderVerificationReport(review: VerificationReview,
                                         doc: Document,
                                         options: VerificationReportPanelOptions): HTMLElement {

    const panel = doc.createElement('div');
    panel.className = 'verificationReportPanel';
    panel.setAttribute('data-report-kind', options.kind);

    const service = options.service ?? null;
    const answer  = options.serviceResult ?? null;

    //#region The report itself, after the answer the one the answer wrapped

    // Only a locally pinned key makes a signature in the chain more than a claim. Without a
    // service there is none, and the review lists every endorsement as unchecked.
    const shown = answer?.review ?? review;
    panel.appendChild(renderVerificationReview(shown, doc, service === null
        ? { language: options.language }
        : { language:         options.language,
            endorsementTrust: (): ReviewEndorsementTrust => ({
                endorsers: [ { role: 'service', key: service.serviceKey } ]
            }) }));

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
