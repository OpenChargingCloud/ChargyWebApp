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
    renderVerificationReview
}                                       from '@open-charging-cloud/chargy-gui';
import type { VerificationReportKind }  from './verificationReportFiles';

/**
 * Reading side of a verification report: open the archive and show what it states.
 *
 * This is the read path only. It signs nothing, sends nothing and fetches nothing, so the
 * signatures in a report are listed as unchecked: the app carries no pinned verification
 * service key yet (G13 of the work plan), and no time service configuration either (G14).
 * Both belong to the later steps of package 8, together with creating and submitting a report.
 */

export interface VerificationReportPanelOptions {
    /** BCP 47 tag of the user interface, as `ChargyApp.UILanguage` holds it. */
    readonly language: string;
    readonly kind: VerificationReportKind;
}

/**
 * A package a web application created carries no manifest signature, so an unsigned manifest
 * is accepted here and shown as unsigned. What dates such a package is a time round, which
 * only the long-term check can weigh - not done on this path.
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

    panel.appendChild(renderVerificationReview(review, doc, { language: options.language }));

    return panel;

}
