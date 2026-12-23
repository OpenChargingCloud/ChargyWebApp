import {readLiveSessionDocument} from '@open-charging-cloud/chargy-gui';
import {observeRejectedLiveCandidate,restoreObservedLive,prepareLivePOIState,originalLiveInput,checkLivePOISession} from './livePOISession';
import type {LivePOIState,LivePOICheck} from './livePOISession';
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
    Chargy,
    ChargyInterfaces           as chargyInterfaces,
    ChargeTransparencyLiveLink as chargeTransparencyLiveLink,
    ChargeTransparencyRecord   as chargeTransparencyRecord,
    PublicKeyInfo              as publicKeyInfo,
    SimpleURL                  as simpleURL,
    OCMF,
    readQRCodeTextFromImageData,
    ocmfSessionMaterial,
    verifyOCMFSessionWithMeterKey,
    verifyHistoricalOCMFSession,
    readOCMFSessionPriceContext,
    verifyOCMFPriceStart,
    compareOCMFPriceRates,
    renderMeasurementValueDetails,
    SessionElementRegistry
}                                       from '@open-charging-cloud/chargy-gui'
import * as chargyLib                   from '@open-charging-cloud/chargy-gui'
import * as L                           from 'leaflet';
import leaflet                         from 'leaflet';
import 'leaflet.awesome-markers';
import { parsePackageMetadata, type PackageMetadata } from './packageMetadata';
import Decimal                          from 'decimal.js';
import Chart                            from 'chart.js/auto';
import type { Plugin, TooltipItem }     from 'chart.js';
import guiPackageJson                   from '@open-charging-cloud/chargy-gui/package.json';
import corePackageJson                  from '@open-charging-cloud/chargy-gui/core/package.json';
import coreI18n                         from '@open-charging-cloud/chargy-gui/i18n.json';
import webAppI18n                       from '../i18n.json';
import {
    decodeBase64Url as decodeDeepLinkBase64Url,
    decodeUtf8      as decodeDeepLinkUtf8,
    findExternalURLRule,
    getDeepLinkFileName,
    basicAuthorizationHeader,
    isWithinURLPrefixAfterQueryAppend,
    parseExternalURLConfig,
    parseExternalURLConfigMode,
    readResponseWithinLimit,
    splitDeepLinkCredentials,
    withDeepLinkVerificationToken,
    withoutDeepLinkSecrets,
    type ExternalURLRule
}                                      from './deepLinks';
import {
    defaultTrustedPayloadBytes,
    emptyTrustedOriginsStore,
    findTrustedOrigin,
    isLoopbackHost,
    maximumRefreshSeconds,
    maximumRetentionMonths,
    minimumRefreshSeconds,
    minimumRetentionMonths,
    parseTrustedOriginsStore,
    pollTargetProblem,
    pruneExpiredTrustedOrigins,
    removeTrustedOrigin,
    sanitizeRetentionMonths,
    sanitizeTrustLabel,
    serializeTrustedOriginsStore,
    touchTrustedOrigin,
    trustLabelForOrigin,
    transportProtocolProblem,
    trustedOriginExpiry,
    upsertTrustedOrigin,
    type ITransportAllowances,
    type ITrustedOriginsStore
}                                      from './liveLinkTrust';
import {
    allowInsecureTransports,
    allowPrivateNetworkTransports
}                                      from './buildFlags';
import {
    customRequestHeaders,
    resolveRequestHeaders,
    type ICustomHeader
}                                      from './liveLinkHeaders';
import {
    documentSignatureState,
    measurementValueState,
    meterValueSessionState,
    worstLiveLinkState
}                                      from './liveLinkStatus';
import type { LiveLinkOverallState }   from './liveLinkStatus';
import { requestLiveLink, type LiveLinkPollFailure } from './liveLinkPolling';
import {
    browserFileNameFromNameAndType,
    browserFileTypeFromNameOrData,
    normalizeDroppedSVGImageData
}                                      from './browserFiles';
import { calculateBETTariffTotal }     from './betTariffCosts';
import {
    parseScannedTrustAnchor,
    renderTrustAnchorPreview,
    type TrustAnchorPreview
}                                      from './trustAnchorPreview';
import { TrustStore, trustAnchorStorageId } from './trustStore';
import { TrustManagement }             from './trustManagement';
import {POIWitnessTrustStore} from './poiWitnessTrust';
import {loadPricePublicationReceipts} from './pricePublicationData';
import {pricePublicationOfferHashes,PriceStatement} from '@open-charging-cloud/chargy-gui/wwcp-poi';
import { bundledTrustedPublicKeys }    from './bundledTrustedPublicKeys';
import type { StoredTrustAnchor }      from './trustStore';
import { findTrustAnchorImport }       from './trustAnchorImport';
import { downloadTrustAnchorData, parseTrustAnchorData, validateTrustAnchorData, validateHistoricalReferenceData } from './trustAnchorData';
import type { LoadedTrustAnchorData, StoredTrustAnchorData } from './trustAnchorData';
import { renderTrustAnchorData }       from './trustAnchorDataView';
import { replaceSessionPOIEvidence, evidenceForSession, exportSessionPOIEvidence, liveEVSEId, readSessionPOIEvidence, sessionEVSEId } from './sessionPOIData';
import type { SessionPOIEvidence } from './sessionPOIData';
import { SessionPOIPanel } from './sessionPOIPanel';
import {
    EVSessionPanel,
    renderEVSessionSummaryBadge,
    verifySessionEVData
} from './evSessionPanel';
import { POITrustService, POIHistoryError } from './poiTrustContext';
import { parseJSON, isObject, TrustAnchor, parseSessionPriceEvidence, parseHistoricalMeterEvidence, HISTORICAL_METER_EVIDENCE_CONTEXT } from '@open-charging-cloud/chargy-gui/wwcp-poi';
import type {JSONValue} from '@open-charging-cloud/chargy-gui/wwcp-poi';
import {loadSessionPriceEvidence} from './sessionPriceData';
import type {SessionPriceDocument} from './sessionPriceData';
import type {SessionPriceCheck} from './sessionPricePanel';
import type { SessionMeterKeyCheck } from './sessionMeterKeyView';
import { SessionEvidenceStore } from './sessionEvidenceStore';
import {
    appendRelevanceBadge,
    createDiv,
    createDiv2,
    createSafeExternalLink,
    createTextPopup,
    setIconContent,
    setLocalizedContent
}                                      from './safeDOM';
import {
    focusDialogOnOpen,
    isElementVisible,
    makeKeyboardActivatable,
    trapFocusInDialog
}                                      from './dialogA11y';
import {
    buildVersionInfoURL,
    collectApplicationIntegrityAssets,
    computeApplicationSHA512,
    formatSHA512Groups,
    versionCheckOutcome,
    type VersionCheckOutcome
}                                      from './applicationIntegrity';
import { currentApplicationIdentity }  from './applicationIdentity';
import {
    formatDuration,
    formatTimeOfDay
}                                      from './i18nFormat';
import {
    selectVerificationReport,
    type VerificationReportKind
}                                      from './verificationReportFiles';
import {
    createVerificationReport,
    openVerificationReport,
    renderVerificationReport,
    type VerificationReportOrigin
}                                      from './verificationReportPanel';
import { standInServiceConfig }        from './standInVerificationService';
import type {
    IVerificationServiceConfig,
    IVerificationServiceResult,
    ReviewExport,
    ReviewReplayOptions,
    VerificationReview
}                                      from '@open-charging-cloud/chargy-gui';
import { captureVerificationInputs }   from '@open-charging-cloud/chargy-gui';
// import {
//     normalizePublicKeys,
//     tryParseStandalonePublicKeys
// }                                      from './publicKeys';

import '../scss/chargy.scss';
import '@fortawesome/fontawesome-free/css/all.min.css';

type DetectionResult = Awaited<ReturnType<Chargy["DetectAndConvertContentFormat"]>>;

type DetectionOptions = {
    prepareUI?: boolean;
    onError?:   (result: chargyInterfaces.ISessionCryptoResult) => void;
    liveReload?: boolean;
    recoveredLive?:LivePOIState;
    signal?: AbortSignal;
    isCurrent?:  () => boolean;
};

type LiveLinkPollResult =
    | { kind: "unchanged" | "updated", origin: string }
    | { kind: "failed", failures: LiveLinkPollFailure[] };

// What the user told the live link trust dialog. "dismiss" is the back arrow:
// no decision, nothing remembered, ask again next time.
// What the user decided about one origin in the live link trust dialog. An
// origin the user left undecided (dismissed) simply does not appear in the
// result map - it is neither remembered nor polled this time.
type LiveLinkOriginChoice = "once" | "always" | "deny";

// What this build allows beyond the transport rules that hold everywhere. The
// two switches are compile-time constants, so this is decided once, here, and
// is the same for every document the application ever sees.
const transportAllowances: ITransportAllowances = {
    insecureTransports:        allowInsecureTransports,
    privateNetworkTransports:  allowPrivateNetworkTransports
};

// Where a live link poll is allowed to go, and under which limits: a prefix
// rule from externalURLs.conf carries its own payload limit and prefix, a
// user-approved origin gets the default limit.
type LiveLinkPollTarget = {
    url:              URL;
    maxPayloadBytes:  number;
    prefix?:          string;
};

// What the trust row under the live link says about reloading.
type LiveLinkTrustState =
    | { kind: "installation" }
    | { kind: "session"      }
    | { kind: "always", since?: string|undefined }
    | { kind: "denied"       }
    | { kind: "ask"          }
    | { kind: "unavailable"  };

type SaveFilePicker = (options: {
    suggestedName?: string;
    types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
    }>;
}) => Promise<{
    createWritable(): Promise<{
        write(data: string): Promise<void>;
        close(): Promise<void>;
    }>;
}>;

type WindowWithSaveFilePicker = Window & {
    showSaveFilePicker?: SaveFilePicker;
};

const supportedLanguages = [ "de", "en" ] as const;

type SupportedLanguage = typeof supportedLanguages[number];
type SessionWarning = chargyInterfaces.IWarning & {
    source?: string;
};
type MeasurementPhenomenon = {
    name?:         string;
    obis?:         string;
    unit?:         string;
    unitEncoded?:  number;
    valueType?:    string;
    scale?:        number;
};
type ChargingProgressChartMode = "energy" | "power";
type MeasurementValuesViewMode = "measurements" | ChargingProgressChartMode;
type ChargingProgressChart = Chart<'bar', number[]>;
type ChargingProgressChartPoint = {
    x:                   number;
    y:                   number;
    start:               number;
    end:                 number;
    intervalLabel:       string;
    isValidSignature:    boolean;
    signatureStatusText: string;
};
type ChargingProgressTickStatus = {
    timestamp:        number;
    isValidSignature: boolean;
};
type ChargingProgressChartData = {
    points:         ChargingProgressChartPoint[];
    tickTimestamps: number[];
    tickStatuses:   ChargingProgressTickStatus[];
    unit:           string;
    datasetLabel:   string;
    yAxisLabel:     string;
};

/**
 * The sentence and the icon for each outcome of the version check.
 *
 * Never a bare `true` or `false`: a reader has to see *what* was compared, and a published
 * value that could not be fetched, found or read is not a value that differs. The two used to
 * print the same `false`, which said "this software is not the published build" when all that
 * had happened was a failed request.
 */
const versionCheckWording: Record<VersionCheckOutcome, { key: string, icon: string }> = {
    matches:          { key: "applicationHashMatches",          icon: "fas fa-check-circle"    },
    differs:          { key: "applicationHashDiffers",          icon: "fas fa-times-circle"    },
    noPublishedValue: { key: "applicationHashNoPublishedValue", icon: "fas fa-question-circle" },
    notComputed:      { key: "applicationHashNotComputed",      icon: "fas fa-question-circle" }
};

interface IApplicationHashSignaturesResponse {
    name:        string;
    edition:     string;
    description: Record<string, string>;
    versions:    IApplicationVersion[];
}

interface IApplicationVersion {
    version:     string;
    releaseDate: string;
    description: Record<string, string>;
    tags:        string[];
    packages:    IApplicationPackage[];
}

interface IApplicationPackage {
    name:           string;
    description:    Record<string, string>;
    additionalInfo?: Record<string, string>;
    tags:           string[];
    cryptoHashes:   IApplicationCryptoHash[];
    signatures:     IApplicationSignature[];
}

interface IApplicationCryptoHash {
    SHA512: string;
}

interface IApplicationSignature {
    signer:     string;
    timestamp:  string;
    comment:    Record<string, string>;
    publicKey:  string;
    algorithm:  string;
    format:     string;
    signature:  string;
}

function namedDeviceValue(value: string | { name?: string | undefined } | undefined): string | undefined {

    if (typeof value === "string")
        return value;

    return value?.name;

}

function getMediaDevices(): MediaDevices | undefined {

    // TypeScript's DOM lib types navigator.mediaDevices as always present,
    // but browsers omit it outside secure contexts (e.g. plain HTTP LAN test benches).
    return (navigator as { mediaDevices?: MediaDevices }).mediaDevices;

}

type OCMF_BET_TariffText  = NonNullable<ReturnType<typeof chargyLib.tryParseOCMFBonnTariffText>>;
type Localize             = (key: string) => string;

function appendChargingTariffValue(parent: HTMLElement, value: unknown): void {

    if (Array.isArray(value))
    {
        const arrayDiv = parent.appendChild(document.createElement('div'));
        arrayDiv.classList.add("tariffArray");

        for (const [index, entry] of value.entries())
        {
            const itemDiv = arrayDiv.appendChild(document.createElement('div'));
            itemDiv.classList.add("tariffArrayItem");

            const indexDiv = itemDiv.appendChild(document.createElement('div'));
            indexDiv.classList.add("tariffArrayIndex");
            indexDiv.textContent = "[" + index.toString() + "]";

            const valueDiv = itemDiv.appendChild(document.createElement('div'));
            valueDiv.classList.add("tariffArrayValue");
            appendChargingTariffValue(valueDiv, entry);
        }

        return;
    }

    if (Decimal.isDecimal(value))
    {
        parent.textContent = value.toString();
        return;
    }

    if (value !== null && typeof value === "object")
    {
        const objectDiv = parent.appendChild(document.createElement('div'));
        objectDiv.classList.add("tariffObject");

        for (const [key, entry] of Object.entries(value))
        {
            const propertyDiv = objectDiv.appendChild(document.createElement('div'));
            propertyDiv.classList.add("tariffProperty");
            if (Array.isArray(entry) ||
                (entry !== null && typeof entry === "object" && !Decimal.isDecimal(entry)))
            {
                propertyDiv.classList.add("tariffComplexProperty");
            }

            const keyDiv = propertyDiv.appendChild(document.createElement('div'));
            keyDiv.classList.add("tariffKey");
            keyDiv.textContent = key;

            const valueDiv = propertyDiv.appendChild(document.createElement('div'));
            valueDiv.classList.add("tariffValue");
            appendChargingTariffValue(valueDiv, entry);
        }

        return;
    }

    if (value === null)
        parent.textContent = "null";
    else if (typeof value === "string")
        parent.textContent = value;
    else if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean")
        parent.textContent = value.toString();
    else if (value === undefined)
        parent.textContent = "undefined";
    else
        parent.textContent = "";

}

function betTariffPriceLabel(componentType: string,
                             localize:     Localize): string {

    switch (componentType)
    {
        case "FLAT":
            return localize("BET tariff start fee");
        case "ENERGY":
            return localize("BET tariff energy price");
        case "TIME":
            return localize("BET tariff time price");
        case "PARKING_TIME":
            return localize("BET tariff blocking fee");
        default:
            return localize("BET tariff price");
    }

}

function formatBETTariffPrice(component: chargyInterfaces.IPriceComponent,
                              tariff:    OCMF_BET_TariffText,
                              language:  SupportedLanguage): string {

    const centsPerMinute = component.type === "PARKING_TIME" &&
                           (tariff.code === "001" || tariff.code === "002")
                               ? tariff.blockingFeeCentsPerMinute
                               : component.type === "TIME" && tariff.code === "003"
                                     ? tariff.timeFeeCentsPerMinute
                                     : undefined;

    if (centsPerMinute !== undefined)
    {
        const formattedEuros = new Intl.NumberFormat(
                                   language === "de" ? "de-DE" : "en-US",
                                   {
                                       minimumFractionDigits: 2,
                                       maximumFractionDigits: 2
                                   }
                               ).format(centsPerMinute / 100);

        return formattedEuros + " €/min";
    }

    const price = Decimal.isDecimal(component.price)
                      ? component.price.toNumber()
                      : Number(component.price);

    const formattedPrice = new Intl.NumberFormat(
                               language === "de" ? "de-DE" : "en-US",
                               {
                                   minimumFractionDigits: 2,
                                   maximumFractionDigits: 2
                               }
                           ).format(price);

    switch (component.type)
    {
        case "ENERGY":
            return formattedPrice + " €/kWh";
        case "TIME":
        case "PARKING_TIME":
            return formattedPrice + " €/h";
        default:
            return formattedPrice + " €";
    }

}

function formatBETEuroAmount(amount:   Decimal,
                             language: SupportedLanguage): string {

    return new Intl.NumberFormat(
               language === "de" ? "de-DE" : "en-US",
               {
                   minimumFractionDigits: 2,
                   maximumFractionDigits: 2
               }
           ).format(amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()) + " €";

}

function betTariffRestrictionText(tariff:       OCMF_BET_TariffText,
                                  element:      chargyInterfaces.IChargingTariffElement,
                                  elementIndex: number,
                                  language:     SupportedLanguage,
                                  localize:     Localize): string | undefined {

    if (tariff.code === "002" && elementIndex > 0)
        return localize("BET tariff applies after charging");

    const minimumDuration = element.restrictions?.min_duration;
    if (minimumDuration === undefined)
        return undefined;

    const minutes = minimumDuration / 60;
    const formattedMinutes = new Intl.NumberFormat(
                                 language === "de" ? "de-DE" : "en-US",
                                 { maximumFractionDigits: 2 }
                             ).format(minutes);
    const template = localize(minutes === 1
                                  ? "BET tariff applies after one minute"
                                  : "BET tariff applies after minutes");

    return template.replace("{minutes}", formattedMinutes);

}

function showDecodedOCMFTariff(parent:   HTMLElement,
                               tariff:   chargyInterfaces.IChargingTariff,
                               language: SupportedLanguage,
                               localize: Localize): boolean {

    const interpretedTariff = chargyLib.tryParseOCMFBonnTariffText(tariff["@id"]);

    if (interpretedTariff === undefined ||
        tariff.elements === undefined ||
        tariff.elements.length === 0)
    {
        return false;
    }

    const decodedTariffDiv = parent.appendChild(document.createElement('div'));
    decodedTariffDiv.classList.add("decodedTariff");

    for (const [elementIndex, element] of tariff.elements.entries())
    {
        const elementDiv = decodedTariffDiv.appendChild(document.createElement('div'));
        elementDiv.classList.add("betTariffElement");

        const restrictionText = betTariffRestrictionText(interpretedTariff,
                                                         element,
                                                         elementIndex,
                                                         language,
                                                         localize);
        if (restrictionText !== undefined)
        {
            elementDiv.classList.add("restricted");

            const restrictionDiv = elementDiv.appendChild(document.createElement('div'));
            restrictionDiv.classList.add("betTariffRestriction");
            restrictionDiv.textContent = restrictionText;
        }

        const pricesDiv = elementDiv.appendChild(document.createElement('div'));
        pricesDiv.classList.add("betTariffPrices");

        for (const component of element.price_components)
        {
            const priceDiv = pricesDiv.appendChild(document.createElement('div'));
            priceDiv.classList.add("betTariffPrice");

            const labelDiv = priceDiv.appendChild(document.createElement('div'));
            labelDiv.classList.add("label");
            labelDiv.textContent = betTariffPriceLabel(component.type, localize);

            const amountDiv = priceDiv.appendChild(document.createElement('div'));
            amountDiv.classList.add("amount");
            amountDiv.textContent = formatBETTariffPrice(component, interpretedTariff, language);
        }
    }

    return true;

}

function showGenericChargingTariff(parent: HTMLElement,
                                   tariff: chargyInterfaces.IChargingTariff): boolean {

    const tariffEntries = Object.entries(tariff).filter(([key]) => key !== "@id");
    if (tariffEntries.length === 0)
        return false;

    const structuredTariffDiv = parent.appendChild(document.createElement('div'));
    structuredTariffDiv.classList.add("structuredTariff");

    appendChargingTariffValue(structuredTariffDiv, Object.fromEntries(tariffEntries));

    return true;

}

function showChargingTariff(parent:   HTMLElement,
                            tariff:   chargyInterfaces.IChargingTariff,
                            language: SupportedLanguage,
                            localize: Localize): boolean {

    return showDecodedOCMFTariff(parent, tariff, language, localize) ||
           showGenericChargingTariff(parent, tariff);

}

interface ApplicationInfo {
    name?: unknown;
    description?: unknown;
}

interface ApplicationVersionInfo {
    releaseDate?: unknown;
    description?: unknown;
    tags?: unknown;
}

interface ApplicationHashSignature {
    signer: string;
    timestamp?: unknown;
    comment?: unknown;
    algorithm?: unknown;
    format?: unknown;
    publicKey: string;
    signature: unknown;
}

interface ApplicationPackage extends ApplicationInfo {
    additonalInfo?: unknown;
    platform?: unknown;
    isInstaller?: unknown;
    cryptoHashes: { SHA512: string };
    signatures?: ApplicationHashSignature[] | null;
}

type MarkerLeaflet = typeof L & {
    AwesomeMarkers?: {
        icon(options: { prefix: string; icon: string; markerColor: string; iconColor: string }): L.Icon;
    };
};

export class ChargyApp {
    private readonly sessionPOISources = new WeakMap<object, readonly SessionPOIEvidence[]>();
    private readonly livePOIStates=new WeakMap<object,LivePOIState>();
    private readonly liveOriginalInputs=new WeakMap<object,string>();
    private sessionPOIPanel: SessionPOIPanel | null = null;
    private evSessionPanel:  EVSessionPanel | null = null;
    private inputDetectionGeneration = 0;
    private qrCodeScannerEmbeddedStatement: StoredTrustAnchorData | null = null;
    private qrCodeScannerHistoricalReference = false;
    private activeOverlayTrigger: HTMLElement | null = null;

    //#region Data

    private readonly chargy:                             Chargy;
    private readonly sessionElements:                    SessionElementRegistry = new SessionElementRegistry();

    public           appVersion:                         string                            = "";
    public           appEdition:                         string                            = "";
    public           copyright:                          string                            = "";
    public           versionsURL:                        string                            = "";
    public           defaultFeedbackEMail:               string[]                          = [];
    public           defaultFeedbackHotline:             string[]                          = [];
    public           defaultIssueURL:                    string                            = "";
    public           packageJson:                        PackageMetadata                   = {};
    public           i18n:                               chargyLib.I18NDictionary          = {};
    public           UILanguage:                         SupportedLanguage                 = "en";

    /** The last outcome of the version check, to draw again when the language changes. */
    private lastVersionCheckOutcome:                     VersionCheckOutcome | null        = null;
    private readonly currentAppInfos:                    ApplicationInfo | null            = null;
    private readonly currentVersionInfos:                ApplicationVersionInfo | null     = null;
    private readonly currentPackage:                     ApplicationPackage | null         = null;
    private          applicationHash:                    string                            = "";

    private readonly map:                                L.Map;
    private readonly markers:                            L.Marker[]                        = [];
    private          minlat:                             number                            =  1000;
    private          maxlat:                             number                            = -1000;
    private          minlng:                             number                            =  1000;
    private          maxlng:                             number                            = -1000;

    private readonly chargingSessionCharts:              ChargingProgressChart[]           = [];
    private          measurementValuesViewMode:          MeasurementValuesViewMode         = "measurements";

    private readonly appDiv:                             HTMLDivElement;
    private readonly headlineDiv:                        HTMLDivElement;
    private readonly verifyframeDiv:                     HTMLDivElement;

    private readonly languageButton:                     HTMLButtonElement;
    private readonly languageMenuDiv:                    HTMLDivElement;
    private readonly languageFlagImage:                  HTMLImageElement;
    private readonly updateAvailableButton:              HTMLButtonElement;
    private readonly settingsButton:                     HTMLButtonElement;
    private readonly aboutButton:                        HTMLButtonElement;
    private readonly fullScreenButton:                   HTMLButtonElement;

    private readonly updateAvailableScreen:              HTMLDivElement;
    private readonly inputDiv:                           HTMLDivElement;
    private readonly inputInfosDiv:                      HTMLDivElement;
    private readonly aboutScreenDiv:                     HTMLDivElement;
    private readonly settingsScreenDiv:                  HTMLDivElement;
    private readonly settingsMenuDiv:                    HTMLDivElement;
    private readonly settingsTrustManagementDiv:         HTMLDivElement;
    private readonly trustManagement:                    TrustManagement;
    private readonly trustStore = new TrustStore();
    private readonly settingsTrustedOriginsDiv:          HTMLDivElement;
    private readonly settingsTrustedOriginsEntry:        HTMLButtonElement;
    private readonly noTrustedOriginsDiv:                HTMLDivElement;
    private readonly imprintScreenDiv:                   HTMLDivElement;
    private readonly applicationHashDiv:                 HTMLDivElement;
    private readonly applicationHashValueDiv:            HTMLDivElement;
    private readonly equalityCheckDiv:                   HTMLDivElement;
    private readonly chargyGuiHashDiv:                   HTMLDivElement;
    private readonly chargyGuiHashTextDiv:               HTMLDivElement;
    private readonly chargyGuiHashValueDiv:              HTMLDivElement;
    private readonly chargyCoreHashDiv:                  HTMLDivElement;
    private readonly chargyCoreHashTextDiv:              HTMLDivElement;
    private readonly chargyCoreHashValueDiv:             HTMLDivElement;
    private readonly softwareInfosDiv:                   HTMLDivElement;
    private readonly openSourceLibsDiv:                  HTMLDivElement;
    private readonly chargingSessionScreenDiv:           HTMLDivElement;
    private readonly invalidDataSetsScreenDiv:           HTMLDivElement;
    private readonly verificationReportScreenDiv:        HTMLDivElement;
    private readonly inputButtonsDiv:                    HTMLDivElement;
    private readonly backButton:                         HTMLButtonElement;
    private readonly exportButtonDiv:                    HTMLDivElement;
    private readonly exportButton:                       HTMLButtonElement;
    private readonly verificationReportButton:           HTMLButtonElement;
    private readonly fileInputButton:                    HTMLButtonElement;
    private readonly fileInput:                          HTMLInputElement;
    private readonly qrScanButton:                       HTMLButtonElement;
    private readonly pasteButton:                        HTMLButtonElement;
    private readonly detailedInfosDiv:                   HTMLDivElement;
    private readonly errorTextDiv:                       HTMLDivElement;
    private readonly feedbackDiv:                        HTMLDivElement;

    private readonly showFeedbackSection:                boolean;
    private readonly feedbackMethodsDiv:                 HTMLDivElement;
    private readonly feedbackEMailAnchor:                HTMLAnchorElement;
    private readonly feedbackHotlineAnchor:              HTMLAnchorElement;
    private readonly showIssueTrackerButton:             HTMLButtonElement;
    private readonly showImprintButton:                  HTMLButtonElement;
    private readonly issueTrackerText:                   HTMLDivElement;

    private readonly chargingTariffDetailsDiv:           HTMLDivElement;
    private readonly chargingTariffDetailsLeftButton:    HTMLButtonElement;

    private readonly chargingPeriodDetailsDiv:           HTMLDivElement;
    private readonly chargingPeriodDetailsLeftButton:    HTMLButtonElement;

    private readonly measurementsDetailsDiv:             HTMLDivElement;
    private readonly measurementsDetailsLeftButton:      HTMLButtonElement;

    private readonly issueTrackerDiv:                    HTMLDivElement;
    private readonly issueTrackerLeftButton:             HTMLButtonElement;
    private readonly privacyStatement:                   HTMLDivElement;
    private readonly showPrivacyStatement:               HTMLButtonElement;
    private readonly privacyStatementAccepted:           HTMLInputElement;
    private readonly sendIssueButton:                    HTMLButtonElement;

    private readonly pkiDetailsDiv:                      HTMLDivElement;
    private readonly liveLinkTrustDialogDiv:             HTMLDivElement;
    private readonly liveLinkTrustDocumentDiv:           HTMLDivElement;
    private readonly liveLinkTrustOriginsDiv:            HTMLDivElement;
    private readonly liveLinkTrustLeftButton:            HTMLButtonElement;
    private readonly trustedOriginsListDiv:              HTMLDivElement;
    private readonly trustRetentionEnabledInput:         HTMLInputElement;
    private readonly trustRetentionMonthsInput:          HTMLInputElement;
    private readonly pkiDetailsLeftButton:               HTMLButtonElement;

    private readonly qrCodeScannerDiv:                   HTMLDivElement;
    private readonly qrCodeScannerVideo:                 HTMLVideoElement;
    private readonly qrCodeScannerCanvas:                HTMLCanvasElement;
    private readonly qrCodeScannerStatusDiv:             HTMLDivElement;
    private readonly qrCodeScannerErrorDiv:              HTMLDivElement;
    private readonly qrCodeScannerResultDiv:             HTMLDivElement;
    private readonly qrCodeScannerResultText:            HTMLPreElement;
    private readonly qrCodeScannerRawContentDiv:         HTMLDivElement;
    private readonly qrCodeScannerTrustAnchorDiv:        HTMLDivElement;
    private readonly qrCodeScannerTrustAnchorActionsDiv: HTMLDivElement;
    private readonly qrCodeScannerURLActionsDiv:         HTMLDivElement;
    private readonly qrCodeScannerOpenURLButton:         HTMLButtonElement;
    private readonly qrCodeScannerRescanButton:          HTMLButtonElement;
    private readonly qrCodeScannerCancelButton:          HTMLButtonElement;
    private          qrCodeScannerStream:                MediaStream | null   = null;
    private          qrCodeScannerAnimationFrame:        number      | null   = null;
    private          qrCodeScannerIsProcessing:          boolean              = false;
    private          qrCodeScannerLastText:              string      | null   = null;
    private          qrCodeScannerLastURL:               URL         | null   = null;
    private          qrCodeScannerTrustAnchor:           TrustAnchorPreview | null = null;
    private          qrCodeScannerPreviewGeneration = 0;
    private          qrCodeScannerTrustAnchorData: LoadedTrustAnchorData | null = null;
    private          qrCodeScannerTrustAnchorAbort: AbortController | null = null;

    private          currentChargeTransparencyRecord:    chargeTransparencyRecord.IChargeTransparencyRecord     | null   = null;
    private          currentChargeTransparencyLiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink | null   = null;
    private          currentLiveLinkMeterValues:         chargeTransparencyRecord.IChargeTransparencyRecord     | null   = null;
    private          currentPublicKeyLookup:             publicKeyInfo.IPublicKeyLookup                         | null   = null;
    private          currentSimpleURL:                   simpleURL.IURL                                         | null   = null;
    private          currentGlobalError:                 chargyInterfaces.ISessionCryptoResult                  | null   = null;
    /**
     * The opened verification report and, once it came back, the answer of the verification
     * service. Both are kept, not the drawn HTML, so a language switch draws them again.
     */
    private          currentVerificationReport:          { review:         VerificationReview;
                                                           kind:           VerificationReportKind;
                                                           origin:         VerificationReportOrigin;
                                                           serviceResult:  IVerificationServiceResult | null } | null = null;

    /**
     * What a created report was made from, so the back button leads back to it. Null for a
     * report that was opened from a file: there is no record behind that one.
     */
    private          verificationReportSource:           { record:           chargeTransparencyRecord.IChargeTransparencyRecord;
                                                           selectedSession:  chargeTransparencyRecord.IChargingSession | undefined;
                                                           inputs:           chargyInterfaces.IFileInfo[] } | null = null;

    /**
     * Copies of exactly the bytes that were handed to the verification, taken before anything
     * parsed, expanded or merged them. Only these can be packaged into a report, so a run
     * whose inputs could not be captured - one with a file that failed to load, or more than
     * 50 MiB of them - offers no report instead of one over something else.
     */
    private          capturedVerificationInputs:         chargyInterfaces.IFileInfo[]                           | null   = null;


    private          liveLinkRefreshTimer:               ReturnType<typeof setTimeout>                          | null   = null;
    private          liveLinkRefreshGeneration:          number                                                          = 0;
    private readonly liveLinkSessionAllowedOrigins:      Set<string>                                                     = new Set();
    private          liveLinkTrustResolve:               ((decisions: Map<string, LiveLinkOriginChoice>) => void) | null = null;
    private          liveLinkTrustDecisions:             Map<string, LiveLinkOriginChoice>                      | null   = null;
    private          liveLinkTrustRowDiv:                HTMLDivElement                                         | null   = null;
    private          liveLinkTrustContentDiv:            HTMLDivElement                                         | null   = null;
    private          liveLinkPollContentDiv:             HTMLDivElement                                         | null   = null;
    private          liveLinkPollResult:                 LiveLinkPollResult                                     | null   = null;
    private          liveLinkPolling:                    boolean                                                         = false;
    private          liveLinkRetry:                      (() => Promise<void>)                                  | null   = null;
    private          liveLinkRequestController:          AbortController                                        | null   = null;
    private          liveLinkNextAttemptAt:              Date                                                   | null   = null;
    private          liveLinkLastSuccessfulFetch:        Date                                                   | null   = null;
    private          liveLinkLastAppliedUpdate:          Date                                                   | null   = null;

    //#endregion

    //#region Constructor

    constructor(appEdition?:           string,
                copyright?:            string,
                versionsURL?:          string,
                showFeedbackSection?:  boolean,
                feedbackEMail?:        string[],
                feedbackHotline?:      string[],
                issueURL?:             string) {

        //#region Set parameters

        this.appEdition                = appEdition          ?? "default";
        this.copyright                 = copyright           ?? "";
        this.versionsURL               = versionsURL         ?? "https://chargy.charging.cloud/apps/web/" + this.appEdition + "/versions/";
        this.showFeedbackSection       = showFeedbackSection ?? false;
        this.defaultFeedbackEMail      = feedbackEMail       ?? [];
        this.defaultFeedbackHotline    = feedbackHotline     ?? [];
        this.defaultIssueURL           = issueURL            ?? "";
        this.UILanguage                = this.getInitialUILanguage();

        //#endregion

        //#region Say it when this build weakens a transport rule

        // A build with one of these switches on is a test build, and whoever
        // opens the console should be able to see that it is - the rule it
        // relaxes is otherwise invisible until a document happens to exercise
        // it. A production build never has them on, so this stays quiet where
        // it matters.
        if (allowInsecureTransports)
            console.warn("This build allows unencrypted (http://, ws://) live link transports. It is a development build and must not be deployed.");

        if (allowPrivateNetworkTransports)
            console.warn("This build allows live link transports to hosts on the local network. It is a development build and must not be deployed.");

        //#endregion

        //#region Load external data from web server

        this.loadI18n();
        void this.updateQRCodeScannerAvailability();

        //#endregion

        //#region GUI setup

        this.appDiv                                   = document.getElementById('app')                                      as HTMLDivElement;
        this.headlineDiv                              = document.getElementById('headline')                                 as HTMLDivElement;
        this.verifyframeDiv                           = document.getElementById('verifyframe')                              as HTMLDivElement;

        this.updateAvailableScreen                    = document.getElementById('updateAvailableScreen')                    as HTMLDivElement;
        this.chargingSessionScreenDiv                 = document.getElementById('chargingSessionScreen')                    as HTMLDivElement;
        this.invalidDataSetsScreenDiv                 = document.getElementById('invalidDataSetsScreen')                    as HTMLDivElement;
        this.verificationReportScreenDiv              = document.getElementById('verificationReportScreen')                 as HTMLDivElement;
        this.detailedInfosDiv                         = document.getElementById('detailedInfos')                            as HTMLDivElement;
        this.inputDiv                                 = document.getElementById('input')                                    as HTMLDivElement;
        this.inputInfosDiv                            = document.getElementById('inputInfos')                               as HTMLDivElement;
        this.errorTextDiv                             = document.getElementById('errorText')                                as HTMLDivElement;

        this.applicationHashDiv                       = document.getElementById('applicationHash')                          as HTMLDivElement;
        this.applicationHashValueDiv                  = this.applicationHashDiv.querySelector(".hashValue")                 as HTMLDivElement;
        this.equalityCheckDiv                         = this.applicationHashDiv.querySelector("#equalityCheck")              as HTMLDivElement;

        this.chargyGuiHashDiv                         = document.getElementById('chargyGuiHash')                            as HTMLDivElement;
        this.chargyGuiHashTextDiv                     = this.chargyGuiHashDiv.  querySelector(".hashLabel")                 as HTMLDivElement;
        this.chargyGuiHashValueDiv                    = this.chargyGuiHashDiv.  querySelector(".hashValue")                 as HTMLDivElement;

        this.chargyCoreHashDiv                        = document.getElementById('chargyCoreHash')                           as HTMLDivElement;
        this.chargyCoreHashTextDiv                    = this.chargyCoreHashDiv. querySelector(".hashLabel")                 as HTMLDivElement;
        this.chargyCoreHashValueDiv                   = this.chargyCoreHashDiv. querySelector(".hashValue")                 as HTMLDivElement;

        this.feedbackDiv                              = document.getElementById('feedback')                                 as HTMLDivElement;
        this.feedbackMethodsDiv                       = this.feedbackDiv.       querySelector("#feedbackMethods")           as HTMLDivElement;
        this.showIssueTrackerButton                   = this.feedbackMethodsDiv.querySelector("#showIssueTracker")          as HTMLButtonElement;
        this.feedbackEMailAnchor                      = this.feedbackMethodsDiv.querySelector("#eMail")                     as HTMLAnchorElement;
        this.feedbackHotlineAnchor                    = this.feedbackMethodsDiv.querySelector("#hotline")                   as HTMLAnchorElement;
        this.showImprintButton                        = this.feedbackMethodsDiv.querySelector("#showImprint")               as HTMLButtonElement;

        this.aboutScreenDiv                           = document.getElementById('aboutScreen')                              as HTMLDivElement;
        this.settingsScreenDiv                        = document.getElementById('settingsScreen')                           as HTMLDivElement;
        this.settingsMenuDiv                          = this.settingsScreenDiv. querySelector("#settingsMenu")              as HTMLDivElement;
        this.settingsTrustManagementDiv               = this.settingsScreenDiv.querySelector("#settingsTrustManagement")     as HTMLDivElement;
        this.trustManagement = new TrustManagement(this.settingsTrustManagementDiv, this.trustStore, bundledTrustedPublicKeys,
                                                  key => this.chargy.GetLocalizedMessage(key), () => this.UILanguage, transportAllowances,
                                                  async text => { this.trustManagement.hide(); await this.detectAndConvertContentFormat(text); },
                                                  async(record,chain)=>{
                                                      const ticket=await new POITrustService(this.trustStore,bundledTrustedPublicKeys).beginObservations(record.policyId);
                                                      if(ticket.scope.id!==record.id||ticket.generation!==record.generation)throw new Error('Stored version-history reference changed');
                                                      const head=record.state.heads[JSON.stringify(['live',chain])];if(head===undefined)throw new Error('No observed live head');
                                                      const points=record.state.points.filter(point=>point.kind==='live'&&point.chain===chain),originals:string[]=[];
                                                      let cursor=points.find(point=>point.digest===head.digest);const visited=new Set<string>();
                                                      while(cursor!==undefined&&!visited.has(cursor.digest)){visited.add(cursor.digest);originals.unshift(cursor.original);cursor=points.find(point=>point.digest===cursor?.previous);}
                                                      const state=restoreObservedLive(originals,record.liveEvidence[chain]??'null',record.policyId);state.expectedHistoryGeneration=record.generation;
                                                      this.trustManagement.hide();await this.detectAndConvertContentFormat(originals.at(-1)??'',{recoveredLive:state});
                                                  });
        window.addEventListener('chargy-poi-history-reset',()=>{++this.inputDetectionGeneration;this.clearRenderedChargeData();this.detailedInfosDiv.appendChild(document.createElement('p')).textContent=this.chargy.GetLocalizedMessage('poiObservedResetDone');});
        window.addEventListener('chargy-poi-policy-change',()=>{++this.inputDetectionGeneration;this.clearRenderedChargeData();this.detailedInfosDiv.appendChild(document.createElement('p')).textContent=this.chargy.GetLocalizedMessage('poiTransitionApplied');this.trustManagement.refresh();});
        window.addEventListener('chargy-poi-witness-change',()=>{++this.inputDetectionGeneration;this.clearRenderedChargeData();this.detailedInfosDiv.appendChild(document.createElement('p')).textContent=this.chargy.GetLocalizedMessage('poiWitnessChanged');this.trustManagement.refresh();});
        window.addEventListener('chargy-poi-observations-changed',()=>{
            // Keep independent original decoding: its new panel must check the committed journal.
            // Dropping that input could hide a concurrently supplied authenticated contradiction.
            this.stopLiveLinkRefresh();
            this.closeLiveLinkTrustDialog();
            this.sessionPOIPanel?.recheckAfterObservations();
            this.renderLiveLinkPollStatus();
            this.trustManagement.observationsChanged();
        });
        new MutationObserver(() => {
            if (this.chargingSessionScreenDiv.style.display === 'none') {
                this.sessionPOIPanel?.dispose(); this.sessionPOIPanel = null;
            }
        }).observe(this.chargingSessionScreenDiv, { attributes: true, attributeFilter: ['style'] });
        this.settingsTrustedOriginsDiv                = this.settingsScreenDiv. querySelector("#settingsTrustedOrigins")    as HTMLDivElement;
        this.settingsTrustedOriginsEntry              = this.settingsScreenDiv. querySelector("#settingsTrustedOriginsEntry") as HTMLButtonElement;
        this.trustedOriginsListDiv                    = this.settingsScreenDiv. querySelector("#trustedOriginsList")        as HTMLDivElement;
        this.noTrustedOriginsDiv                      = this.settingsScreenDiv. querySelector("#noTrustedOrigins")          as HTMLDivElement;
        this.trustRetentionEnabledInput               = this.settingsScreenDiv. querySelector("#trustRetentionEnabled")     as HTMLInputElement;
        this.trustRetentionMonthsInput                = this.settingsScreenDiv. querySelector("#trustRetentionMonths")      as HTMLInputElement;
        this.trustRetentionMonthsInput.min            = minimumRetentionMonths.toString();
        this.trustRetentionMonthsInput.max            = maximumRetentionMonths.toString();

        // Loading the store prunes expired decisions and rewrites anything
        // stored in an outdated shape - worth doing once at startup, so stale
        // entries leave storage even in a session that never touches trust.
        this.loadTrustedOrigins();
        this.imprintScreenDiv                         = document.getElementById('imprintScreen')                            as HTMLDivElement;
        this.softwareInfosDiv                         = this.aboutScreenDiv.    querySelector("#softwareInfos")             as HTMLDivElement;
        this.openSourceLibsDiv                        = this.aboutScreenDiv.    querySelector("#openSourceLibs")            as HTMLDivElement;

        this.languageButton                           = document.getElementById('languageButton')                           as HTMLButtonElement;
        this.languageMenuDiv                          = document.getElementById('languageMenu')                             as HTMLDivElement;
        this.languageFlagImage                        = document.getElementById('languageFlag')                             as HTMLImageElement;
        this.updateAvailableButton                    = document.getElementById('updateAvailableButton')                    as HTMLButtonElement;
        this.settingsButton                           = document.getElementById('settingsButton')                           as HTMLButtonElement;
        this.aboutButton                              = document.getElementById('aboutButton')                              as HTMLButtonElement;
        this.fullScreenButton                         = document.getElementById('fullScreenButton')                         as HTMLButtonElement;

        this.chargingTariffDetailsDiv                 = document.getElementById('chargingTariffDetails')                    as HTMLDivElement;
        this.chargingTariffDetailsLeftButton          = this.chargingTariffDetailsDiv.querySelector(".overlayLeftButton")   as HTMLButtonElement;
        this.chargingTariffDetailsLeftButton.onclick  = ():void => {
                                                            this.closeModalOverlay(this.chargingTariffDetailsDiv);
                                                        }

        this.chargingPeriodDetailsDiv                 = document.getElementById('chargingPeriodDetails')                    as HTMLDivElement;
        this.chargingPeriodDetailsLeftButton          = this.chargingPeriodDetailsDiv.querySelector(".overlayLeftButton")   as HTMLButtonElement;
        this.chargingPeriodDetailsLeftButton.onclick  = ():void => {
                                                            this.closeModalOverlay(this.chargingPeriodDetailsDiv);
                                                        }

        this.measurementsDetailsDiv                   = document.getElementById('measurementsDetails')                      as HTMLDivElement;
        this.measurementsDetailsLeftButton            = this.measurementsDetailsDiv.querySelector(".overlayLeftButton")     as HTMLButtonElement;
        this.measurementsDetailsLeftButton.onclick    = ():void => {
                                                            this.closeModalOverlay(this.measurementsDetailsDiv);
                                                        }

        this.issueTrackerDiv                          = document.getElementById('issueTracker')                             as HTMLDivElement;
        this.issueTrackerText                         = this.issueTrackerDiv.   querySelector(".overlayText")               as HTMLDivElement;
        this.privacyStatement                         = this.issueTrackerDiv.   querySelector("#privacyStatement")          as HTMLDivElement;
        this.showPrivacyStatement                     = this.issueTrackerDiv.   querySelector("#showPrivacyStatement")      as HTMLButtonElement;
        this.privacyStatementAccepted                 = this.issueTrackerDiv.   querySelector("#privacyStatementAccepted")  as HTMLInputElement;
        this.sendIssueButton                          = this.issueTrackerDiv.   querySelector("#sendIssueButton")           as HTMLButtonElement;
        this.issueTrackerLeftButton                   = this.issueTrackerDiv.   querySelector(".overlayLeftButton")         as HTMLButtonElement;
        this.issueTrackerLeftButton.onclick           = ():void => {
                                                            this.closeModalOverlay(this.issueTrackerDiv);
                                                        }

        this.pkiDetailsDiv                            = document.getElementById('pkiDetails')                               as HTMLDivElement;
        this.pkiDetailsLeftButton                     = this.pkiDetailsDiv.querySelector(".overlayLeftButton")              as HTMLButtonElement;
        this.pkiDetailsLeftButton.onclick             = ():void => {
                                                            this.closeModalOverlay(this.pkiDetailsDiv);
                                                        }

        this.liveLinkTrustDialogDiv                   = document.getElementById('liveLinkTrustDialog')                     as HTMLDivElement;
        this.liveLinkTrustDocumentDiv                 = this.liveLinkTrustDialogDiv.querySelector("#liveLinkTrustDocument")    as HTMLDivElement;
        this.liveLinkTrustOriginsDiv                  = this.liveLinkTrustDialogDiv.querySelector("#liveLinkTrustOrigins")     as HTMLDivElement;
        this.liveLinkTrustLeftButton                  = this.liveLinkTrustDialogDiv.querySelector(".overlayLeftButton")        as HTMLButtonElement;

        // The back arrow answers with whatever has been decided so far; the
        // rest of the origins stay undecided and are simply not polled.
        this.liveLinkTrustLeftButton.onclick          = ():void => { this.resolveLiveLinkTrust(); };


        this.fileInputButton                          = document.getElementById('fileInputButton')                          as HTMLButtonElement;
        this.qrScanButton                             = document.getElementById('qrScanButton')                             as HTMLButtonElement;
        this.pasteButton                              = document.getElementById('pasteButton')                              as HTMLButtonElement;

        this.qrCodeScannerDiv                         = document.getElementById('qrCodeScanner')                            as HTMLDivElement;
        this.qrCodeScannerVideo                       = this.qrCodeScannerDiv.querySelector("#qrCodeScannerVideo")          as HTMLVideoElement;
        this.qrCodeScannerCanvas                      = this.qrCodeScannerDiv.querySelector("#qrCodeScannerCanvas")         as HTMLCanvasElement;
        this.qrCodeScannerStatusDiv                   = this.qrCodeScannerDiv.querySelector("#qrCodeScannerStatus")         as HTMLDivElement;
        this.qrCodeScannerErrorDiv                    = this.qrCodeScannerDiv.querySelector(".headline .error")             as HTMLDivElement;
        this.qrCodeScannerResultDiv                   = this.qrCodeScannerDiv.querySelector("#qrCodeScannerResult")         as HTMLDivElement;
        this.qrCodeScannerResultText                  = this.qrCodeScannerDiv.querySelector("#qrCodeScannerResultText")     as HTMLPreElement;
        this.qrCodeScannerRawContentDiv               = this.qrCodeScannerDiv.querySelector("#qrCodeScannerRawContent")     as HTMLDivElement;
        this.qrCodeScannerTrustAnchorDiv              = this.qrCodeScannerDiv.querySelector("#qrCodeScannerTrustAnchorPreview") as HTMLDivElement;
        this.qrCodeScannerTrustAnchorActionsDiv       = this.qrCodeScannerDiv.querySelector("#qrCodeScannerTrustAnchorActions") as HTMLDivElement;
        this.qrCodeScannerURLActionsDiv               = this.qrCodeScannerDiv.querySelector("#qrCodeScannerURLActions")     as HTMLDivElement;
        this.qrCodeScannerOpenURLButton               = this.qrCodeScannerDiv.querySelector("#qrCodeScannerOpenURLButton")  as HTMLButtonElement;
        this.qrCodeScannerRescanButton                = this.qrCodeScannerDiv.querySelector("#qrCodeScannerRescanButton")   as HTMLButtonElement;
        this.qrCodeScannerCancelButton                = this.qrCodeScannerDiv.querySelector(".overlayLeftButton")           as HTMLButtonElement;

        this.inputButtonsDiv                          = document.getElementById('inputButtons')                             as HTMLDivElement;
        this.backButton                               = this.inputButtonsDiv.   querySelector("#backButton")                as HTMLButtonElement;

        this.exportButtonDiv                          = document.getElementById('exportButtonDiv')                          as HTMLDivElement;
        this.exportButton                             = this.exportButtonDiv.   querySelector("#exportButton")              as HTMLButtonElement;
        this.verificationReportButton                 = this.exportButtonDiv.   querySelector("#verificationReportButton")  as HTMLButtonElement;

        //#endregion

        this.chargy                                   = new Chargy(
                                                            this.i18n,
                                                            [ this.UILanguage ]
                                                        );

        this.setUILanguage(this.UILanguage, false);
        this.loadPackageMetadata();
        this.setupLanguageSelector();
        this.setupAccessibleKeyboardNavigation();


        //#region OnWindowResize

        window.onresize = (): void => {
            this.verifyframeDiv.style.maxHeight = (this.appDiv.clientHeight - this.headlineDiv.clientHeight).toString() + "px";
        }

        // Call it once on application start
        window.dispatchEvent(new Event("resize"));

        //#endregion

        //#region Set infos of the feedback section

        this.UpdateFeedbackSection();

        //#endregion

        void this.handleDeepLinkVerificationData();

        //#region The Issue tracker

        this.showPrivacyStatement.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            this.privacyStatement.style.display = "block";
            this.issueTrackerText.scrollTop = this.issueTrackerText.scrollHeight;
        }

        this.privacyStatementAccepted.onchange = (): void => {
            this.sendIssueButton.disabled  = !this.privacyStatementAccepted.checked;
        }

        this.sendIssueButton.onclick = (ev: MouseEvent): void => {

            ev.preventDefault();

            try
            {

                //#region Collect issue data...

                const newIssueForm = document.getElementById('newIssueForm') as HTMLFormElement;

                const queryRequired = (selector: string): Element => {

                    const element = newIssueForm.querySelector(selector);

                    if (element == null)
                        throw new Error("Missing issue form element: " + selector);

                    return element;

                };

                const queryInput = (selector: string): HTMLInputElement => {

                    const element = queryRequired(selector);

                    if (!(element instanceof HTMLInputElement))
                        throw new Error("Issue form element is not an input: " + selector);

                    return element;

                };

                const querySelect = (selector: string): HTMLSelectElement => {

                    const element = queryRequired(selector);

                    if (!(element instanceof HTMLSelectElement))
                        throw new Error("Issue form element is not a select: " + selector);

                    return element;

                };

                const queryTextArea = (selector: string): HTMLTextAreaElement => {

                    const element = queryRequired(selector);

                    if (!(element instanceof HTMLTextAreaElement))
                        throw new Error("Issue form element is not a textarea: " + selector);

                    return element;

                };

                const packageJson = this.packageJson as { version?: unknown };
                const data: chargyInterfaces.IssueReportPayload = {
                    timestamp:                  new Date().toISOString(),
                    chargyVersion:              typeof packageJson.version === "string" ? packageJson.version : "",
                    platform:                   process.platform,
                    invalidCTR:                 queryInput("#invalidCTR").checked,
                    InvalidStationData:         queryInput("#InvalidStationData").checked,
                    invalidSignatures:          queryInput("#invalidSignatures").checked,
                    invalidCertificates:        queryInput("#invalidCertificates").checked,
                    transparencenySoftwareBug:  queryInput("#transparencenySoftwareBug").checked,
                    DSGVO:                      queryInput("#DSGVO").checked,
                    BITV:                       queryInput("#BITV").checked,
                    description:                queryTextArea("#issueDescription").value,
                    name:                       queryInput("#issueName").value,
                    phone:                      queryInput("#issuePhone").value,
                    eMail:                      queryInput("#issueEMail").value
                };

                if (querySelect("#includeCTR").value == "yes")
                {
                    try
                    {

                        const ctr = this.getChargeTransparencyRecordExportJSON();

                        if (ctr !== "{}")
                            data["chargeTransparencyRecord"] = ctr;

                    }
                    catch
                    {
                        // Optional diagnostic attachment; the issue report itself can still be sent.
                    }
                }

                //#endregion

                //#region Send issue to API

                const sendIssue = new XMLHttpRequest();

                sendIssue.open("SUBMIT",
                               this.defaultIssueURL,
                               true);
                sendIssue.setRequestHeader('Content-type', 'application/json');

                sendIssue.onreadystatechange = (): void => {

                    // 0 UNSENT | 1 OPENED | 2 HEADERS_RECEIVED | 3 LOADING | 4 DONE
                    if (sendIssue.readyState == 4) {

                        if (sendIssue.status == 201) { // HTTP 201 - Created
                            this.closeModalOverlay(this.issueTrackerDiv);
                            //ToDo: Show thank you for your issue!
                        }

                        else
                        {
                            alert(this.chargy.GetLocalizedMessage("issueSubmitFailed"));
                        }

                    }

                }

                sendIssue.send(JSON.stringify(data));

                //#endregion

            }
            catch (exception)
            {
                alert(this.chargy.GetLocalizedMessage("issueSubmitFailed") + ": " + (exception instanceof Error ? exception.message : String(exception)));
            }

        }

        //#endregion


        //#region Handle the 'Update available'-button

        this.updateAvailableButton.onclick = (): void => {
            this.updateAvailableScreen.style.display     = "block";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = "none";
            this.aboutScreenDiv.style.display            = "none";
            this.settingsScreenDiv .style.display            = "none";
            this.imprintScreenDiv.style.display          = "none";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.inputButtonsDiv.style.display           = "block";
            this.exportButtonDiv.style.display           = "none";
        }

        //#endregion

        //#region Handle the 'Settings'-button

        this.settingsButton.onclick = (): void => {

            this.showSettingsMenu();

            this.updateAvailableScreen.style.display     = "none";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = "none";
            this.aboutScreenDiv.style.display            = "none";
            this.settingsScreenDiv.style.display         = "block";
            this.imprintScreenDiv.style.display          = "none";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.inputButtonsDiv.style.display           = "block";
            this.exportButtonDiv.style.display           = "none";

        }

        this.settingsTrustedOriginsEntry.onclick = (): void => {
            this.refreshTrustedOriginsList();
            this.settingsMenuDiv.style.display           = "none";
            this.settingsTrustedOriginsDiv.style.display = "block";
        }

        (document.getElementById("settingsTrustManagementEntry") as HTMLButtonElement).onclick = (): void => {
            this.settingsMenuDiv.style.display = "none";
            this.settingsTrustedOriginsDiv.style.display = "none";
            this.trustManagement.open();
        };

        // How long decisions are kept. Turning retention on prunes on the very
        // next load, so entries older than the chosen span disappear right
        // away - which is the point, not an accident: the setting says what
        // may still exist, not only what may be newly written.
        this.trustRetentionEnabledInput.onchange = (): void => {

            const store = this.loadTrustedOrigins();

            store.retentionMonths = this.trustRetentionEnabledInput.checked
                                        ? sanitizeRetentionMonths(this.trustRetentionMonthsInput.valueAsNumber)
                                        : null;

            this.saveTrustedOrigins(store);
            this.refreshTrustedOriginsList();

        };

        this.trustRetentionMonthsInput.onchange = (): void => {

            const store = this.loadTrustedOrigins();

            if (store.retentionMonths !== null)
            {
                store.retentionMonths = sanitizeRetentionMonths(this.trustRetentionMonthsInput.valueAsNumber);
                this.saveTrustedOrigins(store);
            }

            this.refreshTrustedOriginsList();

        };

        //#endregion

        //#region Handle the 'About'-button

        this.aboutButton.onclick = async (): Promise<void> => {

            this.updateAvailableScreen.style.display     = "none";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = "none";
            this.aboutScreenDiv.style.display            = "block";
            this.settingsScreenDiv .style.display            = "none";
            this.imprintScreenDiv.style.display          = "none";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.inputButtonsDiv.style.display           = "block";
            this.exportButtonDiv.style.display           = "none";

            //#region Check application hash signatures, when given...

            if (this.currentAppInfos     != null &&
                this.currentVersionInfos != null &&
                this.currentPackage      != null &&
                this.applicationHash     != "")
            {

                // children[2] is #equalityCheck, which calcApplicationHash writes the outcome
                // of the version check into. Nothing ever assigns currentAppInfos,
                // currentVersionInfos or currentPackage - they are readonly and null - so this
                // block cannot run today; were it ever wired up, it would have to write its
                // signature result somewhere else instead of over that sentence.
                const sigHeadDiv = this.applicationHashDiv.children[2];

                if (sigHeadDiv != null)
                {

                    // Bad hash value
                    if (this.currentPackage.cryptoHashes.SHA512.replace("0x", "") !== this.applicationHash)
                        setIconContent(sigHeadDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("invalidHashValue"));

                    // At least the same hash value...
                    else
                    {

                        if (this.currentPackage.signatures == null || this.currentPackage.signatures.length == 0)
                        {
                            setIconContent(sigHeadDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("validHashValue"));
                        }

                        // Some crypto signatures found...
                        else
                        {

                            sigHeadDiv.textContent = this.chargy.GetLocalizedMessage("confirmedBy");

                            const signaturesDiv = this.applicationHashDiv.children[3];

                            if (signaturesDiv != null)
                            {
                                for (const signature of this.currentPackage.signatures)
                                {

                                    const signatureDiv = signaturesDiv.appendChild(document.createElement('div'));
                                    const signatureResult = await this.checkApplicationHashSignature(this.currentAppInfos,
                                                                                                     this.currentVersionInfos,
                                                                                                     this.currentPackage,
                                                                                                     signature);

                                    setIconContent(signatureDiv,
                                                   signatureResult.valid ? "fas fa-check-circle" : "fas fa-times-circle",
                                                   signatureResult.label,
                                                   "");

                                }
                            }

                        }

                    }

                }

            }

            //#endregion

        }

        //#endregion

        //#region Handle the 'Full Screen'-button

        this.fullScreenButton.onclick = (): void => {
            if (document.fullscreenElement)
            {
                this.measurementsDetailsDiv.classList.remove("fullScreen");
                chargyLib.closeFullscreen();
                setIconContent(this.fullScreenButton, "fas fa-expand");
            }
            else
            {
                this.measurementsDetailsDiv.classList.add("fullScreen");
                chargyLib.openFullscreen();
                setIconContent(this.fullScreenButton, "fas fa-compress");
            }
        }

        //#endregion


        //#region Handle the 'back'-button

        this.backButton.onclick = (): void => {

            if (this.settingsScreenDiv.style.display !== "none" && this.settingsTrustManagementDiv.hidden === false)
            {
                if (!this.trustManagement.back())
                    this.showSettingsMenu();
                return;
            }

            // One level back within the settings screen, not out of it: from
            // the trusted origins sub-page to the settings menu.
            if (this.settingsScreenDiv.style.display        !== "none" &&
                this.settingsTrustedOriginsDiv.style.display !== "none")
            {
                this.showSettingsMenu();
                return;
            }

            // A created report was opened from a record, so back leads to that record.
            if (this.showVerificationReportSource())
                return;

            this.updateAvailableScreen.style.display     = "none";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = 'flex';
            this.aboutScreenDiv.style.display            = "none";
            this.settingsScreenDiv .style.display            = "none";
            this.imprintScreenDiv.style.display          = "none";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.inputButtonsDiv.style.display           = "none";
            this.exportButtonDiv.style.display           = "none";
            this.capturedVerificationInputs              = null;
            this.fileInput.value                         = "";
            this.detailedInfosDiv.replaceChildren();
            this.currentChargeTransparencyRecord         = null;
            this.currentChargeTransparencyLiveLink       = null;
            this.currentLiveLinkMeterValues              = null;
            this.currentPublicKeyLookup                  = null;
            this.currentSimpleURL                        = null;
            this.currentGlobalError                      = null;

            this.minlat =  1000;
            this.maxlat = -1000;
            this.minlng =  1000;
            this.maxlng = -1000;

        }

        //#endregion

        //#region Handle the 'export'-button

        this.exportButton.onclick = async (): Promise<void> => {

            try
            {

                const json      = this.getChargeTransparencyRecordExportJSON();
                const fileName  = "chargy-export.json";

                const showSaveFilePicker = (window as WindowWithSaveFilePicker).showSaveFilePicker;

                if (typeof showSaveFilePicker === "function") {
                    const fileHandle = await showSaveFilePicker({
                        suggestedName: fileName,
                        types: [
                            {
                                description: "JSON file",
                                accept: {
                                    "application/json": [".json"]
                                }
                            }
                        ]
                    });

                    const writable = await fileHandle.createWritable();
                    await writable.write(json);
                    await writable.close();
                    return;
                }

                const blob = new Blob([ json ], { type: "application/json;charset=utf-8" });
                const url  = URL.createObjectURL(blob);

                const link = document.createElement("a");
                link.href = url;
                link.download = fileName;
                link.click();

                URL.revokeObjectURL(url);

            }
            catch (exception) {
                const message = exception instanceof Error
                    ? exception.message
                    : String(exception);

                alert(`${this.chargy.GetLocalizedMessage("exportFailed")}${message}`);
            }

        }

        //#endregion


        //#region Handle the 'create verification report'-button

        this.verificationReportButton.onclick = (): void => {
            void this.createAndShowVerificationReport();
        }

        //#endregion


        //#region Modify external links to be opened in the external web browser

        const linkButtons  = document.querySelectorAll<HTMLButtonElement>('button.linkButton[href]');

        for (const linkButton of linkButtons) {

            linkButton.onclick = function (this: GlobalEventHandlers, ev: MouseEvent): void {

                ev.preventDefault();
                const link = linkButton.getAttribute("href") ?? "";

                if (link && (link.startsWith("http://") || link.startsWith("https://")))
                    window.open(link, '_blank', 'noopener,noreferrer');

            };

        }

        //#endregion


        //#region Handle the 'fileInput'-button

        this.fileInput  = document.getElementById('fileInput')  as HTMLInputElement;
        this.fileInputButton.onclick = (): void => {
            this.fileInput.value = '';
            this.fileInput.click();
        }

        this.fileInput.onchange = async (ev: Event): Promise<void> => {

            const input = ev.target;

            if (input instanceof HTMLInputElement &&
                input.files != null)
            {
                await this.readFilesFromDiskInBrowser(input.files);
            }

        }

        //#endregion

        //#region Handle Drag'n'Drop of charge transparency files

        this.inputDiv.addEventListener('dragenter', (event: DragEvent) => {
            event.preventDefault();
            (event.currentTarget as HTMLDivElement).classList.add('over');
        }, false);

        this.inputDiv.addEventListener('dragover',  (event: DragEvent) => {
            event.stopPropagation();
            event.preventDefault();
            if (event.dataTransfer != null)
                event.dataTransfer.dropEffect = 'copy';
            (event.currentTarget as HTMLDivElement).classList.add('over');
        }, false);

        this.inputDiv.addEventListener('dragleave', (event: DragEvent) => {
            (event.currentTarget as HTMLDivElement).classList.remove('over');
        }, false);

        this.inputDiv.addEventListener('drop',      (event: DragEvent) => {
            event.stopPropagation();
            event.preventDefault();
            (event.currentTarget as HTMLDivElement).classList.remove('over');
            if (event.dataTransfer?.files != null)
                void this.readFilesFromDiskInBrowser(event.dataTransfer.files);
        }, false);

        //#endregion

        //#region Handle the 'paste'-button

        this.pasteButton.onclick = async (): Promise<void>  => {
            await this.readClipboard();
        }

        //#endregion

        //#region Handle the 'qrScan'-button

        this.qrScanButton.onclick = async (ev: MouseEvent): Promise<void> => {
            ev.preventDefault();
            await this.openQRCodeScanner();
        }

        this.qrCodeScannerCancelButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            this.closeQRCodeScanner();
        }

        this.qrCodeScannerRescanButton.onclick = async (ev: MouseEvent): Promise<void> => {
            ev.preventDefault();
            if (this.qrCodeScannerStream == null)
                await this.openQRCodeScanner();
            else
                this.resumeQRCodeScanner();
        }

        this.qrCodeScannerOpenURLButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();

            if (this.qrCodeScannerLastURL != null)
            {
                window.open(this.qrCodeScannerLastURL.href, "_blank", "noopener,noreferrer");
                this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("urlWasOpened"));
            }
        }

        void this.updateQRCodeScannerAvailability();
        getMediaDevices()?.addEventListener("devicechange", () => {
            void this.updateQRCodeScannerAvailability();
        });

        //#endregion


        this.map   = L.map(document.getElementById('map') as HTMLElement);
        this.map.setView([50.9279287, 11.5731785], 12);

        const accessToken = 'pk.eyJ1IjoiYWh6ZiIsImEiOiJOdEQtTkcwIn0.Cn0iGqUYyA6KPS8iVjN68w';

        L.tileLayer(`https://api.mapbox.com/styles/v1/{id}/tiles/{z}/{x}/{y}?access_token=${accessToken}`, {
            attribution:  '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a> <strong><a href="https://www.mapbox.com/map-feedback/" target="_blank">Improve this map</a></strong>',
            tileSize:      512,
            maxZoom:        18,
            zoomOffset:     -1,
            id:           'mapbox/light-v10'
        }).addTo(this.map);


        //#region Calculate application hash and load signatures

        void this.calcApplicationHash();

        //#endregion

    }

    //#endregion


    //#region UI language handling

    private getInitialUILanguage(): SupportedLanguage {

        const storedLanguage = localStorage.getItem("ChargyUILanguage");

        if (this.isSupportedLanguage(storedLanguage))
            return storedLanguage;

        const browserLanguages = [
            navigator.language,
            ...(navigator.languages)
        ].map(language => language.toLowerCase());

        for (const supportedLanguage of supportedLanguages)
            if (browserLanguages.includes(supportedLanguage))
                return supportedLanguage;

        for (const supportedLanguage of supportedLanguages)
            if (browserLanguages.some(language => language.startsWith(supportedLanguage + "-")))
                return supportedLanguage;

        return "en";

    }

    private isSupportedLanguage(language: string|null|undefined): language is SupportedLanguage {

        return supportedLanguages.includes(language as SupportedLanguage);

    }

    private getSessionWarnings(chargingSession: chargeTransparencyRecord.IChargingSession): SessionWarning[] {

        const warnings: SessionWarning[] = [];

        if (chargingSession.verificationResult?.warnings)
            warnings.push(...chargingSession.verificationResult.warnings.map(warning => ({
                ...warning,
                source: this.chargy.GetLocalizedMessage("sessionValidationLabel")
            })));

        if (chargingSession.ctr?.warnings &&
            chargingSession.ctr.warnings.length > 0)
            //chargingSession.verificationResult?.status === chargyInterfaces.SessionVerificationResult.InplausibleMeasurement)
        {
            warnings.push(...chargingSession.ctr.warnings.map(warning => ({
                ...warning,
                source: this.chargy.GetLocalizedMessage("chargeTransparencyRecordLabel")
            })));
        }

        for (const measurement of chargingSession.measurements ?? []) {

            if (measurement.verificationResult?.warnings)
                warnings.push(...measurement.verificationResult.warnings.map(warning => ({
                    ...warning,
                    source: measurement.name
                })));

            for (const measurementValue of measurement.values) {

                if (measurementValue.warnings)
                    warnings.push(...measurementValue.warnings.map(warning => ({
                        ...warning,
                        source: measurementValue.timestamp
                    })));

                if (measurementValue.result?.warnings)
                    warnings.push(...measurementValue.result.warnings.map(warning => ({
                        ...warning,
                        source: measurementValue.timestamp
                    })));

            }

        }

        return warnings;

    }

    private hasSessionWarnings(chargingSession: chargeTransparencyRecord.IChargingSession): boolean {
        return this.getSessionWarnings(chargingSession).length > 0;
    }

    private isWarningSession(chargingSession: chargeTransparencyRecord.IChargingSession): boolean {
        return chargingSession.verificationResult?.status === chargyInterfaces.SessionVerificationResult.InplausibleMeasurement ||
               this.hasSessionWarnings(chargingSession);
    }

    private setupLanguageSelector(): void {

        this.languageButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            ev.stopPropagation();

            const isOpen = this.languageMenuDiv.classList.toggle("open");
            this.languageButton.setAttribute("aria-expanded", isOpen ? "true" : "false");
        };

        for (const languageMenuButton of Array.from(this.languageMenuDiv.querySelectorAll<HTMLButtonElement>("button[data-language]")))
        {
            languageMenuButton.onclick = (ev: MouseEvent): void => {

                ev.preventDefault();
                ev.stopPropagation();

                const language = languageMenuButton.dataset["language"];
                if (this.isSupportedLanguage(language))
                    this.setUILanguage(language);
                };

        }

        document.addEventListener("click", () => {
            this.languageMenuDiv.classList.remove("open");
            this.languageButton.setAttribute("aria-expanded", "false");
        });

    }

    private getModalOverlays(): HTMLDivElement[] {
        return [
            this.qrCodeScannerDiv,
            this.liveLinkTrustDialogDiv,
            this.issueTrackerDiv,
            this.measurementsDetailsDiv,
            this.chargingPeriodDetailsDiv,
            this.chargingTariffDetailsDiv,
            this.pkiDetailsDiv
        ];
    }

    private getVisibleModalOverlay(): HTMLDivElement | null {
        for (const overlay of this.getModalOverlays())
        {
            if (isElementVisible(overlay))
                return overlay;
        }
        return null;
    }

    private openModalOverlay(overlay: HTMLDivElement): void {

        const active = document.activeElement;
        if (active instanceof HTMLElement && !this.getModalOverlays().some(modal => modal.contains(active)))
            this.activeOverlayTrigger = active;

        overlay.style.display = "block";
        focusDialogOnOpen(overlay);

    }

    private closeModalOverlay(overlay: HTMLDivElement): void {

        overlay.style.display = "none";

        const trigger = this.activeOverlayTrigger;
        if (trigger !== null && trigger.isConnected && this.getVisibleModalOverlay() === null)
        {
            this.activeOverlayTrigger = null;
            trigger.focus();
        }

    }

    private setupAccessibleKeyboardNavigation(): void {

        document.addEventListener("keydown", (event: KeyboardEvent) => {

            const visibleOverlay = this.getVisibleModalOverlay();
            if (visibleOverlay !== null)
            {
                if (event.key === "Escape")
                {
                    event.preventDefault();
                    if (visibleOverlay === this.qrCodeScannerDiv)
                        this.closeQRCodeScanner();
                    else if (visibleOverlay === this.liveLinkTrustDialogDiv)
                        this.resolveLiveLinkTrust();
                    else
                        this.closeModalOverlay(visibleOverlay);
                    return;
                }

                if (event.key === "Tab")
                    trapFocusInDialog(visibleOverlay, event);

                return;
            }

            if (event.key === "Escape" && this.languageMenuDiv.classList.contains("open"))
            {
                event.preventDefault();
                this.languageMenuDiv.classList.remove("open");
                this.languageButton.setAttribute("aria-expanded", "false");
                this.languageButton.focus();
            }

        });

    }

    private setUILanguage(language: SupportedLanguage,
                          persist: boolean = true): void {

        this.UILanguage = language;
        this.chargy.SetUILanguages([ language ]);
        chargyLib.setUILocale(language);

        if (persist)
            localStorage.setItem("ChargyUILanguage", language);

        this.applyTranslations();
        this.rerenderCurrentView();

    }

    private applyTranslations(): void {

        document.documentElement.lang = this.UILanguage;
        document.title = this.chargy.GetLocalizedMessage("appHeadline");

        for (const element of Array.from(document.querySelectorAll<HTMLElement>("[data-i18n-key]")))
        {
            const key = element.dataset["i18nKey"];
            if (key != null)
                setLocalizedContent(element, this.chargy.GetLocalizedMessage(key));
        }

        this.chargyGuiHashTextDiv.textContent =
            this.chargy.GetLocalizedMessage("chargyGuiHashLabel").replace("{version}", guiPackageJson.version);

        this.chargyCoreHashTextDiv.textContent =
            this.chargy.GetLocalizedMessage("chargyCoreHashLabel").replace("{version}", corePackageJson.version);

        // An icon and a version number in the sentence, so the loop above cannot redo this one:
        // it would leave the icon out and "{version}" in. Drawing the stored outcome again is
        // the whole of it - the comparison itself is not repeated.
        if (this.lastVersionCheckOutcome !== null)
            this.showVersionCheckOutcome(this.lastVersionCheckOutcome);

        for (const element of Array.from(document.querySelectorAll<HTMLElement>("[data-i18n-title-key]")))
        {
            const key = element.dataset["i18nTitleKey"];
            if (key != null)
                element.title = this.chargy.GetLocalizedMessage(key);
        }

        for (const element of Array.from(document.querySelectorAll<HTMLElement>("[data-i18n-aria-label-key]")))
        {
            const key = element.dataset["i18nAriaLabelKey"];
            if (key != null)
                element.setAttribute("aria-label", this.chargy.GetLocalizedMessage(key));
        }

        for (const element of Array.from(document.querySelectorAll<HTMLInputElement>("[data-i18n-placeholder-key]")))
        {
            const key = element.dataset["i18nPlaceholderKey"];
            if (key != null)
                element.placeholder = this.chargy.GetLocalizedMessage(key);
        }

        this.languageButton.title = this.chargy.GetLocalizedMessage("languageButtonTitle");
        this.languageButton.setAttribute("aria-label", this.languageButton.title);
        this.languageMenuDiv.classList.remove("open");
        this.languageButton.setAttribute("aria-expanded", "false");

        this.languageFlagImage.src = "images/flags/" + this.UILanguage + ".svg";

        for (const languageMenuButton of Array.from(this.languageMenuDiv.querySelectorAll<HTMLButtonElement>("button[data-language]")))
        {
            const isActive = languageMenuButton.dataset["language"] === this.UILanguage;
            languageMenuButton.classList.toggle("active", isActive);
            languageMenuButton.setAttribute("aria-pressed", isActive ? "true" : "false");
        }

    }

    private rerenderCurrentView(): void {

        if (this.qrCodeScannerTrustAnchor != null) {
            if (this.qrCodeScannerTrustAnchorData !== null)
                void this.refreshQRCodeScannerTrustAnchorData().catch(() => {
                    this.qrCodeScannerErrorDiv.textContent = this.chargy.GetLocalizedMessage("trustStorageError");
                });
            else
                this.showQRCodeScannerTrustAnchor(this.qrCodeScannerTrustAnchor);
        }

        this.trustManagement.refresh();

        if (this.settingsScreenDiv.style.display !== "none" &&
            this.settingsTrustedOriginsDiv.style.display !== "none")
        {
            this.refreshTrustedOriginsList();
        }

        if (this.currentVerificationReport != null &&
            this.verificationReportScreenDiv.style.display !== "none")
        {
            this.renderCurrentVerificationReport();
            return;
        }

        if (this.currentChargeTransparencyRecord != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showChargeTransparencyRecord(this.currentChargeTransparencyRecord);
            return;
        }

        if (this.currentChargeTransparencyLiveLink != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showChargeTransparencyLiveLink(this.currentChargeTransparencyLiveLink,
                                                this.currentLiveLinkMeterValues);
            return;
        }

        if (this.currentPublicKeyLookup != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showPublicKeyInfo(this.currentPublicKeyLookup);
            return;
        }

        if (this.currentSimpleURL != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showSimpleURL(this.currentSimpleURL);
            return;
        }

        if (this.currentGlobalError != null &&
            this.errorTextDiv.style.display !== "none")
        {
            this.doGlobalError(this.currentGlobalError);
        }

    }

    //#endregion


    //#region (private) loadI18n()

    private loadI18n(): void {
        Object.assign(this.i18n, coreI18n, webAppI18n);
    }

    //#endregion

    //#region (private) loadPackageMetadata()

    private loadPackageMetadata(): void {
        try {

            Object.assign(this.packageJson, parsePackageMetadata(__CHARGY_PACKAGE_METADATA__));

            const asString = (txt: string | undefined): string => txt ?? "";

            const coreDependencies = corePackageJson.dependencies as Record<string, string>;
            const packageVersion   = (packageName: string): string =>
                (this.packageJson.dependencies?.[packageName] ?? coreDependencies[packageName])?.replace(/[^0-9.]/g, "") ?? "";

            //#region Set infos of the about section

                this.appVersion = asString(this.packageJson.version);


                (this.softwareInfosDiv. querySelector("#appEdition")             as HTMLSpanElement).textContent = this.appEdition;
                (this.softwareInfosDiv. querySelector("#appVersion")             as HTMLSpanElement).textContent = this.appVersion;
                (this.softwareInfosDiv. querySelector("#copyright")              as HTMLSpanElement).textContent = this.copyright;

                (this.openSourceLibsDiv.querySelector("#chargyVersion")          as HTMLSpanElement).textContent = this.appVersion;
                (this.openSourceLibsDiv.querySelector("#chargyGUIVersion")       as HTMLSpanElement).textContent = guiPackageJson.version;
                (this.openSourceLibsDiv.querySelector("#chargyCoreVersion")      as HTMLSpanElement).textContent = corePackageJson.version;
                 this.chargyGuiHashValueDiv.textContent  = formatSHA512Groups(__CHARGY_GUI_SHA512__);
                 this.chargyCoreHashValueDiv.textContent = formatSHA512Groups(__CHARGY_CORE_SHA512__);

            if (this.packageJson.devDependencies)
            {
                (this.openSourceLibsDiv.querySelector("#SASS")                   as HTMLSpanElement).textContent = asString(this.packageJson.devDependencies["sass"]?.      replace(/[^0-9.]/g, ""));
                (this.openSourceLibsDiv.querySelector("#typeScript")             as HTMLSpanElement).textContent = asString(this.packageJson.devDependencies["typescript"]?.replace(/[^0-9.]/g, ""));
                (this.openSourceLibsDiv.querySelector("#webpack")                as HTMLSpanElement).textContent = asString(this.packageJson.devDependencies["webpack"]?.   replace(/[^0-9.]/g, ""));
            }

            if (this.packageJson.dependencies)
            {
                (this.openSourceLibsDiv.querySelector("#fontAwesome")            as HTMLSpanElement).textContent = packageVersion("@fortawesome/fontawesome-free");
                (this.openSourceLibsDiv.querySelector("#totp")                   as HTMLSpanElement).textContent = packageVersion("@open-charging-cloud/totp");
                (this.openSourceLibsDiv.querySelector("#vanaheimrCOSE")          as HTMLSpanElement).textContent = packageVersion("@vanaheimr/cose");
                (this.openSourceLibsDiv.querySelector("#vanaheimrDCC")           as HTMLSpanElement).textContent = packageVersion("@vanaheimr/dcc");
                (this.openSourceLibsDiv.querySelector("#vanaheimrMetrologicalCBOR") as HTMLSpanElement).textContent = packageVersion("@vanaheimr/metrological-cbor");
                (this.openSourceLibsDiv.querySelector("#nobleHashes")            as HTMLSpanElement).textContent = packageVersion("@noble/hashes");
                (this.openSourceLibsDiv.querySelector("#uuid")                   as HTMLSpanElement).textContent = packageVersion("uuid");
                (this.openSourceLibsDiv.querySelector("#pathBrowserify")         as HTMLSpanElement).textContent = packageVersion("path-browserify");
                (this.openSourceLibsDiv.querySelector("#streamBrowserify")       as HTMLSpanElement).textContent = packageVersion("stream-browserify");
                (this.openSourceLibsDiv.querySelector("#streamHTTP")             as HTMLSpanElement).textContent = packageVersion("stream-http");
                (this.openSourceLibsDiv.querySelector("#url")                    as HTMLSpanElement).textContent = packageVersion("url");
                (this.openSourceLibsDiv.querySelector("#vmBrowserify")           as HTMLSpanElement).textContent = packageVersion("vm-browserify");
                (this.openSourceLibsDiv.querySelector("#nobleCurves")            as HTMLSpanElement).textContent = packageVersion("@noble/curves");
                (this.openSourceLibsDiv.querySelector("#noblePostQuantum")       as HTMLSpanElement).textContent = packageVersion("@noble/post-quantum");
                (this.openSourceLibsDiv.querySelector("#pdfjsdist")              as HTMLSpanElement).textContent = packageVersion("pdfjs-dist");
                (this.openSourceLibsDiv.querySelector("#seekBzip")               as HTMLSpanElement).textContent = packageVersion("seek-bzip");
                (this.openSourceLibsDiv.querySelector("#fileType")               as HTMLSpanElement).textContent = packageVersion("file-type");
                (this.openSourceLibsDiv.querySelector("#isURLSuperb")            as HTMLSpanElement).textContent = packageVersion("is-url-superb");
                (this.openSourceLibsDiv.querySelector("#jsQR")                   as HTMLSpanElement).textContent = packageVersion("jsqr");
                (this.openSourceLibsDiv.querySelector("#bufferVersion")          as HTMLSpanElement).textContent = packageVersion("buffer");
                (this.openSourceLibsDiv.querySelector("#base32Decode")           as HTMLSpanElement).textContent = packageVersion("base32-decode");
                (this.openSourceLibsDiv.querySelector("#leafletJS")              as HTMLSpanElement).textContent = packageVersion("leaflet");
                (this.openSourceLibsDiv.querySelector("#leafletAwesomeMarkers")  as HTMLSpanElement).textContent = packageVersion("leaflet.awesome-markers");
                (this.openSourceLibsDiv.querySelector("#chartJS")                as HTMLSpanElement).textContent = packageVersion("chart.js");
                (this.openSourceLibsDiv.querySelector("#decimalJS")              as HTMLSpanElement).textContent = packageVersion("decimal.js");
            }

            //#endregion

        } catch (error) {
            console.error("Failed to initialize build package metadata:", error);
        }
    }

    //#endregion


    //#region Deep-link verification data

    private getDeepLinkVerificationData(): string|null
    {

        const verifyParameter = new URLSearchParams(window.location.search).get("verify");

        if (verifyParameter == null ||
            verifyParameter.trim() === "")
        {
            return null;
        }

        return verifyParameter;

    }

    private getDeepLinkVerificationURL(): URL|null
    {

        const searchParameters  = new URLSearchParams(window.location.search);
        const verifyURLParameter = searchParameters.get("verifyURL") ?? searchParameters.get("verifyUrl");

        if (verifyURLParameter == null ||
            verifyURLParameter.trim() === "")
        {
            return null;
        }

        try
        {

            const verifyURL = new URL(verifyURLParameter);

            return verifyURL.protocol === "https:" ||
                   verifyURL.protocol === "http:"
                       ? verifyURL
                       : null;

        }
        catch
        {
            return null;
        }

    }

    private getDeepLinkVerificationToken(): string|null
    {

        const tokenParameter = new URLSearchParams(window.location.search).get("token");

        if (tokenParameter == null ||
            tokenParameter.trim() === "")
        {
            return null;
        }

        return tokenParameter;

    }

    private getDeepLinkVerificationBearerToken(): string|null
    {

        const bearerTokenParameter = new URLSearchParams(window.location.search).get("bearerToken");

        if (bearerTokenParameter == null ||
            bearerTokenParameter.trim() === "")
        {
            return null;
        }

        return bearerTokenParameter;

    }

    private withDeepLinkVerificationToken(verifyURL: URL,
                                          token:     string|null): URL
    {

        return withDeepLinkVerificationToken(verifyURL, token);

    }

    private decodeBase64Url(base64Value: string): Uint8Array
    {

        return decodeDeepLinkBase64Url(base64Value);

    }

    private decodeUtf8(bytes: Uint8Array): string|null
    {

        return decodeDeepLinkUtf8(bytes);

    }

    private parseExternalURLConfig(configText: string): ExternalURLRule[]
    {

        return parseExternalURLConfig(configText);

    }

    private async loadExternalURLConfigText(): Promise<string>
    {

        const response = await fetch("externalURLs.conf", {
            cache:        "no-store",
            credentials:  "same-origin"
        });

        if (!response.ok)
            return "";

        return response.text();

    }

    private async loadExternalURLRules(): Promise<ExternalURLRule[]>
    {

        return this.parseExternalURLConfig(await this.loadExternalURLConfigText());

    }

    private findExternalURLRule(verifyURL: URL,
                                rules:     ExternalURLRule[]): ExternalURLRule|null
    {

        return findExternalURLRule(verifyURL, rules);

    }

    private getDeepLinkFileName(verifyURL: URL,
                                contentType: string): string
    {

        return getDeepLinkFileName(verifyURL, contentType);

    }

    private async readResponseWithinLimit(response:        Response,
                                          maxPayloadBytes: number): Promise<Uint8Array>
    {

        return readResponseWithinLimit(response, maxPayloadBytes);

    }

    private async handleDeepLinkVerificationURL(verifyURL:    URL,
                                                token:        string|null,
                                                bearerToken:  string|null): Promise<void>
    {

        // "https://user:password@host/..." - HTTP Basic Auth, meant only as an
        // easy way in. From here on only the URL without the credentials is
        // vetted, downloaded and shown; they go into the Authorization header.
        const { url: vettedURL, basicAuth } = splitDeepLinkCredentials(verifyURL);

        if (basicAuth   != null &&
            bearerToken != null)
        {
            throw new Error("External verification URL credentials and bearerToken would both set the Authorization header.");
        }

        const rules = await this.loadExternalURLRules();
        const rule  = this.findExternalURLRule(vettedURL, rules);

        if (rule == null)
        {
            throw new Error("External verification URL is not allowed.");
        }

        const downloadURL = this.withDeepLinkVerificationToken(vettedURL, token);

        if (!isWithinURLPrefixAfterQueryAppend(downloadURL.href, rule.prefix))
            throw new Error("External verification URL token merge moved URL outside the allowed prefix.");

        const headers = new Headers();

        if (bearerToken != null)
            headers.set("Authorization", "Bearer " + bearerToken);

        if (basicAuth != null)
            headers.set("Authorization", basicAuthorizationHeader(basicAuth));

        const response = await fetch(downloadURL.href, {
            cache:           "no-store",
            credentials:     "omit",
            headers:         headers,
            redirect:        "follow",
            // The payload server has no need to learn this page's address,
            // which held the deep link and possibly its secrets.
            referrerPolicy:  "no-referrer"
        });

        if (!response.ok)
            throw new Error("External verification URL could not be loaded.");

        // "redirect: follow" above means this may be a URL the server picked,
        // not the one that was vetted, so the prefix has to hold for it as
        // well - and it has to hold at a component boundary: a prefix of
        // "https://host/api" must not let a redirect land on
        // "https://host/apievil".
        if (!isWithinURLPrefixAfterQueryAppend(response.url, rule.prefix))
            throw new Error("External verification URL redirected outside the allowed prefix.");

        const contentType = response.headers.get("content-type") ?? "application/octet-stream";
        const data        = await this.readResponseWithinLimit(response, rule.maxPayloadBytes);

        await this.detectAndConvertContentFormat({
            name:  this.getDeepLinkFileName(vettedURL, contentType),
            path:  downloadURL.href,
            type:  contentType,
            data:  data
        });

    }

    /**
     * Tokens and verifyURL credentials have been read by now; they should not
     * stay in the address bar, the back/forward entry or a later bookmark of
     * this page. The global browser history and the server log keep the
     * original address regardless.
     */
    private removeDeepLinkSecretsFromAddressBar(): void
    {

        try
        {

            const cleanedURL = withoutDeepLinkSecrets(new URL(window.location.href));

            if (cleanedURL != null)
                window.history.replaceState(window.history.state, "", cleanedURL.href);

        }
        catch (exception)
        {
            // The download does not depend on it; only the address bar keeps
            // the secrets, e.g. in a sandboxed document without a history.
            console.warn("Could not remove deep-link secrets from the address bar:", exception);
        }

    }

    private async handleDeepLinkVerificationData(): Promise<void>
    {

        const encodedData = this.getDeepLinkVerificationData();
        const verifyURL   = this.getDeepLinkVerificationURL();
        const token       = this.getDeepLinkVerificationToken();
        const bearerToken = this.getDeepLinkVerificationBearerToken();

        this.removeDeepLinkSecretsFromAddressBar();

        if (encodedData == null &&
            verifyURL    == null)
        {
            return;
        }

        try
        {

            if (encodedData == null &&
                verifyURL    != null)
            {
                await this.handleDeepLinkVerificationURL(verifyURL, token, bearerToken);
                return;
            }

            if (encodedData == null)
                return;

            const decodedBytes = this.decodeBase64Url(encodedData);
            const decodedText  = this.decodeUtf8(decodedBytes);

            if (decodedText != null)
            {
                await this.detectAndConvertContentFormat(decodedText);
                return;
            }

            await this.detectAndConvertContentFormat({
                name: "deeplink.bin",
                type: "application/octet-stream",
                data: decodedBytes
            });

        }
        catch (exception)
        {
            this.doGlobalError({
                status:     chargyInterfaces.SessionVerificationResult.UnknownSessionFormat,
                message:    this.chargy.GetMultilanguageText("UnknownOrInvalidChargeTransparencyRecord"),
                exception:  exception,
                certainty:  0
            });
        }

    }

    //#endregion


    //#region UpdateFeedbackSection()

    public UpdateFeedbackSection(FeedbackEMail?:   string[],
                                 FeedbackHotline?: string[]): void {

        if (!this.showFeedbackSection)
        {
          //  this.feedbackDiv.style.display = "none";
            return;
        }

        this.feedbackDiv.style.display = "block";

        //#region Issue Tracker

        if (this.defaultIssueURL !== "")
        {

            this.showIssueTrackerButton.style.display = "block";

            this.showIssueTrackerButton.onclick = (): void => {
                this.privacyStatement.style.display   = "none";
                this.issueTrackerText.scrollTop       = 0;
                this.openModalOverlay(this.issueTrackerDiv);
            }
        }
        else
            this.showIssueTrackerButton.style.display = "none";

        //#endregion

        //#region Imprint

        this.showImprintButton.style.display = "block";
        this.showImprintButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            this.updateAvailableScreen.style.display     = "none";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = "none";
            this.aboutScreenDiv.style.display            = "none";
            this.settingsScreenDiv .style.display            = "none";
            this.imprintScreenDiv.style.display          = "block";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.inputButtonsDiv.style.display           = "block";
            this.exportButtonDiv.style.display           = "none";
        }

        //#endregion

        //#region Feedback E-Mail

        const feedbackEMail   = FeedbackEMail   ?? this.defaultFeedbackEMail;

        if (feedbackEMail.length == 2)
        {
            this.feedbackEMailAnchor.style.display = "block";
            this.feedbackEMailAnchor.href          = "mailto:" + (feedbackEMail[0] ?? "") + (feedbackEMail[1] ?? "");
            setIconContent(this.feedbackEMailAnchor, "far fa-envelope", feedbackEMail[0] ?? "", "");
        }
        else
            this.feedbackEMailAnchor.style.display = "none";

        //#endregion

        //#region Feedback Hotline

        const feedbackHotline = FeedbackHotline ?? this.defaultFeedbackHotline;

        if (feedbackHotline.length == 2)
        {
            this.feedbackHotlineAnchor.style.display = "block";
            this.feedbackHotlineAnchor.href          = "tel:" + (feedbackHotline[0] ?? "");
            setIconContent(this.feedbackHotlineAnchor, "fas fa-phone fa-rotate-90", feedbackHotline[1] ?? "", "");
        }
        else
            this.feedbackHotlineAnchor.style.display = "none";

        //#endregion

    }

    //#endregion

    private clearMapMarkers(): void
    {

        for (const marker of this.markers)
            this.map.removeLayer(marker);
        this.markers.length = 0;

        this.minlat =  1000;
        this.maxlat = -1000;
        this.minlng =  1000;
        this.maxlng = -1000;

    }

    private clearRenderedChargeData(resetMapView: boolean = false): void
    {
        this.sessionPOIPanel?.dispose(); this.sessionPOIPanel = null;

        this.stopLiveLinkRefresh();
        this.closeLiveLinkTrustDialog();
        this.liveLinkTrustRowDiv     = null;
        this.liveLinkTrustContentDiv = null;
        this.liveLinkPollContentDiv  = null;

        this.clearChargingSessionCharts();
        this.detailedInfosDiv.replaceChildren();
        this.clearMapMarkers();

        if (resetMapView)
            this.map.setView([50.9279287, 11.5731785], 12);

    }

    private getSessionCryptoResultText(result?: chargyInterfaces.ISessionCryptoResult|null): string
    {

        let text = this.chargy.GetLocalizedMessage("UnknownOrInvalidChargeTransparencyRecord");

        if (result?.message !== undefined)
            text = this.chargy.GetLocalizedText(result.message)?.trim() ?? text;

        if (result?.errors            &&
            result.errors.length > 0 &&
            result.errors[0] !== undefined)
        {
            text = this.chargy.GetLocalizedText(result.errors[0].message)?.trim() ?? text;
        }

        return text;

    }

    //#region doGlobalError(...)

    private doGlobalError(result:    chargyInterfaces.ISessionCryptoResult,
                          context?:  unknown,
                          detail?:   string) : void
    {

        this.currentGlobalError                      = result;
        this.currentChargeTransparencyRecord         = null;
        this.currentChargeTransparencyLiveLink       = null;
        this.currentLiveLinkMeterValues              = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;
        this.clearRenderedChargeData(true);

        const text = this.getSessionCryptoResultText(result);

        this.inputDiv.style.flexDirection            = "";
        this.inputInfosDiv.style.display             = 'flex';
        this.aboutScreenDiv.style.display            = "none";
        this.settingsScreenDiv .style.display            = "none";
        this.imprintScreenDiv.style.display          = "none";
        this.chargingSessionScreenDiv.style.display  = 'none';
        this.chargingSessionScreenDiv.replaceChildren();
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display           = "none";
        this.exportButtonDiv.style.display           = "none";
        this.errorTextDiv.style.display              = 'inline-block';
        setIconContent(this.errorTextDiv, "fas fa-times-circle", text);

        // A second line for the detail, where the caller has one: the generic sentence says
        // that something is wrong, the detail says what, and the two must not be confused.
        if (detail !== undefined && detail !== "") {
            const detailParagraph = this.errorTextDiv.appendChild(document.createElement('p'));
            detailParagraph.className = 'errorDetail';
            detailParagraph.setAttribute('data-section', 'errorDetail');
            detailParagraph.textContent = detail;
        }

        console.log(text);
        console.log(context);

        // this.ipcRenderer.sendSync('setVerificationResult', result);

    }

    //#endregion

    //#region readClipboard()

    private getSupportedClipboardType(types: ReadonlyArray<string>): string | undefined
    {

        const exactTypePriority = [
            "application/chargy",
            "application/json",
            "application/ld+json",
            "application/xml",
            "text/xml",
            "text/plain",
            "application/pdf",
            "image/png",
            "image/jpeg",
            "image/jpg",
            "image/gif",
            "image/webp",
            "image/bmp",
            "image/svg+xml"
        ];

        for (const preferredType of exactTypePriority)
        {

            const matchingType = types.find(type => type.toLowerCase() === preferredType);

            if (matchingType != null)
                return matchingType;

        }

        return types.find(type => {
            const normalizedType = type.toLowerCase();
            return normalizedType.endsWith("+json") ||
                   normalizedType.endsWith("+xml")  ||
                   normalizedType.startsWith("image/");
        });

    }

    private getClipboardFileName(mimeType: string): string
    {

        const normalizedType = mimeType.toLowerCase();

        if (normalizedType === "application/pdf")
            return "clipboard.pdf";

        if (normalizedType === "application/json" ||
            normalizedType === "application/ld+json" ||
            normalizedType.endsWith("+json"))
        {
            return "clipboard.json";
        }

        if (normalizedType === "application/xml" ||
            normalizedType === "text/xml"        ||
            normalizedType.endsWith("+xml"))
        {
            return "clipboard.xml";
        }

        if (normalizedType === "image/svg+xml")
            return "clipboard.svg";

        if (normalizedType === "image/jpeg" ||
            normalizedType === "image/jpg")
        {
            return "clipboard.jpg";
        }

        if (normalizedType.startsWith("image/"))
            return "clipboard." + normalizedType.substring("image/".length);

        return "clipboard.txt";

    }

    private isClipboardTextType(mimeType: string): boolean
    {

        const normalizedType = mimeType.toLowerCase();

        return normalizedType === "application/chargy"  ||
               normalizedType === "application/json"    ||
               normalizedType === "application/ld+json" ||
               normalizedType === "application/xml"     ||
               normalizedType === "text/xml"            ||
               normalizedType === "text/plain"          ||
               normalizedType.endsWith("+json")         ||
               normalizedType.endsWith("+xml");

    }

    private async readClipboard(): Promise<void>
    {
        try
        {

            const text = await navigator.clipboard.readText();

            if (text.trim() !== "")
            {
                await this.detectAndConvertContentFormat(text);
                return;
            }

            if (typeof navigator.clipboard.read === "function")
            {

                const clipboardItems = await navigator.clipboard.read();

                for (const item of clipboardItems)
                {

                    const clipboardType = this.getSupportedClipboardType(item.types);

                    if (clipboardType != null)
                    {

                        const blob = await item.getType(clipboardType);

                        if (this.isClipboardTextType(clipboardType))
                        {
                            await this.detectAndConvertContentFormat(await blob.text());
                            return;
                        }

                        await this.detectAndConvertContentFormat({
                                  name:  this.getClipboardFileName(clipboardType),
                                  type:  clipboardType,
                                  data:  await blob.arrayBuffer()
                              });

                        return;

                    }

                }

            }

            await this.detectAndConvertContentFormat("");

        }
        catch (exception)
        {
            if (exception instanceof DOMException &&
                exception.message === "Document is not focused.")
            {
                return;
            }

            this.doGlobalError({
                status:    chargyInterfaces.SessionVerificationResult.UnknownSessionFormat,
                message:   this.chargy.GetMultilanguageText("UnknownOrInvalidChargeTransparencyRecord"),
                certainty: 0
            });
        }
    }

    //#endregion

    //#region QR code scanner

    private async updateQRCodeScannerAvailability(): Promise<void>
    {

        const mediaDevices = getMediaDevices();

        if (typeof mediaDevices?.getUserMedia !== "function")
        {
            this.setQRCodeScannerButtonAvailability(false, this.chargy.GetLocalizedMessage("cameraAccessUnsupported"));
            return;
        }

        if (typeof mediaDevices.enumerateDevices !== "function")
        {
            this.setQRCodeScannerButtonAvailability(true, this.chargy.GetLocalizedMessage("scanQRCodeWithCamera"));
            return;
        }

        try
        {

            const devices   = await mediaDevices.enumerateDevices();
            const hasCamera = devices.some(device => device.kind === "videoinput");

            this.setQRCodeScannerButtonAvailability(
                hasCamera,
                hasCamera
                    ? this.chargy.GetLocalizedMessage("scanQRCodeWithCamera")
                    : this.chargy.GetLocalizedMessage("noCameraAvailable")
            );

        }
        catch
        {
            this.setQRCodeScannerButtonAvailability(true, this.chargy.GetLocalizedMessage("scanQRCodeWithCamera"));
        }

    }

    private setQRCodeScannerButtonAvailability(isAvailable:  boolean,
                                               title:        string): void
    {

        this.qrScanButton.disabled = !isAvailable;
        this.qrScanButton.title    = title;

    }

    private async openQRCodeScanner(): Promise<void>
    {

        if (this.qrScanButton.disabled)
            return;

        this.resetQRCodeScannerDialog(this.chargy.GetLocalizedMessage("cameraStarting"));

        try
        {

            const mediaDevices = getMediaDevices();
            if (typeof mediaDevices?.getUserMedia !== "function")
                throw new Error(this.chargy.GetLocalizedMessage("cameraAccessUnsupported"));

            const stream = await mediaDevices.getUserMedia({
                audio: false,
                video: {
                    facingMode: { ideal: "environment" }
                }
            });

            this.qrCodeScannerStream             = stream;
            this.qrCodeScannerVideo.srcObject    = stream;
            this.openModalOverlay(this.qrCodeScannerDiv);

            await this.qrCodeScannerVideo.play();

            this.resumeQRCodeScanner();

        }
        catch (exception)
        {
            this.closeQRCodeScanner();
            this.doGlobalError({
                status:     chargyInterfaces.SessionVerificationResult.UnknownSessionFormat,
                message:    this.chargy.GetMultilanguageText("cameraCouldNotStart"),
                exception:  exception,
                certainty:  0
            });
        }

    }

    private closeQRCodeScanner(): void
    {
        this.stopQRCodeScannerCamera();
        this.closeModalOverlay(this.qrCodeScannerDiv);
        this.qrCodeScannerIsProcessing      = false;
        this.qrCodeScannerLastText          = null;
        this.qrCodeScannerLastURL           = null;
        this.resetQRCodeScannerDialog("");
    }

    private stopQRCodeScannerCamera(): void
    {

        if (this.qrCodeScannerAnimationFrame != null)
        {
            cancelAnimationFrame(this.qrCodeScannerAnimationFrame);
            this.qrCodeScannerAnimationFrame = null;
        }

        this.qrCodeScannerVideo.pause();
        this.qrCodeScannerVideo.srcObject = null;

        if (this.qrCodeScannerStream != null)
        {
            for (const track of this.qrCodeScannerStream.getTracks())
                track.stop();

            this.qrCodeScannerStream = null;
        }

    }

    private resumeQRCodeScanner(): void
    {

        this.qrCodeScannerIsProcessing = false;
        this.qrCodeScannerLastText     = null;
        this.qrCodeScannerLastURL      = null;
        this.resetQRCodeScannerDialog(this.chargy.GetLocalizedMessage("cameraReady"));

        if (this.qrCodeScannerAnimationFrame == null)
            this.scanQRCodeFrame();

    }

    private resetQRCodeScannerDialog(statusText: string): void
    {
        this.qrCodeScannerTrustAnchorAbort?.abort();
        this.qrCodeScannerTrustAnchorAbort = null;
        this.qrCodeScannerTrustAnchorData = null;
        const intro = this.qrCodeScannerDiv.querySelector<HTMLElement>(".headline .intro");
        if (intro !== null) {
            intro.dataset["i18nKey"] = "scanQRCodeLabel";
            intro.textContent = this.chargy.GetLocalizedMessage("scanQRCodeLabel");
        }
        this.qrCodeScannerRescanButton.style.removeProperty("display");

        this.qrCodeScannerErrorDiv.textContent             = "";
        this.qrCodeScannerStatusDiv.textContent            = statusText;
        this.qrCodeScannerResultDiv.style.display          = "none";
        this.qrCodeScannerURLActionsDiv.style.display      = "none";
        this.qrCodeScannerResultText.textContent           = "";
        this.qrCodeScannerTrustAnchor                      = null;
        this.qrCodeScannerPreviewGeneration++;
        this.qrCodeScannerTrustAnchorDiv.replaceChildren();
        this.qrCodeScannerTrustAnchorActionsDiv.replaceChildren();
        this.qrCodeScannerTrustAnchorActionsDiv.hidden = true;
        this.qrCodeScannerTrustAnchorDiv.hidden            = true;
        this.qrCodeScannerRawContentDiv.hidden             = false;
        this.qrCodeScannerDiv.classList.remove("showingTrustAnchor");

    }

    private setQRCodeScannerStatus(statusText: string): void
    {
        this.qrCodeScannerStatusDiv.textContent = statusText;
    }

    private scanQRCodeFrame(): void
    {

        if (this.qrCodeScannerDiv.style.display !== "block")
        {
            this.qrCodeScannerAnimationFrame = null;
            return;
        }

        if (!this.qrCodeScannerIsProcessing &&
             this.qrCodeScannerVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
             this.qrCodeScannerVideo.videoWidth  > 0 &&
             this.qrCodeScannerVideo.videoHeight > 0)
        {
            const canvas  = this.qrCodeScannerCanvas;
            const context = canvas.getContext("2d", { willReadFrequently: true });

            if (context != null)
            {
                canvas.width  = this.qrCodeScannerVideo.videoWidth;
                canvas.height = this.qrCodeScannerVideo.videoHeight;

                context.drawImage(this.qrCodeScannerVideo, 0, 0, canvas.width, canvas.height);

                const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
                const qrText    = readQRCodeTextFromImageData({
                                      data:   imageData.data,
                                      width:  imageData.width,
                                      height: imageData.height
                                  });

                if (qrText != null &&
                    qrText !== this.qrCodeScannerLastText)
                {
                    this.qrCodeScannerLastText = qrText;
                    void this.handleScannedQRCodeText(qrText);
                }
            }
        }

        if (this.qrCodeScannerStream != null)
            this.qrCodeScannerAnimationFrame = requestAnimationFrame(() => { this.scanQRCodeFrame(); });
        else
            this.qrCodeScannerAnimationFrame = null;

    }

    private async handleScannedQRCodeText(qrText: string): Promise<void>
    {

        this.qrCodeScannerIsProcessing = true;
        this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("qrCodeDetected"));

        const trustAnchor = parseScannedTrustAnchor(qrText);
        if (trustAnchor.kind === "anchor")
        {
            this.showQRCodeScannerTrustAnchor(trustAnchor.preview);
            return;
        }
        if (trustAnchor.kind === "invalid")
        {
            this.showQRCodeScannerRejectedText(qrText, {
                status: chargyInterfaces.SessionVerificationResult.UnknownSessionFormat,
                certainty: 0
            });
            this.qrCodeScannerErrorDiv.textContent = this.chargy.GetLocalizedMessage("trustAnchorInvalid") + " " + trustAnchor.message;
            this.qrCodeScannerURLActionsDiv.style.display = "none";
            this.qrCodeScannerLastURL = null;
            this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("trustAnchorInvalid"));
            return;
        }

        const detected = await this.detectAndConvertContentFormat(
            {
                name: "qr-code.txt",
                type: "text/plain",
                data: new TextEncoder().encode(qrText)
            },
            {
                prepareUI: false,
                onError:   result => { this.showQRCodeScannerRejectedText(qrText, result); }
            }
        );

        if (detected)
            this.closeQRCodeScanner();

    }

    private showQRCodeScannerTrustAnchor(preview: TrustAnchorPreview, supplied?: StoredTrustAnchorData, historicalReference: boolean = false): void
    {
        this.qrCodeScannerEmbeddedStatement = supplied ?? null;
        this.qrCodeScannerHistoricalReference = historicalReference;
        this.qrCodeScannerTrustAnchorAbort?.abort();
        this.qrCodeScannerTrustAnchorAbort = null;
        this.qrCodeScannerTrustAnchorData = null;
        const generation = ++this.qrCodeScannerPreviewGeneration;
        this.qrCodeScannerTrustAnchor = preview;
        this.stopQRCodeScannerCamera();
        this.qrCodeScannerDiv.classList.add("showingTrustAnchor");
        this.openModalOverlay(this.qrCodeScannerDiv);
        const intro = this.qrCodeScannerDiv.querySelector<HTMLElement>(".headline .intro");
        if (intro !== null) {
            intro.dataset["i18nKey"] = "trustAnchorPreviewTitle";
            intro.textContent = this.chargy.GetLocalizedMessage("trustAnchorPreviewTitle");
        }
        this.qrCodeScannerRescanButton.style.display = "none";
        this.qrCodeScannerErrorDiv.textContent = "";
        this.qrCodeScannerResultDiv.style.display = "flex";
        this.qrCodeScannerRawContentDiv.hidden = true;
        this.qrCodeScannerURLActionsDiv.style.display = "none";
        this.qrCodeScannerLastURL = null;
        this.qrCodeScannerTrustAnchorDiv.hidden = false;
        this.qrCodeScannerTrustAnchorDiv.dataset["stage"] = "preview";
        this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "false");
        this.mountQRCodeScannerTrustAnchorContent(renderTrustAnchorPreview(
            preview, this.UILanguage, key => this.chargy.GetLocalizedMessage(key), {
                onImport: () => { void this.importQRCodeScannerTrustAnchor(preview, generation); },
                onDiscard: () => { this.closeQRCodeScanner(); }
            }
        ));
        if (supplied !== undefined)
            this.qrCodeScannerTrustAnchorDiv.appendChild(document.createElement('p')).textContent = this.chargy.GetLocalizedMessage('poiEmbeddedImportNotice');
        this.setQRCodeScannerStatus("");
    }

    private async importQRCodeScannerTrustAnchor(preview: TrustAnchorPreview, generation: number): Promise<void>
    {
        if (generation !== this.qrCodeScannerPreviewGeneration)
            return;
        const controls = [...this.qrCodeScannerDiv.querySelectorAll<HTMLButtonElement>("button")]
            .map(button => ({ button, disabled: button.disabled }));
        for (const { button } of controls)
            if (button.dataset["action"] !== "discard")
                button.disabled = true;
        const controller = new AbortController();
        this.qrCodeScannerTrustAnchorAbort?.abort();
        this.qrCodeScannerTrustAnchorAbort = controller;
        this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "true");
        this.qrCodeScannerErrorDiv.textContent = "";
        this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("trustDataLoading"));
        let phase: "download" | "storage" = "download";
        try {
            const data = this.qrCodeScannerEmbeddedStatement !== null
                ? parseTrustAnchorData(preview.anchor, this.qrCodeScannerEmbeddedStatement, bundledTrustedPublicKeys)
                : await downloadTrustAnchorData(preview.anchor, {
                signal: controller.signal, allowances: transportAllowances, additionalKeys: bundledTrustedPublicKeys
            });
            if (generation !== this.qrCodeScannerPreviewGeneration)
                return;
            this.qrCodeScannerTrustAnchorData = data;
            phase = "storage";
            let { record, deleted } = await this.trustStore.trustSnapshot(trustAnchorStorageId(preview.anchor));
            controller.signal.throwIfAborted();
            if (generation !== this.qrCodeScannerPreviewGeneration)
                return;
            const validation = validateTrustAnchorData(preview.anchor, data, record, bundledTrustedPublicKeys, deleted);
            let preserveCurrentReference = false;
            if (this.qrCodeScannerHistoricalReference && !data.statement.isValidAt(Date.now()) && record?.downloadedData !== undefined) {
                try {
                    preserveCurrentReference = validateTrustAnchorData(preview.anchor,
                        parseTrustAnchorData(preview.anchor,record.downloadedData,bundledTrustedPublicKeys),record,bundledTrustedPublicKeys,deleted).canTrustKeys;
                }
                catch { /* A malformed stored reference may be replaced by a genuinely verified one. */ }
            }
            if (validation.canTrustKeys || this.qrCodeScannerHistoricalReference &&
                validateHistoricalReferenceData(preview.anchor,data,record,bundledTrustedPublicKeys,deleted).canTrustKeys) {
                if (!preserveCurrentReference)
                    await this.trustStore.importAnchor(preview.anchor, preview.text, data.document, controller.signal);
                ({ record, deleted } = await this.trustStore.trustSnapshot(trustAnchorStorageId(preview.anchor)));
            }
            if (generation === this.qrCodeScannerPreviewGeneration) {
                this.renderQRCodeScannerTrustAnchorData(preview, data, record, deleted);
                this.trustManagement.refresh();
            }
        }
        catch {
            if (generation === this.qrCodeScannerPreviewGeneration && !controller.signal.aborted) {
                if (phase === "storage" && this.qrCodeScannerTrustAnchorData !== null)
                    this.renderQRCodeScannerTrustAnchorData(preview, this.qrCodeScannerTrustAnchorData, undefined,
                        new Set(bundledTrustedPublicKeys.map(key => key.id)));
                this.qrCodeScannerErrorDiv.textContent = this.chargy.GetLocalizedMessage(phase === "download" ? "trustDataDownloadFailed" : "trustStorageError");
                this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "false");
                this.setQRCodeScannerStatus("");
                for (const { button, disabled } of controls)
                    button.disabled = disabled;
            }
        }
        finally {
            if (this.qrCodeScannerTrustAnchorAbort === controller)
                this.qrCodeScannerTrustAnchorAbort = null;
        }
    }

    private renderQRCodeScannerTrustAnchorData(preview: TrustAnchorPreview, data: LoadedTrustAnchorData,
                                               record: StoredTrustAnchor | undefined, deleted: ReadonlySet<string>): void {
        const generation = ++this.qrCodeScannerPreviewGeneration;
        this.qrCodeScannerTrustAnchorDiv.dataset["stage"] = "downloaded";
        this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "false");
        this.setQRCodeScannerStatus("");
        const content = renderTrustAnchorData(preview.anchor, data, {
            record, deleted, bundled: bundledTrustedPublicKeys, localize: key => this.chargy.GetLocalizedMessage(key),
            historicalReference:this.qrCodeScannerHistoricalReference,
            onChange: async (keyId, trusted) => {
                if (generation !== this.qrCodeScannerPreviewGeneration || record === undefined)
                    return;
                await this.trustStore.setKeyTrust(record.id, keyId, trusted);
                if (generation === this.qrCodeScannerPreviewGeneration)
                    await this.refreshQRCodeScannerTrustAnchorData();
                this.trustManagement.refresh();
            }
        });
        const actions = content.appendChild(document.createElement("div"));
        actions.className = "trustAnchorPreviewActions";
        const reload = actions.appendChild(document.createElement("button"));
        reload.type = "button";
        reload.textContent = this.chargy.GetLocalizedMessage("trustDataReload");
        reload.dataset["action"] = "reload";
        reload.onclick = (): void => { void this.importQRCodeScannerTrustAnchor(preview, generation); };
        const close = actions.appendChild(document.createElement("button"));
        close.type = "button";
        close.textContent = this.chargy.GetLocalizedMessage("trustCloseLabel");
        close.dataset["action"] = "discard";
        close.onclick = (): void => { this.closeQRCodeScanner(); void this.sessionPOIPanel?.mount(); };
        this.mountQRCodeScannerTrustAnchorContent(content);
    }

    private mountQRCodeScannerTrustAnchorContent(content: HTMLElement): void {
        const actions = content.querySelector<HTMLElement>(".trustAnchorPreviewActions");
        this.qrCodeScannerTrustAnchorActionsDiv.replaceChildren(...(actions === null ? [] : [actions]));
        this.qrCodeScannerTrustAnchorActionsDiv.hidden = actions === null;
        this.qrCodeScannerTrustAnchorDiv.replaceChildren(content);
    }

    private async refreshQRCodeScannerTrustAnchorData(): Promise<void> {
        const preview = this.qrCodeScannerTrustAnchor;
        const data = this.qrCodeScannerTrustAnchorData;
        const generation = this.qrCodeScannerPreviewGeneration;
        if (preview === null || data === null)
            return;
        const { record, deleted } = await this.trustStore.trustSnapshot(trustAnchorStorageId(preview.anchor));
        if (generation === this.qrCodeScannerPreviewGeneration)
            this.renderQRCodeScannerTrustAnchorData(preview, data, record, deleted);
    }

    private showQRCodeScannerRejectedText(qrText: string,
                                          result: chargyInterfaces.ISessionCryptoResult): void
    {

        const url = this.tryParseQRCodeURL(qrText);

        this.qrCodeScannerErrorDiv.textContent        = this.getSessionCryptoResultText(result);
        this.qrCodeScannerResultDiv.style.display     = "flex";
        this.qrCodeScannerResultText.textContent      = qrText;
        this.qrCodeScannerURLActionsDiv.style.display = url != null
                                                            ? "block"
                                                            : "none";
        this.qrCodeScannerLastURL                     = url;

        this.setQRCodeScannerStatus(
            url != null
                ? this.chargy.GetLocalizedMessage("qrCodeContainsURL")
                : this.chargy.GetLocalizedMessage("qrCodeContainsNoRecord")
        );

    }

    private tryParseQRCodeURL(qrText: string): URL|null
    {

        try
        {

            const url = new URL(qrText.trim());

            return url.protocol === "https:" || url.protocol === "http:"
                       ? url
                       : null;

        }
        catch
        {
            return null;
        }

    }

    //#endregion

    //#region readFile(s)FromDisk()

    private async readFilesFromDiskInBrowser(files: Blob|File|FileList): Promise<void>
    {

        const filesToLoad = files instanceof FileList
                                ? Array.from(files)
                                : [ files ];

        const loadedFiles = new Array<chargyInterfaces.IFileInfo>();

        for (const file of filesToLoad) {

            try {

                const name = file instanceof File && file.name.trim() !== ""
                                 ? file.name
                                 : "unknown";
                const rawData = await file.arrayBuffer();
                const type = browserFileTypeFromNameOrData(name, file.type, rawData);
                const normalizedName = browserFileNameFromNameAndType(name, type);
                const data = normalizeDroppedSVGImageData(
                                 normalizedName,
                                 type,
                                 rawData
                             );

                loadedFiles.push({
                    name: normalizedName,
                    path: "file://" + normalizedName,
                    type: type,
                    data: data
                });

            }
            catch (exception) {

                loadedFiles.push({
                    name:       file instanceof File ? file.name : "unknown",
                    type:       file.type,
                    error:      this.chargy.GetLocalizedMessage("invalidChargeTransparencyRecord"),
                    exception:  exception
                });

            }

        }

        if (loadedFiles.length === 0)
            return;

        //#region A verification report is read and shown, never merged with other input

        const report = selectVerificationReport(loadedFiles);

        if (report.outcome === "ambiguous") {
            this.doGlobalError({
                status:    chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message:   this.chargy.GetMultilanguageText("verificationReportAlone"),
                certainty: 0
            });
            return;
        }

        if (report.outcome === "report") {
            this.showVerificationReport(report.file, report.kind);
            return;
        }

        //#endregion

        await this.detectAndConvertContentFormat(loadedFiles);

    }

    //#endregion

    //#region showVerificationReport(FileInfo, Kind)

    /**
     * Opens a verification report and shows what it states. Read only: this path signs nothing,
     * sends nothing to a verification service and checks no time evidence, so every signature in
     * the report is listed as unchecked. Those steps need a pinned service key and a time service
     * configuration, which this application does not carry yet.
     */
    private showVerificationReport(file: chargyInterfaces.IFileInfo,
                                   kind: VerificationReportKind): void
    {

        this.prepareVerificationReportScreen();

        try {

            if (file.data === undefined)
                throw new Error("The report could not be read");

            this.currentVerificationReport = {
                review:        openVerificationReport(new Uint8Array(file.data)),
                kind:          kind,
                origin:        'opened',
                serviceResult: null
            };

            this.renderCurrentVerificationReport();

        }
        catch (exception) {

            this.hideVerificationReport();

            // Why the message of the library is shown as well: "damaged" and "from a newer
            // version" are the same sentence to a reader, and they call for opposite things -
            // the first file is lost, the second only needs a newer application. Core says
            // which of the two it is, and only Core knows. Its wording is technical and not
            // translated, so it is labelled as its message rather than offered as our own.
            this.doGlobalError({
                status:    chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message:   this.chargy.GetMultilanguageText("verificationReportUnreadable"),
                certainty: 0,
                exception: exception
            }, exception, this.verificationLibraryMessage(exception));

        }

    }

    /**
     * What the verification library said, prefixed so a reader can tell whose words these are.
     * Returns undefined when the exception carries nothing worth showing.
     */
    private verificationLibraryMessage(exception: unknown): string | undefined
    {

        const message = exception instanceof Error ? exception.message
                      : typeof exception === 'string' ? exception
                      : null;

        if (message === null || message.trim() === "")
            return undefined;

        return this.chargy.GetLocalizedMessage("verificationReportLibraryMessage") + " " + message.trim();

    }

    /**
     * The report replaces the whole screen, whether it was opened or just created: it is a
     * statement about the input files as a whole, not a part of the session view.
     */
    private prepareVerificationReportScreen(): void
    {

        ++this.inputDetectionGeneration;
        this.clearRenderedChargeData(true);

        this.currentGlobalError                      = null;
        this.currentChargeTransparencyRecord         = null;
        this.currentChargeTransparencyLiveLink       = null;
        this.currentLiveLinkMeterValues              = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;

        this.updateAvailableScreen.style.display     = "none";
        this.inputDiv.style.flexDirection            = "";
        this.inputInfosDiv.style.display             = "none";
        this.aboutScreenDiv.style.display            = "none";
        this.settingsScreenDiv.style.display         = "none";
        this.imprintScreenDiv.style.display          = "none";
        this.chargingSessionScreenDiv.style.display  = "none";
        this.chargingSessionScreenDiv.replaceChildren();
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.inputButtonsDiv.style.display           = "block";
        this.exportButtonDiv.style.display           = "none";
        this.errorTextDiv.style.display              = "none";

        // Spent: whatever report is about to be shown is the one these bytes produced, or one
        // that was opened and has its own. Either way nothing here may be packaged again.
        this.capturedVerificationInputs              = null;

        this.hideVerificationReport();

    }

    //#endregion

    //#region Creating a verification report

    /** Owned copies, or null where the inputs cannot be packaged at all. */
    private captureInputsForReport(inputs: readonly chargyInterfaces.IFileInfo[]): chargyInterfaces.IFileInfo[] | null
    {

        try {
            return captureVerificationInputs(inputs);
        }
        catch {
            // A file that failed to load, none at all, or more than Core packages. Nothing to
            // report here: the application says so by offering no report, and the check of the
            // files themselves is unaffected.
            return null;
        }

    }

    /**
     * Creates a verification report over the files that were checked and shows it.
     *
     * The report is a fresh offline run of Core over copies of exactly those bytes, not a
     * recording of the screen: it states what the files alone show, without the live link,
     * the resolved URLs or any other source the session view may have used. It carries the
     * identity of this build, which is what lets someone else obtain the same release and
     * arrive at the same report.
     */
    private async createAndShowVerificationReport(): Promise<void>
    {

        const inputs = this.capturedVerificationInputs;

        if (inputs === null)
            return;

        // Taken before the report replaces the screen, and with it the record.
        const record = this.currentChargeTransparencyRecord;
        const source = record === null
                           ? null
                           : {
                                 record:           record,
                                 selectedSession:  record.chargingSessions?.find(session =>
                                                       this.sessionElements.get(session)?.classList.contains("activated") === true),
                                 inputs:           inputs
                             };

        try {

            const identity = await currentApplicationIdentity(
                                 document,
                                 window.location.href,
                                 this.applicationIdentityName,
                                 this.appVersion,
                                 window.navigator.userAgent,
                                 window.location.origin
                             );

            const review = await createVerificationReport(inputs, identity, {
                               validationRules: this.chargy.validationRules
                           });

            this.prepareVerificationReportScreen();

            this.currentVerificationReport = {
                review:        review,
                kind:          'vep',
                origin:        'created',
                serviceResult: null
            };
            this.verificationReportSource  = source;

            this.renderCurrentVerificationReport();

        }
        catch (exception) {

            const message = exception instanceof Error ? exception.message : String(exception);
            alert(`${this.chargy.GetLocalizedMessage("createVerificationReportFailed")}${message}`);

        }

    }

    /**
     * How this release names itself in a report. A service matches name and version against
     * the releases it knows, so this is a constant of the application, not of the deployment:
     * which edition and which host served it is said by the artifact digests and the origin.
     */
    private readonly applicationIdentityName: string = "ChargyWebApp";

    //#endregion

    //#region Showing the opened or created report

    /**
     * The verification service this build carries: in a development build the stand-in and
     * its public test key, in every production build none at all (G13). The key is a
     * constant of the build and never follows anything at runtime; only the wording of the
     * notice does, which is why this is read again whenever the report is drawn.
     */
    private get verificationService(): IVerificationServiceConfig | null
    {
        return standInServiceConfig(key => this.chargy.GetLocalizedMessage(key));
    }

    /** Draws the opened report in the current user interface language. */
    private renderCurrentVerificationReport(): void
    {

        const current = this.currentVerificationReport;

        if (current === null)
            return;

        this.verificationReportScreenDiv.replaceChildren(
            renderVerificationReport(current.review, document, {
                language:        this.UILanguage,
                localize:        (key: string): string => this.chargy.GetLocalizedMessage(key),
                kind:            current.kind,
                origin:          current.origin,
                // Only a report this application just produced is described; what an opened
                // one is, the report itself says, and this application cannot add to it.
                note:            current.origin === 'created'
                                     ? this.chargy.GetLocalizedMessage("verificationReportCreatedNote")
                                     : null,
                onExport:        (file: ReviewExport): void => { this.saveVerificationReportFile(file); },
                // Asked anew on every click, and never from the archive: the application
                // replays with the rules it verifies with itself, and with nothing else.
                replayOptions:   (): ReviewReplayOptions => ({
                                     trust:        { allowUnsigned: true },
                                     verification: { validationRules: this.chargy.validationRules }
                                 }),
                service:         this.verificationService,
                serviceResult:   current.serviceResult,
                // The answer is kept, never the HTML, so the language switch redraws it too.
                onServiceResult: (result: IVerificationServiceResult): void => {
                    if (this.currentVerificationReport === null)
                        return;
                    this.currentVerificationReport = { ...this.currentVerificationReport, serviceResult: result };
                    this.renderCurrentVerificationReport();
                },
                // Nothing left to show: the request could not even be made up, so say so and
                // leave the report as it is - it is complete and replayable without a signature.
                onServiceError:  (exception: unknown): void => {
                    this.doGlobalError({
                        status:    chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                        message:   this.chargy.GetMultilanguageText("verificationServiceUnreachable"),
                        certainty: 0,
                        exception: exception
                    });
                }
            })
        );

        this.verificationReportScreenDiv.style.display = "block";

    }

    private hideVerificationReport(): void
    {
        this.currentVerificationReport                 = null;
        this.verificationReportSource                  = null;
        this.verificationReportScreenDiv.style.display = "none";
        this.verificationReportScreenDiv.replaceChildren();
    }

    /**
     * Leaves a created report for the record it was made from, with the same session selected
     * and the same input bytes, so another report can be created. The record is drawn anew:
     * whatever depends on local trust is evaluated as it stands now.
     * Returns false where there is no such record.
     */
    private showVerificationReportSource(): boolean
    {

        const source = this.verificationReportSource;

        if (source === null)
            return false;

        this.capturedVerificationInputs = source.inputs;
        this.showChargeTransparencyRecord(source.record);

        // Drawing a record selects its first session.
        if (source.selectedSession !== undefined &&
            source.selectedSession !== source.record.chargingSessions?.[0])
        {
            const sessionElement = this.sessionElements.get(source.selectedSession);
            sessionElement?.click();
            sessionElement?.scrollIntoView({ block: "nearest" });
        }

        return true;

    }

    /**
     * Saves one export of the shown report. Bytes, not text: a package is a ZIP and the mcbor
     * report is binary, so both go through a Blob with the media type Core states for them.
     */
    private saveVerificationReportFile(file: ReviewExport): void
    {

        try {

            const blob = new Blob([ file.data ], { type: file.mediaType });
            const url  = URL.createObjectURL(blob);

            const link    = document.createElement("a");
            link.href     = url;
            link.download = file.name;
            link.click();

            URL.revokeObjectURL(url);

        }
        catch (exception) {

            const message = exception instanceof Error ? exception.message : String(exception);
            alert(`${this.chargy.GetLocalizedMessage("verificationReportSaveFailed")}${message}`);

        }

    }

    //#endregion


    //#region Charge Transparency Record export helpers

    private getChargeTransparencyRecordExportStatus(CTR: chargeTransparencyRecord.IChargeTransparencyRecord): chargyInterfaces.SessionVerificationResult|undefined {

        if (CTR.verificationResult?.status != null)
            return CTR.verificationResult.status;

        if (CTR.chargingSessions?.length === 1)
            return CTR.chargingSessions[0]?.verificationResult?.status;

        return CTR.status;

    }

    private getChargeTransparencyRecordExportJSON(record?:chargeTransparencyRecord.IChargeTransparencyRecord,evidenceOwner?:object): string {

        const CTR = record??this.currentChargeTransparencyRecord;

        if (CTR == null)
            return "{}";

        const runtimeKeys = new Set([
            "GUI",
            "ctr",
            "chargingSession",
            "measurement",
            "method",
            "chargingStationOperator",
            "chargingPool",
            "chargingStation",
            "EVSE",
            "meter"
        ]);

        const serializedCTR = JSON.stringify(
            CTR,
            (key: string, value: unknown) => {
                // OCMF retains the original container key in this public value/XY wrapper.
                // Preserve it for conflict diagnostics; runtime crypto key objects are not exportable.
                if (key === 'publicKey')
                    return typeof value === 'string' || publicKeyInfo.IsAPublicKeyXY(value) ? value : undefined;
                return runtimeKeys.has(key) ? undefined : value;
            }
        );

        const exportCTR = JSON.parse(serializedCTR) as chargeTransparencyRecord.IChargeTransparencyRecord;
        const poi = this.sessionPOISources.get(evidenceOwner??CTR);
        if (poi?.length === 1 && poi[0] !== undefined && poi[0].error === undefined){
            const completedSessionId=this.currentChargeTransparencyLiveLink===evidenceOwner&&CTR.chargingSessions?.length===1?CTR.chargingSessions[0]?.['@id']:undefined;
            exportCTR['poiEvidence'] = exportSessionPOIEvidence({...poi[0],...(completedSessionId===undefined?{}:{sessionId:completedSessionId})});
        }
        const status    = this.getChargeTransparencyRecordExportStatus(CTR);

        if (status != null)
            exportCTR.status = status;

        return JSON.stringify(exportCTR, null, 4);

    }

    //#endregion


    //#region calcApplicationHash           (...)

    private showVersionCheckOutcome(outcome: VersionCheckOutcome): void
    {

        const wording = versionCheckWording[outcome];

        // Kept so applyTranslations can draw the same outcome again in the other language.
        this.lastVersionCheckOutcome = outcome;

        // The outcome in a form a test can read, since the sentence itself is translated.
        this.equalityCheckDiv.setAttribute("data-outcome", outcome);

        setIconContent(this.equalityCheckDiv,
                       wording.icon,
                       this.chargy.GetLocalizedMessage(wording.key).replace("{version}", this.appVersion));

    }

    private async calcApplicationHash(): Promise<void>
    {

        const files = collectApplicationIntegrityAssets(document, window.location.href);

        try
        {
            this.applicationHash                      = await computeApplicationSHA512(files);
            this.applicationHashValueDiv.textContent  = formatSHA512Groups(this.applicationHash);
        }
        catch (error)
        {
            // Not even our own value, so nothing was compared. Saying "differs" here would
            // blame the delivered files for a failure of this very function.
            console.error("An error occurred:", error);
            this.showVersionCheckOutcome("notComputed");
            return;
        }

        // Until a published value is in hand, nothing has been compared - and that is what the
        // reader is told, right up to the moment a value arrives.
        this.showVersionCheckOutcome("noPublishedValue");

        if (this.appVersion === "")
            return;

        try
        {

            const response = await fetch(buildVersionInfoURL(this.versionsURL, this.appVersion), {
                headers:     { Accept: "application/json" },
                credentials: "omit"
            });

            if (!response.ok)
                return;

            const body       = await response.json() as IApplicationHashSignaturesResponse;
            const version    = body.versions.find(versionInfo => versionInfo.version === this.appVersion);
            const _package   = version?.packages.find(packageInfo => packageInfo.name === "webpack") ?? version?.packages[0];
            const remoteHash = _package?.cryptoHashes[0]?.SHA512;

            // No value published for this version, or none this response could be read for:
            // a question, not a verdict, which is why versionCheckOutcome has four of them.
            this.showVersionCheckOutcome(versionCheckOutcome(this.applicationHash, remoteHash));

        }
        catch (error)
        {
            // Unreachable, or a response that could not be read: still no published value.
            console.error("An error occurred:", error);
        }

    }

    //#endregion

    //#region checkApplicationHashSignature (...)

    private async checkApplicationHashSignature(app:        ApplicationInfo | null,
                                                version:    ApplicationVersionInfo | null,
                                                _package:   ApplicationPackage | null,
                                                signature:  ApplicationHashSignature | null): Promise<{ valid: boolean; label: string }>
    {

        if (app == null || version == null || _package == null || signature == null)
            return { valid: false, label: this.chargy.GetLocalizedMessage("invalidSignatureLabel") };

        try {

            const toCheck = {
                "name":                 app.name,
                "description":          app.description,

                "version": {
                    "version":              this.packageJson.version,
                    "releaseDate":          version.releaseDate,
                    "description":          version.description,
                    "tags":                 version.tags,

                    "package": {
                        "name":                 _package.name,
                        "description":          _package.description,
                        "additionalInfo":       _package.additonalInfo,
                        "platform":             _package.platform,
                        "isInstaller":          _package.isInstaller, // Note: Might be null! Keep null values!
                        "cryptoHashValue":      this.applicationHash,

                        "signature": {
                            "signer":               signature.signer,
                            "timestamp":            signature.timestamp,
                            "comment":              signature.comment,
                            "algorithm":            signature.algorithm,
                            "format":               signature.format
                        }

                    }

                }

            };

            //ToDo: Checking the timestamp might be usefull!

            const Input        = JSON.stringify(toCheck);
            const sha256value  = await chargyLib.sha256(Input);
            // secp256k1 verification is provided by @noble/curves through ChargyCore.
            const result       = chargyLib.createCompatibleCurve('secp256k1').
                                        keyFromPublic(signature.publicKey, 'hex').
                                        verify       (sha256value,
                                                      signature.signature);

            if (result)
                return { valid: true, label: signature.signer };


        }
        catch (_exception)
        {
            // Ignore malformed signatures and use the invalid-signature fallback below.
        }

        return { valid: false, label: signature.signer };

    }

    //#endregion


    //#region detectAndConvertContentFormat (FileInfos)

    private async detectAndConvertContentFormat(FileInfos:  Array<chargyInterfaces.IFileInfo>|chargyInterfaces.IFileInfo|string,
                                                options?:   DetectionOptions): Promise<boolean> {
        const detectionGeneration = ++this.inputDetectionGeneration;

        const trustAnchor = await findTrustAnchorImport(FileInfos);
        if (detectionGeneration !== this.inputDetectionGeneration || options?.isCurrent !== undefined && !options.isCurrent())
            return false;
        if (trustAnchor.kind !== "other") {
            if (trustAnchor.kind === "anchor" && options?.liveReload !== true) {
                this.showQRCodeScannerTrustAnchor(trustAnchor.preview);
                return true;
            }
            const error = {
                status: chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message: this.chargy.GetMultilanguageText(trustAnchor.kind === "invalid" ? trustAnchor.messageKey ?? "trustAnchorInvalid" : "trustAnchorInvalid"),
                exception: new Error(trustAnchor.kind === "invalid" ? trustAnchor.message : "A live response must contain session data, not a trust anchor"),
                certainty: 0
            };
            if (options?.onError !== undefined)
                options.onError(error);
            else
                this.doGlobalError(error);
            return false;
        }

        if (options?.prepareUI !== false)
        {
            this.inputInfosDiv.style.display = 'none';
            this.errorTextDiv.style.display  = 'none';
        }

        let result:DetectionResult;
        const poiEvidence = readSessionPOIEvidence(FileInfos);

        const inputs: Array<chargyInterfaces.IFileInfo> =
                  typeof FileInfos === 'string'
                      ? [ { name: "clipboard", data: new TextEncoder().encode(FileInfos) } ]
                      : chargyInterfaces.isIFileInfo(FileInfos)
                            ? [ FileInfos ]
                            : FileInfos;

        // Owned copies of the input bytes, taken here because this is the last moment they
        // are untouched: everything after this parses, expands archives and merges sessions.
        // A set that cannot be captured whole simply yields no report, see the field.
        this.capturedVerificationInputs = this.captureInputsForReport(inputs);

        try
        {
            result = await this.chargy.DetectAndConvertContentFormat(inputs);
        }
        catch (exception)
        {
            result = {
                status:     chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message:    this.chargy.GetMultilanguageText("UnknownOrInvalidChargeTransparencyRecord"),
                exception:  exception,
                certainty:  0
            };
        }

        if (detectionGeneration !== this.inputDetectionGeneration || options?.isCurrent !== undefined && !options.isCurrent())
            return false;

        if (chargeTransparencyRecord.IsAChargeTransparencyRecord(result))
        {
            this.sessionPOISources.set(result, poiEvidence);

            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            this.showChargeTransparencyRecord(result);

            return true;

        }

        if (chargeTransparencyLiveLink.IsAChargeTransparencyLiveLink(result))
        {
            const predecessor = this.currentChargeTransparencyLiveLink;
            let liveState:LivePOIState|undefined;
            const previous=options?.liveReload===true&&predecessor!==null?this.livePOIStates.get(predecessor):undefined;
            const previousEvidence=previous?.evidence;
            const original=originalLiveInput(FileInfos);
            try{
                if(poiEvidence.length>0||previous!==undefined||options?.recoveredLive!==undefined){
                    if(original===undefined)throw new Error('Original JSON live document required');
                    liveState=options?.recoveredLive??prepareLivePOIState(original,poiEvidence,previous);
                }
            }catch(error){
                if(previous!==undefined&&original!==undefined){
                    try{await observeRejectedLiveCandidate(new POITrustService(this.trustStore,bundledTrustedPublicKeys),previous,original,options?.signal??new AbortController().signal);}
                    catch{/* A rejected update cannot grant success when its journal cannot be updated. */}
                }
                const rejected={status:chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,message:this.chargy.GetMultilanguageText('poiLiveRejected'),exception:error,certainty:0};
                if(options?.onError!==undefined)options.onError(rejected);else this.doGlobalError(rejected);return false;
            }
            if(original!==undefined)this.liveOriginalInputs.set(result,original);
            this.sessionPOISources.set(result,liveState?.evidence??poiEvidence);

            const meterValues = await this.chargy.TryToParseLiveLinkMeterValues(result) ?? null;

            if (detectionGeneration !== this.inputDetectionGeneration || options?.isCurrent !== undefined && !options.isCurrent())
                return false;

            const signedValues = chargyLib.asJSONObject(result["signedMeterValues"]);
            const values = signedValues?.["values"];
            if (options?.liveReload === true && Array.isArray(values) && values.length > 0 && meterValues === null)
            {
                let error: chargyInterfaces.ISessionCryptoResult = {
                    status: chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                    message: this.chargy.GetMultilanguageText("livePollConversionError"),
                    certainty: 0
                };
                const encodings = signedValues?.["encodings"];
                // Core's live-link adapter returns undefined for unparseable
                // readings. Ask the OCMF parser for its diagnostic in that case.
                if (Array.isArray(encodings) && encodings[0] === "OCMF" &&
                    values.every((value: unknown): value is string => typeof value === "string"))
                {
                    const parsed = await new OCMF(this.chargy).TryToParseOCMFDocuments(values);
                    if (!chargeTransparencyRecord.IsAChargeTransparencyRecord(parsed))
                        error = parsed;
                }
                if (options.isCurrent === undefined || options.isCurrent())
                    options.onError?.(error);
                return false;
            }

            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            if(liveState!==undefined){
                if(options?.liveReload===true||options?.recoveredLive!==undefined){
                    try{await checkLivePOISession(this.chargy,new POITrustService(this.trustStore,bundledTrustedPublicKeys),liveState,meterValues?.chargingSessions?.[0],options.signal??new AbortController().signal);}
                    catch(error){options.onError?.({status:chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,message:this.chargy.GetMultilanguageText('poiLiveRejected'),exception:error,certainty:0});return false;}
                    if(detectionGeneration!==this.inputDetectionGeneration||options.isCurrent!==undefined&&!options.isCurrent()||previous!==undefined&&(previous.policyId!==liveState.policyId||previous.evidence!==previousEvidence))return false;
                }
                this.livePOIStates.set(result,liveState);
            }
            this.showChargeTransparencyLiveLink(
                result,
                meterValues,
                options?.liveReload === true
            );

            return true;

        }

        if (publicKeyInfo.IsAPublicKey(result) || publicKeyInfo.IsAPublicKeyLookup(result))
        {

            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            this.showPublicKeyInfo(result);

            return true;

        }

        if (simpleURL.IsAURL(result))
        {
            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            this.showSimpleURL(result);

            return true;
        }

        if (options?.onError !== undefined)
            options.onError(result);
        else
            this.doGlobalError(result);

        return false;

    }

    //#endregion

    //#region showPublicKeyInfo(PublicKeys)

    private showPublicKeyInfo(PublicKeys: publicKeyInfo.IPublicKey|publicKeyInfo.IPublicKeyLookup): void
    {

        const publicKeys                            =  publicKeyInfo.IsAPublicKeyLookup(PublicKeys)
                                                           ? PublicKeys.publicKeys
                                                           : [ PublicKeys ];

        this.currentPublicKeyLookup                 = { publicKeys };
        this.currentChargeTransparencyRecord        = null;
        this.currentChargeTransparencyLiveLink      = null;
        this.currentLiveLinkMeterValues             = null;
        this.currentSimpleURL                       = null;
        this.currentGlobalError                     = null;
        this.clearRenderedChargeData();

        this.inputDiv.style.flexDirection           = "column";
        this.aboutScreenDiv.style.display           = "none";
        this.settingsScreenDiv .style.display           = "none";
        this.imprintScreenDiv.style.display         = "none";
        this.chargingSessionScreenDiv.style.display = "flex";
        this.chargingSessionScreenDiv.innerText     = "";
        this.invalidDataSetsScreenDiv.style.display = "none";
        this.invalidDataSetsScreenDiv.innerText     = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display          = "flex";
        this.exportButtonDiv.style.display          = "none";

        const descriptionDiv       = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id          = "description";
        descriptionDiv.innerText   = this.chargy.GetLocalizedMessage("publicKeyDetailsTitle");

        const publicKeysDiv        = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        publicKeysDiv.id           = "chargingSessions";

        for (const publicKey of publicKeys)
        {
            const publicKeyDiv         = createDiv(publicKeysDiv, "chargingSession");
            publicKeyDiv.classList.add("publicKeyCard");

            const subject              = this.formatPublicKeyValue(publicKey.subject);
            const cardTitleDiv         = publicKeyDiv.appendChild(document.createElement('div'));
            cardTitleDiv.className     = "date";
            cardTitleDiv.innerText     = subject || this.chargy.GetLocalizedMessage("publicKeyLabel");

            const tableDiv             = publicKeyDiv.appendChild(document.createElement('div'));
            tableDiv.className         = "table publicKeyTable";

            const identifier = publicKey["@id"];
            if (typeof identifier === "string" && identifier !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-fingerprint", "publicKeyIdentifierLabel", identifier);

            if (subject !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-user-tag", "publicKeySubjectLabel", subject);

            this.appendPublicKeyInfoRow(tableDiv, "fa-shield-halved", "publicKeyAlgorithmLabel", this.formatPublicKeyValue(publicKey.algorithm));

            if (publicKey.type !== undefined)
                this.appendPublicKeyInfoRow(tableDiv, "fa-key", "publicKeyTypeLabel", this.formatPublicKeyValue(publicKey.type));

            if (typeof publicKey.format === "string" && publicKey.format !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-file-code", "publicKeyFormatLabel", publicKey.format);

            if (publicKey.encoding != null && publicKey.encoding !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-code", "publicKeyEncodingLabel", publicKey.encoding);

            if (publicKey.value)
                this.appendPublicKeyInfoRow(tableDiv, "fa-key", "publicKeyValueLabel", publicKey.value, true);

            if (publicKeyInfo.IsAPublicKeyXY(publicKey))
            {
                this.appendPublicKeyInfoRow(tableDiv, "fa-arrows-left-right", "publicKeyXCoordinateLabel", publicKey.x, true);
                this.appendPublicKeyInfoRow(tableDiv, "fa-arrows-up-down", "publicKeyYCoordinateLabel", publicKey.y, true);
            }

            if (publicKey.certainty !== undefined)
            {
                const certainty = publicKey.certainty <= 1
                                      ? Math.round(publicKey.certainty * 100).toString() + " %"
                                      : publicKey.certainty.toString();
                this.appendPublicKeyInfoRow(tableDiv, "fa-circle-check", "publicKeyCertaintyLabel", certainty);
            }

            if (publicKey.signatures !== undefined)
            {
                const signatureText = publicKey.signatures.length === 1
                                          ? this.chargy.GetLocalizedMessage("publicKeyOneSignatureLabel")
                                          : publicKey.signatures.length.toString() + " " + this.chargy.GetLocalizedMessage("publicKeySignaturesLabel");
                this.appendPublicKeyInfoRow(tableDiv, "fa-file-signature", "publicKeySignatureCountLabel", signatureText);
            }
        }

    }

    private appendPublicKeyInfoRow(tableDiv:  HTMLDivElement,
                                   icon:      string,
                                   labelKey:  string,
                                   value:     string,
                                   isKey:     boolean = false): void
    {

        const rowDiv          = tableDiv.appendChild(document.createElement('div'));
        rowDiv.className      = "publicKeyInfo";

        const iconDiv         = rowDiv.appendChild(document.createElement('div'));
        iconDiv.className     = "icon";
        const iconElement     = iconDiv.appendChild(document.createElement('i'));
        iconElement.className = "fas " + icon;

        const textDiv         = rowDiv.appendChild(document.createElement('div'));
        textDiv.className     = "text";

        const labelDiv        = textDiv.appendChild(document.createElement('div'));
        labelDiv.className    = "label";
        labelDiv.innerText    = this.chargy.GetLocalizedMessage(labelKey);

        const valueDiv        = textDiv.appendChild(document.createElement('div'));
        valueDiv.className    = isKey ? "value keyValue" : "value";
        valueDiv.innerText    = value;

    }

    private formatPublicKeyValue(value: unknown): string
    {

        if (typeof value === "string")
            return value;

        if (Array.isArray(value))
            return value.filter(item => typeof item === "string").join(", ");

        if (chargyLib.isObject(value))
        {
            if (chargyLib.isOIDInfo(value))
                return value.name + " (" + value.oid + ")";

            return Object.entries(value)
                         .map(([ key, item ]) => key + ": " + (Array.isArray(item) ? item.join(", ") : String(item)))
                         .join(" · ");
        }

        return value == null ? "" : JSON.stringify(value);

    }

    //#endregion


    //#region showSimpleURL(URLInfo)

    private showSimpleURL(URLInfo: simpleURL.IURL): void
    {

        this.currentSimpleURL                       = URLInfo;
        this.currentChargeTransparencyRecord        = null;
        this.currentChargeTransparencyLiveLink      = null;
        this.currentLiveLinkMeterValues             = null;
        this.currentPublicKeyLookup                 = null;
        this.currentGlobalError                     = null;
        this.clearRenderedChargeData();

        this.inputDiv.style.flexDirection           = "column";
        this.aboutScreenDiv.style.display           = "none";
        this.settingsScreenDiv .style.display           = "none";
        this.imprintScreenDiv.style.display         = "none";
        this.chargingSessionScreenDiv.style.display = "flex";
        this.chargingSessionScreenDiv.innerText     = "";
        this.invalidDataSetsScreenDiv.style.display = "none";
        this.invalidDataSetsScreenDiv.innerText     = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display          = "flex";
        this.exportButtonDiv.style.display          = "none";

        const descriptionDiv       = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id          = "description";
        descriptionDiv.innerText   = this.chargy.GetLocalizedMessage("urlDetailsTitle");

        const urlsDiv              = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        urlsDiv.id                 = "chargingSessions";

        const urlDiv               = createDiv(urlsDiv, "chargingSession");
        urlDiv.classList.add("publicKeyCard");

        const cardTitleDiv         = urlDiv.appendChild(document.createElement('div'));
        cardTitleDiv.className     = "date";
        cardTitleDiv.innerText     = this.chargy.GetLocalizedMessage("urlLabel");

        const tableDiv             = urlDiv.appendChild(document.createElement('div'));
        tableDiv.className         = "table publicKeyTable";

        this.appendPublicKeyInfoRow(tableDiv, "fa-globe", "urlContextLabel", URLInfo["@context"]);
        this.appendPublicKeyInfoRow(tableDiv, "fa-link",  "urlAddressLabel", URLInfo.url, true);

        if (URLInfo.method !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-right-left", "urlMethodLabel", URLInfo.method);

        if (URLInfo.acceptType !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-file-arrow-down", "urlAcceptTypeLabel", URLInfo.acceptType);

        if (URLInfo.actions !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-bolt", "urlActionsLabel", URLInfo.actions.join(", "));

        if (URLInfo.serviceTypes !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-gears", "urlServiceTypesLabel", URLInfo.serviceTypes.join(", "));

        if (URLInfo.serviceData !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-code", "urlServiceDataLabel", JSON.stringify(URLInfo.serviceData, null, 2), true);

    }

    //#endregion


    //#region showChargeTransparencyLiveLink(LiveLink, MeterValues)

    private showChargeTransparencyLiveLink(LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                           MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null = null,
                                           preservePollState: boolean = false) : void
    {

        const previousMapLocation: L.LatLng|undefined = this.currentChargeTransparencyLiveLink != null &&
                                                       this.markers.length === 1
                                                           ? (this.markers[0] as L.Marker).getLatLng()
                                                           : undefined;

        if (!preservePollState && this.currentChargeTransparencyLiveLink !== LiveLink)
        {
            this.liveLinkPollResult          = null;
            this.liveLinkLastSuccessfulFetch = null;
            this.liveLinkLastAppliedUpdate   = null;
        }

        if (this.currentChargeTransparencyLiveLink !== LiveLink)
            this.measurementValuesViewMode           = "measurements";

        this.currentChargeTransparencyLiveLink       = LiveLink;
        this.currentLiveLinkMeterValues              = MeterValues;
        this.currentChargeTransparencyRecord         = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;
        this.currentGlobalError                      = null;
        this.clearRenderedChargeData();

        this.inputDiv.style.flexDirection            = "column";
        this.aboutScreenDiv.style.display            = "none";
        this.settingsScreenDiv .style.display            = "none";
        this.imprintScreenDiv.style.display          = "none";
        this.chargingSessionScreenDiv.style.display  = "flex";
        this.chargingSessionScreenDiv.innerText      = "";
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display           = "flex";
        this.exportButtonDiv.style.display           = "none";

        const descriptionDiv       = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id          = "description";
        descriptionDiv.innerText   = this.chargy.GetLocalizedText(LiveLink.description) ?? "Charge Transparency Live-Link";

        if (LiveLink.created !== "")
        {
            const timestampDiv     = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            timestampDiv.id        = "begin";
            timestampDiv.className = "dates";
            timestampDiv.innerText = this.chargy.GetLocalizedMessage("Timestamp") + " " + chargyLib.time2human(LiveLink.created);
        }

        const liveLinksDiv         = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        liveLinksDiv.id            = "chargingSessions";

        const liveLinkDiv          = createDiv(liveLinksDiv, "chargingSession");
        liveLinkDiv.classList.add("chargeTransparencyLiveLink");

        //#region What the live link knows about its charging session

        // A live link describes exactly one charging session, so it carries
        // single objects where a charge transparency record carries lists. The
        // document names its charging station, its operator and its contract,
        // so those are read through the interface.
        //
        // The station's single "EVSE" with its single "connector" is not what
        // IChargingStation describes - that one knows the lists of a charge
        // transparency record - so those two are read untyped, exactly as
        // ChargyCore reads them when it collects the meter value keys.
        const chargingStation      = LiveLink.chargingStation;
        const evse                 = chargyLib.asJSONObject(chargyLib.asJSONObject(chargingStation)?.["EVSE"]);
        const connector            = chargyLib.asJSONObject(evse?.["connector"]);
        const contract             = LiveLink.contract;
        const geoLocation          = chargingStation?.geoLocation;

        const chargingSession      = MeterValues?.chargingSessions?.[0];
        const measurement          = chargingSession?.measurements?.[0];
        const measurementValues    = measurement != null
                                         ? this.distinctValuesInTimeOrder(measurement.values)
                                         : [];
        const firstValue           = measurementValues[0];
        const lastValue            = measurementValues[measurementValues.length - 1];

        //#endregion

        // When the charging session began. Where a finished session also shows
        // when it ended, a live link cannot: it has not ended yet.
        if (chargingSession?.begin != null)
        {
            const dateDiv          = liveLinkDiv.appendChild(document.createElement('div'));
            dateDiv.className      = "date";
            dateDiv.textContent    = chargyLib.time2human(chargingSession.begin);
        }

        const tableDiv             = liveLinkDiv.appendChild(document.createElement('div'));
        tableDiv.className         = "table";

        // How long it has been charging and how much energy the meter has seen
        // so far: the same two lines a finished charging session shows here.
        if (measurement != null && firstValue != null && lastValue != null)
        {

            const elapsed = chargyLib.parseUTC(lastValue. timestamp).valueOf() -
                            chargyLib.parseUTC(firstValue.timestamp).valueOf();

            const energy  = this.getMeasurementValueInKWh(measurement, lastValue).
                                 minus(this.getMeasurementValueInKWh(measurement, firstValue));

            this.appendLiveLinkInfoRow(
                tableDiv,
                "productInfos",
                "fas fa-chart-pie",
                [
                    elapsed > 0
                        ? this.chargy.GetLocalizedMessage("chargingDurationLabel") + " " + this.formatChargingDuration(elapsed)
                        : "",
                    this.localizedMeasurementName(measurement.name) + " " +
                        parseFloat(energy.toFixed(10)).toString() + " kWh"
                ].filter(line => line !== "").join("\n")
            );

        }

        const contractId           = contract?.["@id"];

        if (contractId != null && contractId !== "")
            this.appendLiveLinkInfoRow(
                tableDiv,
                "contractInfos",
                "fas fa-id-card",
                contractId
            );

        const evseId               = chargyLib.asString(evse?.["@id"]);
        const connectorText        = connector == null
                                         ? ""
                                         : [
                                               chargyLib.asString(connector["standard"]),
                                               chargyLib.asString(connector["format"]),
                                               chargyLib.asString(connector["powerType"]),
                                               chargyLib.asString(connector["maxPower"])
                                           ].filter(value => value != null && value !== "").join(", ");

        if ((evseId != null && evseId !== "") || connectorText !== "")
            this.appendLiveLinkInfoRow(
                tableDiv,
                "chargingStationInfos",
                "fas fa-charging-station",
                [ evseId ?? "", connectorText ].filter(line => line !== "").join("\n")
            );

        const latitude             = geoLocation?.lat;
        const longitude            = geoLocation?.lng;

        if (typeof latitude  === "number" && Number.isFinite(latitude)  && Math.abs(latitude)  <= 90 &&
            typeof longitude === "number" && Number.isFinite(longitude) && Math.abs(longitude) <= 180)
        {
            const positionText = this.chargy.GetLocalizedMessage("positionLabel") + " " + latitude.toString() + ", " + longitude.toString();

            this.appendLiveLinkInfoRow(
                tableDiv,
                "locationInfos",
                "fas fa-map-marker-alt",
                positionText
            );

            // This marker represents the station's location, independently of
            // whether the live link already contains verifiable meter values.
            const marker = L.marker([latitude, longitude]);
            const popup  = document.createElement('div');
            popup.textContent = this.chargy.GetLocalizedText(chargingStation?.description) ??
                                chargingStation?.["@id"] ?? positionText;
            marker.bindPopup(popup).addTo(this.map);
            this.markers.push(marker);

            // Keep the user's zoom and pan when a poll or language change
            // redraws the same location; move to a newly supplied location.
            if (previousMapLocation?.lat !== latitude || previousMapLocation.lng !== longitude)
                this.map.setView([latitude, longitude], 16);
        }
        else
            this.map.setView([0, 0], 1);

        const transports = this.liveLinkTransports(LiveLink);

        if (transports.length > 0)
        {
            const transportsDiv = document.createElement('div');
            transportsDiv.className = "liveLinkTransports";

            for (const transport of transports)
                transportsDiv.appendChild(this.createLiveLinkTransportDiv(transport));

            this.appendLiveLinkInfoRow(
                tableDiv,
                "transportInfos",
                "fas fa-satellite-dish",
                transportsDiv
            );
        }

        //#region Whether live reloading is active, blocked or waiting for consent

        // Only when there is something to reload: an https transport - one
        // without a refresh period of its own is polled at the format's
        // default, so it reloads too. Filled in asynchronously, once conf,
        // store or the user have spoken.
        if (transports.some(transport => transport.type === "https"))
        {

            const trustContentDiv         = document.createElement('div');

            this.liveLinkTrustContentDiv  = trustContentDiv;
            this.liveLinkTrustRowDiv      = this.appendLiveLinkInfoRow(
                                                tableDiv,
                                                "trustInfos",
                                                "fas fa-shield-alt",
                                                trustContentDiv
                                            );

            this.liveLinkTrustRowDiv.style.display = "none";

            this.liveLinkPollContentDiv = document.createElement('div');
            this.appendLiveLinkInfoRow(tableDiv, "pollInfos", "fas fa-arrows-rotate", this.liveLinkPollContentDiv);
            this.renderLiveLinkPollStatus();

        }

        //#endregion

        // Images no longer hang off the document itself: they belong to
        // whoever they show - the operator's logo, the station's photo - and
        // are read from there, the operator first.
        const imageURLs = [
                              ...(LiveLink.chargingStationOperator?.imageURLs ?? []),
                              ...(chargingStation?.imageURLs                  ?? [])
                          ].filter(imageURL => typeof imageURL === "string" && imageURL !== "");

        if (imageURLs.length > 0)
        {
            const imagesDiv = document.createElement('div');

            for (const imageURL of imageURLs)
                imagesDiv.appendChild(this.createLiveLinkAnchor(imageURL, imageURL));

            this.appendLiveLinkInfoRow(
                tableDiv,
                "imageInfos",
                "fas fa-image",
                imagesDiv
            );
        }

        // The operator's signatures over the document itself, and whether they
        // checked out. This belongs directly under the transports and the trust
        // row, because it is what says how much those URLs are worth: they are
        // only the operator's if the signature covering them verifies.
        this.appendLiveLinkSignatureRow(tableDiv, LiveLink);

        // And the verdict over all of it, in the corner of the card - the same
        // badge a charge transparency record carries.
        this.appendLiveLinkVerificationStatus(liveLinkDiv, LiveLink, MeterValues);
        if (chargingSession === undefined && this.hasSessionPOIContext(LiveLink)) {
            try {
                const evseId = liveEVSEId(chargyLib.asJSONObject(LiveLink.chargingStation));
                if (typeof LiveLink['@id'] !== 'string') throw new Error('Missing live session identity');
                this.mountSessionPOI(this.detailedInfosDiv, LiveLink, evseId, LiveLink['@id'], 1);
            }
            catch (error) { this.showSessionPOIError(this.detailedInfosDiv, error); }
        }

        //#region Show the signed meter values the live link already carries

        // Every single meter value, on the right, exactly like those of a
        // finished session: one that arrived a moment ago is read and verified
        // just like one from an archive. A live link describes a single
        // charging session, so there is no session list to choose from and the
        // details are shown right away.
        if (chargingSession != null)
        {
            chargingSession.ctr = MeterValues ?? undefined;
            this.showChargingSessionDetails(chargingSession);
        }

        //#endregion

        this.startLiveLinkRefresh(LiveLink);

    }

    //#region Reloading a live link

    // A live link points at a charging session that is still running, so an
    // https transport may say how often to ask for the document again. Every
    // "refresh" seconds it is fetched in the background: a newer document is
    // processed and displayed like any other, the same one changes nothing.
    //
    // Neither does a request that fails. The transports belong to the operator,
    // and a station that is unreachable for a while must not take a document
    // that was loaded successfully off the screen.
    private startLiveLinkRefresh(LiveLink:    chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                 reconsider:  boolean = false): void
    {

        // stopLiveLinkRefresh() bumps the generation, so any prepare or poll
        // still suspended from a previous start abandons itself the moment it
        // resumes: no second timer chain, and no re-arm after the view has
        // moved on or a decision was revoked.
        this.stopLiveLinkRefresh();

        this.renderLiveLinkPollStatus();

        void this.prepareLiveLinkRefresh(LiveLink, this.liveLinkRefreshGeneration, reconsider);

    }

    // Whether the refresh started by this generation is still the one that
    // should be running: the document has not been replaced, and no newer
    // start has superseded it.
    private isLiveLinkRefreshCurrent(LiveLink:    chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                     generation:  number): boolean
    {
        return this.currentChargeTransparencyLiveLink === LiveLink &&
               this.liveLinkRefreshGeneration         === generation;
    }

    // When reconsider is set, the origins the user has already decided are
    // offered again alongside any still-unknown ones - each with its current
    // choice pre-selected - so "change" reopens the question without first
    // throwing the existing answer away. Dismissing the dialog then keeps
    // every decision exactly as it was.
    private async prepareLiveLinkRefresh(LiveLink:    chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                         generation:  number,
                                         reconsider:  boolean = false): Promise<void>
    {

        const transport = this.liveLinkTransports(LiveLink).find(
                              (candidate): candidate is chargeTransparencyLiveLink.TransportHTTPS =>
                                  candidate.type === "https"
                          );

        if (transport === undefined)
            return;

        // An https transport is there to be asked, so a document that names one
        // without saying how often is still polled - at the default period.
        // Only a value that is no period at all falls back to it; a value that
        // is one is clamped just below.
        const refresh       = typeof transport.refresh === "number" &&
                              Number.isFinite(transport.refresh)    &&
                              transport.refresh > 0
                                  ? transport.refresh
                                  : chargeTransparencyLiveLink.defaultRefreshSeconds;

        // What the document wants sent along with every poll of this transport,
        // and only of this transport: the headers belong to the endpoints it
        // names, not to any other transport's. Read once here - what a value
        // provider computes is read again before every single request.
        const customHeaders = customRequestHeaders(transport.customHeaders);

        // Whatever the document says, a reloading client hammers no one: a
        // viral QR code must not turn every phone that scans it into a flood,
        // and an enormous value must not overflow the timer delay into an
        // immediate loop at the other end of the range.
        const refreshSeconds = Math.min(Math.max(refresh, minimumRefreshSeconds), maximumRefreshSeconds);

        // A live link is a document from outside and may name any URL at all,
        // so its URLs are a trust question. It is answered in tiers: what the
        // installation allowed in "externalURLs.conf" - the same rule that
        // governs deep link verification URLs - and the installation's own
        // origin need no consent; everything else needs the user's, given
        // once per origin and remembered: trust on first use.
        //
        // Unless the installation is in strict mode: then only the listed
        // prefixes and the own origin are ever reloaded, and nothing else is
        // offered. A self-hosting operator that lists its own servers wants
        // this, so its drivers are never asked a trust question they cannot
        // judge.
        const configText     = await this.loadExternalURLConfigText().catch(() => "");
        const rules          = this.parseExternalURLConfig(configText);
        const strictMode     = parseExternalURLConfigMode(configText) === "strict";
        const appIsLoopback  = isLoopbackHost(window.location.hostname);
        const trustedOrigins = this.loadTrustedOrigins();
        const targets        = new Array<LiveLinkPollTarget>();

        // The origins to put to the user, each with the URLs seen for it. On a
        // first ask this holds only the unknown ones; when reconsidering it
        // also holds the already-decided ones, and currentChoice remembers what
        // each was so the dialog can pre-select it.
        const askByOrigin    = new Map<string, Array<URL>>();
        const currentChoice  = new Map<string, LiveLinkOriginChoice>();

        // The origins whose remembered decision actually decided something
        // here: expiry runs on disuse, so every application of a decision
        // restarts its clock.
        const usedOrigins    = new Set<string>();

        const enqueueForAsk  = (origin: string, url: URL, choice?: LiveLinkOriginChoice): void => {

            const urls = askByOrigin.get(origin);

            if (urls !== undefined)
                urls.push(url);
            else
                askByOrigin.set(origin, [ url ]);

            if (choice !== undefined && !currentChoice.has(origin))
                currentChoice.set(origin, choice);

        };

        // The tier the trust row shows is decided by which sources are in play,
        // not by the order the URLs happen to appear in the document: a
        // user-approved origin is worth a Change button even when it sits next
        // to one the installation pre-approved. Installation-only is the
        // fallthrough, so it needs no flag of its own.
        let   hasSession      = false;
        let   hasAlways       = false;
        let   alwaysSince:    string | undefined;
        let   denied          = false;

        for (const url of this.liveLinkTransportURLs(transport))
        {

            let transportURL: URL;

            try
            {
                transportURL = new URL(url, window.location.href);
            }
            catch
            {
                continue;
            }

            // The scheme is decided before any trust tier, and no tier may
            // waive it: an externalURLs.conf prefix and the installation's own
            // origin both skip the structural rules below, and neither of them
            // gets to send a poll in the clear. Only a build that was told to
            // allow http:// does.
            const protocolProblem = transportProtocolProblem(transportURL, appIsLoopback, transportAllowances);

            if (protocolProblem !== null)
            {
                console.log("Not reloading this charge transparency live link from '" + transportURL.origin + "': " + protocolProblem + ".");
                continue;
            }

            const rule = this.findExternalURLRule(transportURL, rules);

            if (rule !== null)
            {
                targets.push({ url: transportURL, maxPayloadBytes: rule.maxPayloadBytes, prefix: rule.prefix });
                continue;
            }

            // The installation asking itself is not a trust question.
            if (transportURL.origin === window.location.origin)
            {
                targets.push({ url: transportURL, maxPayloadBytes: defaultTrustedPayloadBytes });
                continue;
            }

            // Strict mode stops here: an origin the installation did not list is
            // neither offered to the user nor polled, and a decision a user may
            // have made in some earlier, non-strict session is not honoured
            // either - the deployment behaves the same in every browser.
            if (strictMode)
            {
                console.log("Not reloading this charge transparency live link from '" + transportURL.origin + "': strict mode allows only the origins listed in externalURLs.conf.");
                continue;
            }

            // The structural rules come before any consent: what fails them
            // is not even asked about.
            const problem = pollTargetProblem(transportURL, appIsLoopback, transportAllowances);

            if (problem !== null)
            {
                console.log("Not reloading this charge transparency live link from '" + transportURL.origin + "': " + problem + ".");
                continue;
            }

            if (this.liveLinkSessionAllowedOrigins.has(transportURL.origin))
            {
                if (reconsider)
                {
                    enqueueForAsk(transportURL.origin, transportURL, "once");
                    continue;
                }
                targets.push({ url: transportURL, maxPayloadBytes: defaultTrustedPayloadBytes });
                hasSession = true;
                continue;
            }

            const remembered = findTrustedOrigin(trustedOrigins, transportURL.origin);

            if (remembered?.decision === "allow")
            {
                if (reconsider)
                {
                    enqueueForAsk(transportURL.origin, transportURL, "always");
                    continue;
                }
                targets.push({ url: transportURL, maxPayloadBytes: defaultTrustedPayloadBytes });
                hasAlways    = true;
                alwaysSince ??= remembered.since;
                usedOrigins.add(transportURL.origin);
                continue;
            }

            if (remembered?.decision === "deny")
            {
                if (reconsider)
                {
                    enqueueForAsk(transportURL.origin, transportURL, "deny");
                    continue;
                }
                denied = true;
                usedOrigins.add(transportURL.origin);
                continue;
            }

            enqueueForAsk(transportURL.origin, transportURL);

        }

        //#region Using a decision restarts its idle-expiry clock

        if (usedOrigins.size > 0)
        {

            const nowDate = new Date();
            let   touched = false;

            for (const origin of usedOrigins)
                touched = touchTrustedOrigin(trustedOrigins, origin, nowDate) || touched;

            // A use is persisted no more than hourly, so a live link that
            // reloads every few seconds does not churn the storage.
            if (touched)
                this.saveTrustedOrigins(trustedOrigins);

        }

        //#endregion

        //#region Ask about the unknown origins, before any request goes out

        let   anyUndecided = false;

        if (askByOrigin.size > 0 &&
            this.isLiveLinkRefreshCurrent(LiveLink, generation))
        {

            const decisions = await this.askForLiveLinkTrust(
                                        LiveLink,
                                        Array.from(askByOrigin.keys()),
                                        reconsider ? currentChoice : undefined
                                    );

            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                return;

            const now            = new Date().toISOString();
            const stored         = this.loadTrustedOrigins();
            const alwaysOrigins  = new Array<{ origin: string, urls: Array<URL>, since: string }>();
            const sessionOrigins = new Array<{ origin: string, urls: Array<URL> }>();
            let   storeChanged   = false;

            // The label an entry is filed under in the settings: the operator
            // name the user just saw in the consent dialog. The origins
            // themselves are stored hashed, so this is all the settings screen
            // will have to show.
            const operatorLabel  = sanitizeTrustLabel(chargyLib.asJSONObject(LiveLink["chargingStationOperator"])?.["name"]);

            for (const [ origin, urls ] of askByOrigin)
            {

                switch (decisions.get(origin))
                {

                    case "once":
                        // Session-only: an earlier "always" or "deny" for this
                        // origin is dropped so nothing about it stays remembered.
                        if (removeTrustedOrigin(stored, origin))
                            storeChanged = true;
                        sessionOrigins.push({ origin, urls });
                        break;

                    case "always":
                        // Persisted below in one write; the targets are added
                        // afterwards so the row can tell "always" from the
                        // "this session only" fallback if the write fails.
                        //
                        // A decision that has not changed is not rewritten at
                        // all: the entry keeps its salt, its label and its
                        // date. Rewriting would let any document that names an
                        // already-trusted origin replace the label the user
                        // originally consented under, and a fresh salt on every
                        // confirmation would tell two snapshots of the store
                        // apart by mere re-confirmation activity.
                        {
                            const existing = findTrustedOrigin(stored, origin);

                            if (existing?.decision === "allow")
                            {
                                storeChanged = touchTrustedOrigin(stored, origin, new Date()) || storeChanged;
                                alwaysOrigins.push({ origin, urls, since: existing.since });
                            }

                            else
                            {
                                const entry  = upsertTrustedOrigin(stored, origin, "allow", trustLabelForOrigin(operatorLabel, origin), now);
                                storeChanged = true;
                                alwaysOrigins.push({ origin, urls, since: entry.since });
                            }
                        }
                        break;

                    case "deny":
                        if (findTrustedOrigin(stored, origin)?.decision !== "deny")
                        {
                            upsertTrustedOrigin(stored, origin, "deny", trustLabelForOrigin(operatorLabel, origin), now);
                            storeChanged = true;
                        }
                        else
                            storeChanged = touchTrustedOrigin(stored, origin, new Date()) || storeChanged;
                        denied = true;
                        // A session grant made earlier must not keep the origin
                        // pollable after it has just been blocked.
                        this.liveLinkSessionAllowedOrigins.delete(origin);
                        break;

                    default:
                        // Left undecided: not remembered, not polled this time,
                        // but still offerable through the trust row.
                        anyUndecided = true;
                        break;

                }

            }

            const persisted = storeChanged ? this.saveTrustedOrigins(stored) : true;

            for (const { origin, urls } of sessionOrigins)
            {
                this.liveLinkSessionAllowedOrigins.add(origin);
                hasSession = true;
                for (const url of urls)
                    targets.push({ url: url, maxPayloadBytes: defaultTrustedPayloadBytes });
            }

            for (const { origin, urls, since } of alwaysOrigins)
            {

                // If the write did not stick, the honest tier for this origin
                // is "this session only" - which is exactly how it will behave.
                if (persisted)
                {
                    // A session grant would shadow the stored "always" on the
                    // next prepare (session is checked first), so it is cleared
                    // once the origin is remembered for good.
                    this.liveLinkSessionAllowedOrigins.delete(origin);
                    hasAlways    = true;
                    alwaysSince ??= since;
                }
                else
                {
                    this.liveLinkSessionAllowedOrigins.add(origin);
                    hasSession = true;
                }

                for (const url of urls)
                    targets.push({ url: url, maxPayloadBytes: defaultTrustedPayloadBytes });

            }

        }

        //#endregion

        if (targets.length === 0)
        {

            // Something still offerable outranks a dead end: a user who
            // dismissed can decide later, where nothing pollable never becomes
            // pollable.
            this.updateLiveLinkTrustRow(LiveLink, anyUndecided ? { kind: "ask" }
                                                : denied        ? { kind: "denied" }
                                                :                 { kind: "unavailable" });

            if (!denied && !anyUndecided)
                console.log("Not reloading this charge transparency live link: none of the URLs of its https transport may be polled.");

            return;

        }

        if      (hasAlways)   this.updateLiveLinkTrustRow(LiveLink, { kind: "always", since: alwaysSince });
        else if (hasSession)  this.updateLiveLinkTrustRow(LiveLink, { kind: "session" });
        else                  this.updateLiveLinkTrustRow(LiveLink, { kind: "installation" });

        // A timer that fires after the view has moved on, or after a newer
        // start has superseded this one, does nothing and schedules no
        // successor.
        const poll      = async (): Promise<void> => {

            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation) || this.liveLinkPolling)
                return;

            if (this.liveLinkRefreshTimer !== null)
                clearTimeout(this.liveLinkRefreshTimer);
            this.liveLinkRefreshTimer = null;
            this.liveLinkNextAttemptAt = null;
            this.liveLinkPolling = true;
            const controller = new AbortController();
            this.liveLinkRequestController = controller;
            this.renderLiveLinkPollStatus();

            try
            {
                const result = await this.reloadLiveLink(LiveLink, targets, customHeaders, generation, controller.signal);
                if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
                    this.liveLinkPollResult = result;
            }
            catch
            {
                if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
                    this.liveLinkPollResult = { kind: "failed", failures: [{ kind: "conversion", origin: targets[0]?.url.origin ?? "" }] };
            }

            if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
            {
                this.liveLinkPolling = false;
                this.liveLinkRequestController = null;
                this.liveLinkNextAttemptAt = new Date(Date.now() + refreshSeconds * 1000);
                this.liveLinkRefreshTimer = setTimeout(() => void poll(), refreshSeconds * 1000);
                this.renderLiveLinkPollStatus();
            }

        };

        if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
        {
            this.liveLinkRetry = poll;
            this.liveLinkNextAttemptAt = new Date(Date.now() + refreshSeconds * 1000);
            this.liveLinkRefreshTimer = setTimeout(() => void poll(), refreshSeconds * 1000);
            this.renderLiveLinkPollStatus();
        }

    }

    //#region The remembered decisions

    private liveLinkFailureText(failure: LiveLinkPollFailure): string
    {
        switch (failure.kind)
        {
            case "network":    return this.chargy.GetLocalizedMessage("livePollNetworkError");
            case "timeout":    return this.chargy.GetLocalizedMessage("livePollTimeout");
            case "http":       return this.chargy.GetLocalizedMessageWithParameter("livePollHTTPError", failure.httpStatus ?? "?") +
                                      (failure.httpStatus === 401 ? " – " + this.chargy.GetLocalizedMessage("livePollUnauthorized")
                                       : failure.httpStatus === 403 ? " – " + this.chargy.GetLocalizedMessage("livePollForbidden") : "");
            case "read":       return this.chargy.GetLocalizedMessage("livePollReadError");
            case "size":       return this.chargy.GetLocalizedMessage("livePollSizeError");
            case "json":       return this.chargy.GetLocalizedMessage("livePollJSONError");
            case "document":   return this.chargy.GetLocalizedMessage("livePollDocumentError");
            case "conversion": return this.chargy.GetLocalizedMessage("livePollConversionError");
        }
    }

    private renderLiveLinkPollStatus(): void
    {
        const content = this.liveLinkPollContentDiv;
        if (content === null)
            return;

        const row = content.closest<HTMLElement>(".pollInfos");
        if (row !== null)
            row.style.display = this.liveLinkRetry !== null || this.liveLinkPolling ? "" : "none";

        const detailsOpen = content.querySelector("details")?.open ?? false;
        const result = this.liveLinkPollResult;
        const failure = result?.kind === "failed" ? result.failures[0] : undefined;
        content.className = "liveLinkPollStatus" + (failure !== undefined && !this.liveLinkPolling ? " warning" : "");
        const status = content.querySelector<HTMLDivElement>(".pollStatus") ?? createDiv(content, "pollStatus");
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", this.liveLinkPolling ? "off" : "polite");
        const statusText = this.liveLinkPolling
                                 ? this.chargy.GetLocalizedMessage("livePollLoading")
                                 : failure !== undefined
                                       ? this.liveLinkFailureText(failure)
                                       : this.chargy.GetLocalizedMessage(result?.kind === "updated" ? "livePollUpdated"
                                                                         : result?.kind === "unchanged" ? "livePollUnchanged"
                                                                         : "livePollWaiting");
        if (status.textContent !== statusText)
            status.textContent = statusText;

        const metadata = content.querySelector<HTMLDivElement>(".pollMetadata") ?? createDiv(content, "pollMetadata");
        const time = (date: Date): string => date.toLocaleString(this.UILanguage);
        const entries = [this.chargy.GetLocalizedMessage("livePollLastFetch") + ": " +
                            (this.liveLinkLastSuccessfulFetch !== null ? time(this.liveLinkLastSuccessfulFetch)
                                                                      : this.chargy.GetLocalizedMessage("livePollNever"))];
        if (this.liveLinkLastAppliedUpdate !== null)
            entries.push(this.chargy.GetLocalizedMessage("livePollLastUpdate") + ": " + time(this.liveLinkLastAppliedUpdate));
        if (this.liveLinkNextAttemptAt !== null)
            entries.push(this.chargy.GetLocalizedMessage("livePollNextAttempt") + ": " + this.liveLinkNextAttemptAt.toLocaleTimeString(this.UILanguage));
        metadata.textContent = entries.join(" · ");

        const actions = content.querySelector<HTMLDivElement>(".pollActions") ?? createDiv(content, "pollActions");
        const retry = actions.querySelector<HTMLButtonElement>(".liveLinkRetry") ?? actions.appendChild(document.createElement("button"));
        retry.type = "button";
        retry.className = "liveLinkRetry";
        retry.textContent = this.chargy.GetLocalizedMessage("livePollRetry");
        retry.disabled = this.liveLinkPolling || this.liveLinkRetry === null;
        retry.onclick = (): void => { if (this.liveLinkRetry !== null) void this.liveLinkRetry(); };

        actions.querySelector("details")?.remove();
        if (result !== null)
        {
            const details = actions.appendChild(document.createElement("details"));
            details.open = detailsOpen;
            const summary = details.appendChild(document.createElement("summary"));
            summary.textContent = this.chargy.GetLocalizedMessage("livePollDetails");
            if (result.kind === "failed")
            {
                for (const item of result.failures)
                {
                    const entry = details.appendChild(document.createElement("div"));
                    entry.textContent = item.origin + " — " + this.liveLinkFailureText(item) +
                                        (item.detail !== undefined ? " " + item.detail : "");
                }
                if (result.failures.some(item => item.kind === "network"))
                {
                    const hint = details.appendChild(document.createElement("p"));
                    hint.textContent = this.chargy.GetLocalizedMessage("livePollNetworkHint");
                }
            }
            else
            {
                const entry = details.appendChild(document.createElement("div"));
                entry.textContent = result.origin + " — " + this.chargy.GetLocalizedMessage("livePollReceived");
                if (result.kind === "unchanged")
                {
                    const hint = details.appendChild(document.createElement("p"));
                    hint.textContent = this.chargy.GetLocalizedMessage("livePollUnchangedHint");
                }
            }
        }
    }

    private static readonly trustedOriginsStorageKey = "chargyLiveLinkTrustedOrigins";

    private loadTrustedOrigins(): ITrustedOriginsStore
    {

        try
        {

            const raw     = localStorage.getItem(ChargyApp.trustedOriginsStorageKey);
            const store   = parseTrustedOriginsStore(raw);

            // Every load is also the moment expired decisions actually go: a
            // pruned entry is written back right away, so it does not linger
            // in storage until the next decision happens to be saved.
            const pruned  = pruneExpiredTrustedOrigins(store, new Date());

            // And whatever is stored that is not exactly the parsed store is
            // rewritten as the parsed store. This is what actually deletes the
            // plain text origins an earlier version kept under this very key:
            // they parse as an empty store, and leaving the old bytes behind
            // would preserve forever precisely what the hashing is for.
            if (pruned || (raw !== null && raw !== serializeTrustedOriginsStore(store)))
                this.saveTrustedOrigins(store);

            return store;

        }
        catch
        {
            // A browser that refuses storage simply asks again next time.
            return emptyTrustedOriginsStore();
        }

    }

    // Returns whether the decisions were actually persisted. A browser that
    // refuses storage (private mode, quota, blocked cookies) is no worse than
    // a repeated question - but the caller must not then claim the decision was
    // remembered, so the failure is reported rather than swallowed.
    private saveTrustedOrigins(store: ITrustedOriginsStore): boolean
    {

        try
        {
            localStorage.setItem(ChargyApp.trustedOriginsStorageKey, serializeTrustedOriginsStore(store));
            return true;
        }
        catch
        {
            return false;
        }

    }

    //#endregion

    //#region The trust dialog

    // Asks about each unknown origin on its own row, so a document cannot make
    // one "allow" carry an origin the user did not mean to trust: allowing the
    // operator's server it recognises does not silently allow an attacker's
    // server listed beside it. Resolves once every origin has a decision, or
    // earlier if the user dismisses - undecided origins are then absent from
    // the result and polled by no one.
    private async askForLiveLinkTrust(LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                      origins:   Array<string>,
                                      current?:  Map<string, LiveLinkOriginChoice>): Promise<Map<string, LiveLinkOriginChoice>>
    {

        this.closeLiveLinkTrustDialog();

        const description = this.chargy.GetLocalizedText(LiveLink.description);
        const operator    = chargyLib.asString(chargyLib.asJSONObject(LiveLink["chargingStationOperator"])?.["name"]);

        this.liveLinkTrustDocumentDiv.innerText = [
                                                      description ?? chargyLib.asString(LiveLink["@id"]) ?? "",
                                                      operator    ?? ""
                                                  ].filter(line => line !== "").join(" · ");

        // Reconsidering ("change") seeds every origin with its current choice,
        // so the dialog opens already decided and only what the user actually
        // changes is changed. A first ask starts blank and every origin has to
        // be answered.
        const decisions     = new Map<string, LiveLinkOriginChoice>(current);
        const undecided     = new Set<string>(origins.filter(origin => !decisions.has(origin)));

        this.liveLinkTrustDecisions             = decisions;
        this.liveLinkTrustOriginsDiv.innerText  = "";

        for (const origin of origins)
        {

            const rowDiv        = createDiv(this.liveLinkTrustOriginsDiv, "trustOrigin");

            createDiv(rowDiv, "origin", origin);

            const buttonsDiv    = createDiv(rowDiv, "trustOriginButtons");

            const chosen        = decisions.get(origin);

            const addButton     = (labelKey: string, choice: LiveLinkOriginChoice): void => {

                const button      = buttonsDiv.appendChild(document.createElement('button'));
                button.className  = "trustChoice " + choice + (choice === chosen ? " chosen" : "");
                button.innerText  = this.chargy.GetLocalizedMessage(labelKey);
                button.onclick    = (): void => {

                    decisions.set(origin, choice);
                    undecided.delete(origin);

                    for (const sibling of Array.from(buttonsDiv.children))
                        sibling.classList.toggle("chosen", sibling === button);

                    rowDiv.classList.add("decided");

                    // Answering the last still-open origin closes the dialog and
                    // the awaiting caller applies every choice - a clicked button
                    // ends the dialog, as one expects. Reconsidering pre-answers
                    // every origin, so the first click closes; the pre-filled
                    // decisions make that close apply the current choice to
                    // anything left untouched, so nothing is lost.
                    if (undecided.size === 0)
                        this.resolveLiveLinkTrust();

                };

            };

            addButton("allowOnceLabel",   "once");
            addButton("allowAlwaysLabel", "always");
            addButton("doNotAllowLabel",  "deny");

            if (chosen !== undefined)
                rowDiv.classList.add("decided");

        }

        this.openModalOverlay(this.liveLinkTrustDialogDiv);

        return new Promise(resolve => {
            this.liveLinkTrustResolve = resolve;
        });

    }

    private resolveLiveLinkTrust(): void
    {

        const resolve   = this.liveLinkTrustResolve;
        const decisions = this.liveLinkTrustDecisions ?? new Map<string, LiveLinkOriginChoice>();

        this.liveLinkTrustResolve                 = null;
        this.liveLinkTrustDecisions               = null;
        this.closeModalOverlay(this.liveLinkTrustDialogDiv);

        resolve?.(decisions);

    }

    // Loading another document while the dialog is open counts as no further
    // answer: whatever was decided so far is delivered, and whoever awaits the
    // dialog sees the view has moved on.
    private closeLiveLinkTrustDialog(): void
    {
        if (this.liveLinkTrustResolve !== null)
            this.resolveLiveLinkTrust();
    }

    //#endregion

    //#region The trust row under the live link

    private updateLiveLinkTrustRow(LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                   state:     LiveLinkTrustState): void
    {

        const rowDiv     = this.liveLinkTrustRowDiv;
        const contentDiv = this.liveLinkTrustContentDiv;

        if (rowDiv === null || contentDiv === null || this.currentChargeTransparencyLiveLink !== LiveLink)
            return;

        contentDiv.innerText = "";

        const message = (key: string): string => this.chargy.GetLocalizedMessage(key);

        let   statusText:  string;
        let   buttonLabel: string | null = null;

        switch (state.kind)
        {

            case "installation":
                statusText  = message("liveReloadActive") + " (" + message("allowedByThisInstallation") + ")";
                break;

            case "session":
                statusText  = message("liveReloadActive") + " – " + message("thisSessionOnly");
                buttonLabel = message("changeLabel");
                break;

            case "always":
                statusText  = message("liveReloadActive") +
                              (state.since != null && state.since !== ""
                                   ? " – " + message("trustedSince") + " " + new Date(state.since).toLocaleDateString(this.UILanguage)
                                   : "");
                buttonLabel = message("changeLabel");
                break;

            case "denied":
                statusText  = message("liveReloadBlocked");
                buttonLabel = message("changeLabel");
                break;

            case "ask":
                statusText  = message("liveReloadNotActive");
                buttonLabel = message("allowLabel");
                break;

            case "unavailable":
                statusText  = message("liveReloadNotPossible");
                break;

        }

        createDiv(contentDiv, "status", statusText);

        if (buttonLabel !== null)
        {

            const changeButton      = contentDiv.appendChild(document.createElement('button'));
            changeButton.className  = "linkButton trustChange";
            changeButton.innerText  = buttonLabel;

            // Reopens the dialog with every origin's current choice
            // pre-selected, so changing one answer keeps the others and simply
            // dismissing the dialog leaves every decision as it was. The button
            // is only a way back into the question, never itself a change.
            changeButton.onclick    = (): void => {
                this.startLiveLinkRefresh(LiveLink, true);
            };

        }

        rowDiv.style.display = "";

    }

    //#endregion

    //#region The remembered origins on the settings screen

    private showSettingsMenu(): void
    {
        this.trustManagement.hide();
        this.settingsScreenDiv.scrollTop = 0;
        this.settingsMenuDiv.style.display           = "block";
        this.settingsTrustedOriginsDiv.style.display = "none";
    }

    private refreshTrustedOriginsList(): void
    {

        const store = this.loadTrustedOrigins();

        //#region The retention controls

        this.trustRetentionEnabledInput.checked = store.retentionMonths !== null;
        this.trustRetentionMonthsInput.disabled = store.retentionMonths === null;

        if (store.retentionMonths !== null)
            this.trustRetentionMonthsInput.value = store.retentionMonths.toString();

        //#endregion

        // Sorted by operator, then by age; entries without a label at the end.
        const entries = [ ...store.origins ].sort(
                            (entry1, entry2) => (entry1.label === "" ? 1 : 0) - (entry2.label === "" ? 1 : 0) ||
                                                entry1.label.localeCompare(entry2.label)                      ||
                                                entry1.since.localeCompare(entry2.since));

        this.trustedOriginsListDiv.innerText     = "";
        this.noTrustedOriginsDiv.style.display   = entries.length > 0 ? "none" : "block";

        for (const entry of entries)
        {

            const rowDiv          = createDiv(this.trustedOriginsListDiv, "trustedOrigin");

            const infosDiv        = createDiv(rowDiv, "infos");

            // The origin itself is stored hashed, so the row is named after the
            // operator whose document the user consented to. That label is text
            // from an outside document: assigned as text, never as markup.
            createDiv(infosDiv, "origin",
                      entry.label !== ""
                          ? entry.label
                          : this.chargy.GetLocalizedMessage("unknownOperatorLabel"));

            const detailsDiv      = createDiv(infosDiv, "details");

            const decisionDiv     = createDiv(detailsDiv, "decision");
            setIconContent(decisionDiv,
                           entry.decision === "allow" ? "fas fa-check-circle" : "fas fa-times-circle",
                           entry.decision === "allow"
                               ? this.chargy.GetLocalizedMessage("allowedLabel")
                               : this.chargy.GetLocalizedMessage("blockedLabel"));

            if (entry.since !== "")
                createDiv(detailsDiv, "since",
                          this.chargy.GetLocalizedMessage("sinceLabel") + " " +
                          new Date(entry.since).toLocaleDateString(this.UILanguage));

            const expiry = trustedOriginExpiry(entry, store.retentionMonths);

            if (expiry !== null)
                createDiv(detailsDiv, "expires",
                          this.chargy.GetLocalizedMessage("expiresLabel") + " " +
                          expiry.toLocaleDateString(this.UILanguage));

            const deleteButton      = rowDiv.appendChild(document.createElement('button'));
            deleteButton.type       = "button";
            deleteButton.className  = "delete";
            setIconContent(deleteButton, "fas fa-trash-alt");
            deleteButton.title      = this.chargy.GetLocalizedMessage("deleteLabel");
            deleteButton.setAttribute("aria-label", this.chargy.GetLocalizedMessage("deleteLabel"));
            deleteButton.onclick    = (): void => {

                // Salt and hash identify the entry; a plain origin to delete by
                // does not exist here, which is the point of the hashing. For
                // the same reason a session grant given under this origin
                // cannot be cleared from the settings - it ends with the
                // session either way.
                const stored   = this.loadTrustedOrigins();
                stored.origins = stored.origins.filter(candidate => candidate.hash !== entry.hash ||
                                                                    candidate.salt !== entry.salt);
                this.saveTrustedOrigins(stored);

                this.refreshTrustedOriginsList();

                // Revoking a decision has to reach an already-running poll: a
                // live link loaded before this deletion keeps polling with the
                // targets it captured then, including the origin just removed.
                // Stopping is enough - the settings screen has replaced the live
                // link view, so there is nothing to re-poll until a document is
                // shown again, which prepares afresh. Restarting here instead
                // would pop the trust dialog over the settings screen for the
                // very origin the user is removing.
                this.stopLiveLinkRefresh();

            };

        }

    }

    //#endregion

    private stopLiveLinkRefresh(): void
    {

        // Invalidate UI updates and cancel the transfer when the document or
        // trust decision changes. An older completion never re-arms a timer.
        this.liveLinkRefreshGeneration++;
        this.liveLinkRequestController?.abort();
        this.liveLinkRequestController = null;
        this.liveLinkRetry = null;
        this.liveLinkPolling = false;
        this.liveLinkNextAttemptAt = null;

        if (this.liveLinkRefreshTimer !== null)
        {
            clearTimeout(this.liveLinkRefreshTimer);
            this.liveLinkRefreshTimer = null;
        }

    }

    // The well-formed transports of a live link. liveTransports comes from a
    // document written elsewhere, so it may hold entries that are not
    // transports at all; every reader goes through here, so a broken transport
    // is simply dropped and the rest still work instead of the whole live link
    // failing over it.
    private liveLinkTransports(LiveLink: chargeTransparencyLiveLink.IChargeTransparencyLiveLink): Array<chargeTransparencyLiveLink.LiveTransports>
    {

        return Array.isArray(LiveLink.liveTransports)
                   ? LiveLink.liveTransports.filter(
                         (transport): transport is chargeTransparencyLiveLink.LiveTransports =>
                             chargeTransparencyLiveLink.isLiveTransport(transport)
                     )
                   : [];

    }

    // The URLs of a transport, in the order of their priority. A transport
    // states its endpoints in "urls" - a plain string, or one with a priority
    // and a weight - and nowhere else: a transport written against the
    // withdrawn singular "url" names no endpoint at all, so there is nothing
    // here to show and nothing to poll.
    private liveLinkTransportURLs(transport: chargeTransparencyLiveLink.LiveTransports): Array<string>
    {

        const urls        = new Array<string>();

        const sortedURLs  = [ ...(transport.urls ?? []) ].sort(
                                (url1, url2) => (typeof url1 === "string" ? 0 : url1.priority ?? 0) -
                                                (typeof url2 === "string" ? 0 : url2.priority ?? 0)
                            );

        for (const sortedURL of sortedURLs)
        {

            const url = typeof sortedURL === "string" ? sortedURL : sortedURL.url;

            if (url !== "")
                urls.push(url);

        }

        return urls;

    }

    // Asks each URL in turn until one answers with a live link. A document that
    // describes a different session is ignored, and so is one that is not newer
    // than what is on screen.
    private async reloadLiveLink(LiveLink:       chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                 targets:        Array<LiveLinkPollTarget>,
                                 customHeaders:  Array<ICustomHeader>,
                                 generation:     number,
                                 signal:         AbortSignal): Promise<LiveLinkPollResult>
    {

        const failures: LiveLinkPollFailure[] = [];
        for (const target of targets)
        {

            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                break;

            const requestURL = this.liveLinkRefreshURL(target.url, LiveLink);

            // Adding the timestamp must not move the URL out of the prefix or
            // origin it was allowed under.
            if (target.prefix !== undefined && !isWithinURLPrefixAfterQueryAppend(requestURL.href, target.prefix))
                continue;

            if (requestURL.origin !== target.url.origin)
                continue;

            const response = await requestLiveLink(requestURL, resolveRequestHeaders(customHeaders), target.maxPayloadBytes, signal);
            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                break;

            if (response.kind !== "received")
            {
                failures.push(response);
                continue;
            }

            this.liveLinkLastSuccessfulFetch = response.receivedAt;
            const reloaded = response.document;
            if (!chargeTransparencyLiveLink.IsAChargeTransparencyLiveLink(reloaded) ||
                reloaded["@id"] !== LiveLink["@id"])
            {
                failures.push({ kind: "document", origin: response.origin });
                continue;
            }

            if (!this.isNewerLiveLink(reloaded, LiveLink)){
                const state=this.livePOIStates.get(LiveLink);
                if(state!==undefined){
                    try{
                        const incoming=readLiveSessionDocument(response.text),current=readLiveSessionDocument(state.originals.at(-1)??'');
                        if(incoming.reference!==current.reference){
                            await observeRejectedLiveCandidate(new POITrustService(this.trustStore,bundledTrustedPublicKeys),state,response.text,signal);
                            failures.push({kind:'conversion',origin:response.origin,detail:this.chargy.GetLocalizedMessage('poiLiveRejected')});continue;
                        }
                    }catch{failures.push({kind:'conversion',origin:response.origin,detail:this.chargy.GetLocalizedMessage('poiLiveRejected')});continue;}
                }
                return { kind: "unchanged", origin: response.origin };
            }

            let detail: string | undefined;
            const previousResult = this.liveLinkPollResult;
            const previousUpdate = this.liveLinkLastAppliedUpdate;
            // The render starts a new generation. Carry these values through
            // it instead of allowing this older poll to update the new view.
            this.liveLinkPollResult = { kind: "updated", origin: response.origin };
            this.liveLinkLastAppliedUpdate = response.receivedAt;
            try
            {
                const accepted = await this.detectAndConvertContentFormat(response.text, {
                    prepareUI: false,
                    liveReload: true,
                    signal,
                    isCurrent: () => this.isLiveLinkRefreshCurrent(LiveLink, generation),
                    onError: error => { detail = this.getSessionCryptoResultText(error); }
                });
                if (accepted)
                    return { kind: "updated", origin: response.origin };
            }
            catch
            {
                // Conversion failures are distinct from successful transfers.
            }
            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                break;
            this.liveLinkPollResult = previousResult;
            this.liveLinkLastAppliedUpdate = previousUpdate;
            failures.push({ kind: "conversion", origin: response.origin, ...(detail !== undefined ? { detail } : {}) });
        }

        return { kind: "failed", failures };
    }

    // The request says which version the client already has, as
    // "lastUpdated=<timestamp>" next to whatever the URL already carries. A
    // server that keeps track of that can answer with less than the whole
    // document; one that does not care ignores the parameter.
    private liveLinkRefreshURL(url:       URL,
                               LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink): URL
    {

        const refreshURL  = new URL(url.href);
        const lastUpdated = chargyLib.asString(LiveLink["lastUpdated"]);

        if (lastUpdated !== undefined && lastUpdated !== "")
            refreshURL.searchParams.set("lastUpdated", lastUpdated);

        return refreshURL;

    }

    // "lastUpdated" is what a document says about its own recency, and it is
    // what decides here. A document that does not carry it cannot be told apart
    // from the one already loaded, so it is left alone.
    private isNewerLiveLink(reloaded:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                            current:   chargeTransparencyLiveLink.IChargeTransparencyLiveLink): boolean
    {

        const reloadedLastUpdated = chargyLib.asString(reloaded["lastUpdated"]);

        if (reloadedLastUpdated === undefined)
            return false;

        const currentLastUpdated  = chargyLib.asString(current["lastUpdated"]);

        if (currentLastUpdated === undefined)
            return true;

        return chargyLib.parseUTC(reloadedLastUpdated).valueOf() >
               chargyLib.parseUTC(currentLastUpdated). valueOf();

    }

    //#endregion

    private appendLiveLinkInfoRow(tableDiv:       HTMLDivElement,
                                  className:      string,
                                  iconClassName:  string,
                                  content:        string|HTMLElement): HTMLDivElement
    {

        const rowDiv         = tableDiv.appendChild(document.createElement('div'));
        rowDiv.className     = className;

        const iconDiv        = rowDiv.appendChild(document.createElement('div'));
        iconDiv.className    = "icon";
        setIconContent(iconDiv, iconClassName);

        const textDiv        = rowDiv.appendChild(document.createElement('div'));
        textDiv.className    = "text";

        if (typeof content === "string")
            textDiv.innerText = content;
        else
            textDiv.appendChild(content);

        return rowDiv;

    }

    // How many signatures a document carries, as a sentence rather than a number.
    private liveLinkSignatureCountText(count: number): string
    {

        return count === 1
                   ? this.chargy.GetLocalizedMessage("documentOneSignatureLabel")
                   : this.chargy.GetLocalizedMessageWithParameter("documentSignaturesLabel", count);

    }

    // The signatures over the whole document and what became of them.
    //
    // Says only what was actually established. A document nobody signed is not
    // the same as one whose signature does not match, and neither is the same as
    // a signature this application cannot judge because it does not know the
    // algorithm - so each gets its own wording, and the detail lines come from
    // ChargyCore, which knows which of the three it found.
    private appendLiveLinkSignatureRow(tableDiv:  HTMLDivElement,
                                       LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink): void
    {

        const verification   = LiveLink.signatureVerification;
        const signatureCount = Array.isArray(LiveLink.signatures) ? LiveLink.signatures.length : 0;

        // A document read by a ChargyCore that does not verify document
        // signatures carries no verdict. Counting the signatures is then still
        // honest; claiming anything about them would not be.
        if (verification === undefined)
        {

            if (signatureCount > 0)
                this.appendLiveLinkInfoRow(
                    tableDiv,
                    "signatureInfos",
                    "fas fa-file-signature",
                    this.liveLinkSignatureCountText(signatureCount)
                );

            return;

        }

        const contentDiv     = document.createElement('div');
        const statusDiv      = createDiv(contentDiv, "signatureStatus");

        const describe       = (state:      string,
                                iconClass:  string,
                                text:       string): void => {

            statusDiv.classList.add(state);

            const iconElement     = statusDiv.appendChild(document.createElement('i'));
            iconElement.className = iconClass;

            // As a text node, not as markup: none of this is meant to be read
            // as HTML, and part of it comes from a document written elsewhere.
            statusDiv.appendChild(document.createTextNode(" " + text));

        };

        const countAnd       = (message: string): string =>
                                   this.liveLinkSignatureCountText(signatureCount) + " · " + message;

        // The colour says how bad it is, the wording says what happened. Naming
        // the ratio is the only honest headline when some verified and some did
        // not, because neither "verified" nor "not verified" is then true of the
        // document as a whole.
        const state    = documentSignatureState(verification);

        const headline = verification.status === "unsigned"
                             ? this.chargy.GetLocalizedMessage("documentNotSignedLabel")
                             : verification.status === "allValid"
                                   ? countAnd(this.chargy.GetLocalizedMessage("documentSignaturesVerifiedLabel"))
                                   : verification.status === "someValid"
                                         ? countAnd(this.chargy.GetLocalizedMessageWithParameter(
                                                        "documentSignaturesPartiallyVerifiedLabel",
                                                        verification.validCount.toString() + "/" + signatureCount.toString()
                                                    ))
                                         : countAnd(this.chargy.GetLocalizedMessage("documentSignaturesNotVerifiedLabel"));

        describe(state,
                 state === "valid"   ? "fas fa-check-circle"
                 : state === "invalid" ? "fas fa-times-circle"
                 :                       "fas fa-exclamation-circle",
                 headline);

        // Why, in ChargyCore's words: that the signature does not match, that
        // the key is not in the document, that the algorithm is unknown.
        //
        // Several signatures failing the same way say one thing, not several,
        // so the same sentence is never printed twice - whatever the core that
        // produced the warnings did about it.
        const shown = new Set<string>();

        for (const warning of LiveLink.warnings ?? [])
        {

            const text = this.chargy.GetLocalizedText(warning.message);

            if (text != null && text !== "" && !shown.has(text))
            {

                shown.add(text);

                createDiv(contentDiv, "signatureWarning", text);

            }

        }

        this.appendLiveLinkInfoRow(
            tableDiv,
            "signatureInfos",
            "fas fa-file-signature",
            contentDiv
        );

    }

    // The one verdict over the whole live link, the counterpart of the badge a
    // charge transparency record carries: everything verified, something that
    // could not be judged, or something that demonstrably does not hold.
    //
    // Two independent things have to hold for green, and both are signatures:
    // the ones over the document - which make the transport URLs and the listed
    // keys the operator's - and the ones over every single meter value. The
    // worst of the two decides, because a verdict over the whole is only ever
    // as good as its weakest part.
    private liveLinkOverallState(LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                 MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null): LiveLinkOverallState
    {

        const states       = new Array<LiveLinkOverallState>();
        const verification = LiveLink.signatureVerification;

        //#region What the signatures over the document say

        if (verification !== undefined)
            states.push(documentSignatureState(verification));

        //#endregion

        //#region What the signatures over the meter values say

        const chargingSession = MeterValues?.chargingSessions?.[0];

        if (chargingSession != null)
        {

            const sessionState = meterValueSessionState(chargingSession.verificationResult?.status);

            if (sessionState === "valid")
                states.push(this.hasSessionWarnings(chargingSession) ? "warning" : "valid");

            else if (sessionState !== null)
                states.push(sessionState);

            // The session verdict is an aggregate; the badge claims something
            // about every single meter value, so every single one is looked at.
            for (const measurement of chargingSession.measurements ?? [])
                for (const measurementValue of measurement.values)
                    states.push(measurementValueState(measurementValue.result?.status));

        }

        //#endregion

        // Nothing to go on at all - no verification of the document, and no
        // meter values yet.
        return worstLiveLinkState(states);

    }

    // The badge in the top right corner of the live link, built exactly like
    // the one of a charge transparency record so that it reads the same.
    private appendLiveLinkVerificationStatus(liveLinkDiv:  HTMLDivElement,
                                             LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                             MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null): void
    {

        const statusDiv     = liveLinkDiv.appendChild(document.createElement('div'));
        statusDiv.className = "verificationStatus";

        const describe      = (iconClass: string, messageKey: string): void => {

            const iconElement     = statusDiv.appendChild(document.createElement('i'));
            iconElement.className = iconClass;

            statusDiv.appendChild(document.createTextNode(" " + this.chargy.GetLocalizedMessage(messageKey)));

        };

        switch (this.liveLinkOverallState(LiveLink, MeterValues))
        {

            case "valid":
                describe("fas fa-check-circle",       "liveLinkValidLabel");
                break;

            case "warning":
                statusDiv.classList.add("warning");
                describe("fas fa-exclamation-circle", "liveLinkWarningsLabel");
                break;

            case "invalid":
                describe("fas fa-times-circle",       "liveLinkInvalidLabel");
                break;

            case "unvalidated":
                describe("fas fa-question-circle",    "Unvalidated");
                break;

        }

    }

    private createLiveLinkTransportDiv(transport: chargeTransparencyLiveLink.LiveTransports): HTMLDivElement {

        const transportDiv = document.createElement('div');
        transportDiv.className = "liveLinkTransport";

        const transportTypeDiv = transportDiv.appendChild(document.createElement('div'));
        transportTypeDiv.className = "type";
        transportTypeDiv.innerText = transport.type;

        if (transport.urls)
        {
            for (const urlInfo of transport.urls)
            {
                const url       = typeof urlInfo === "string" ? urlInfo : urlInfo.url;
                const labelInfo = typeof urlInfo === "string"
                                      ? ""
                                      : [
                                            urlInfo.priority != null ? this.chargy.GetLocalizedMessage("priorityLabel") + " " + urlInfo.priority.toString() : "",
                                            urlInfo.weight   != null ? this.chargy.GetLocalizedMessage("weightLabel")   + " " + urlInfo.weight.  toString() : ""
                                        ].filter(value => value !== "").join(", ");

                // One element per endpoint: createSafeExternalLink() returns a
                // bare text node for non-http(s) schemes such as ws/wss, and
                // adjacent text nodes would otherwise merge into one line.
                const urlDiv = transportDiv.appendChild(document.createElement('div'));
                urlDiv.className = "url";
                urlDiv.appendChild(this.createLiveLinkAnchor(url, labelInfo !== "" ? url + " (" + labelInfo + ")" : url));
            }
        }

        if (transport.totp)
        {
            const totpDiv = transportDiv.appendChild(document.createElement('div'));
            totpDiv.className = "totp";
            totpDiv.innerText = transport.totp.timeStep != null
                                    ? "TOTP: " + transport.totp.timeStep.toString() + " s"
                                    : "TOTP";
        }

        return transportDiv;

    }

    private createLiveLinkAnchor(url: string,
                                 text: string): HTMLElement | Text {

        return createSafeExternalLink(text, url);

    }

    //#endregion

    //#region showChargeTransparencyRecord  (CTR)

    private showChargeTransparencyRecord(CTR: chargeTransparencyRecord.IChargeTransparencyRecord) : void
    {

        if (this.currentChargeTransparencyRecord !== CTR)
            this.measurementValuesViewMode           = "measurements";

        this.currentChargeTransparencyRecord         = CTR;
        this.currentChargeTransparencyLiveLink       = null;
        this.currentLiveLinkMeterValues              = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;
        this.currentGlobalError                      = null;
        let address: chargyInterfaces.IAddress | undefined;
        this.clearRenderedChargeData();

        //#region Prepare View

        this.inputDiv.style.flexDirection            = "column";
        this.aboutScreenDiv.style.display            = "none";
        this.settingsScreenDiv .style.display            = "none";
        this.imprintScreenDiv.style.display          = "none";
        this.chargingSessionScreenDiv.style.display  = "flex";
        this.chargingSessionScreenDiv.innerText      = "";
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display           = "flex";
        this.exportButtonDiv.style.display           = "flex";
        // Only where the input bytes were captured whole can a report be made of them.
        this.verificationReportButton.style.display  = this.capturedVerificationInputs !== null
                                                           ? "inline-block"
                                                           : "none";

        //#endregion


        //#region Show CTR infos

        const descriptionDiv      = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id         = "description";
        descriptionDiv.innerText  = this.chargy.GetLocalizedText(CTR.description) ?? this.chargy.GetLocalizedMessage("All charging sessions");

        const ctrBeginText        = CTR.begin != null ? chargyLib.formatLocalDate(CTR.begin, this.UILanguage) : null;
        const ctrEndText          = CTR.end   != null ? chargyLib.formatLocalDate(CTR.end,   this.UILanguage) : null;

        if (typeof(ctrBeginText) === "string") {
            const beginDiv = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            beginDiv.id        = "begin";
            beginDiv.className = "dates";
            beginDiv.textContent = (ctrBeginText == ctrEndText ? this.chargy.GetLocalizedMessage("on") : this.chargy.GetLocalizedMessage("from")) + " " + ctrBeginText;
        }

        if (typeof(ctrEndText) === "string" && ctrEndText != ctrBeginText) {
            const endDiv = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            endDiv.id          = "end";
            endDiv.className   = "dates";
            endDiv.textContent = this.chargy.GetLocalizedMessage("till") + " " + ctrEndText;
        }

        //#endregion

        //#region Show global contract infos

        // if (CTR.contract)
        // {
        // }

        //#endregion

        //#region Show all charging sessions...

        if (CTR.chargingSessions)
        {

            const chargingSessionsDiv  = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            chargingSessionsDiv.id   = "chargingSessions";

            for (const chargingSession of CTR.chargingSessions)
            {

                const chargingSessionDiv    = createDiv(chargingSessionsDiv, "chargingSession");
                makeKeyboardActivatable(chargingSessionDiv);
                chargingSession.ctr         = CTR;
                this.sessionElements.set(chargingSession, chargingSessionDiv);
                chargingSessionDiv.onclick  = (ev: MouseEvent): void => {

                    //#region Highlight the selected charging session...

                    const AllChargingSessionsDivs = document.getElementsByClassName("chargingSession");

                    for (const chargingSessionsDiv of AllChargingSessionsDivs)
                        chargingSessionsDiv.classList.remove("activated");

                    //(this as HTMLDivElement)?.classList.add("activated");
                    (ev.currentTarget as HTMLDivElement).classList.add("activated");

                    //#endregion

                    this.showChargingSessionDetails(chargingSession);

                };

                //#region Show session time infos

                try
                {

                    if (typeof(chargingSession.begin) === "string")
                    {

                        const dateDiv  = chargingSessionDiv.appendChild(document.createElement('div'));
                        dateDiv.className = "date";
                        let dateText = chargyLib.time2human(chargingSession.begin);

                        if (typeof(chargingSession.end) === "string")
                        {

                            const endUTC     = chargyLib.parseUTC(chargingSession.end);
                            const durationMs = endUTC.valueOf() - chargyLib.parseUTC(chargingSession.begin).valueOf();

                            dateText += " - " +
                                        (Math.floor(durationMs / 86_400_000) > 0 ? chargyLib.formatLocalWeekday(endUTC, this.UILanguage) + " " : "") +
                                        formatTimeOfDay(chargyLib.formatLocalTimeHMS(endUTC), this.UILanguage);

                        }

                        dateDiv.textContent = dateText;

                    }

                }
                catch (exception)
                { 
                    console.log("Could not show session time infos of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion

                const tableDiv              = chargingSessionDiv.appendChild(document.createElement('div'));
                      tableDiv.className    = "table";

                //#region Show energy infos

                try
                {

                    const productInfoDiv                   = tableDiv.appendChild(document.createElement('div'));
                    productInfoDiv.className             = "productInfos";

                    const productIconDiv                   = productInfoDiv.appendChild(document.createElement('div'));
                    productIconDiv.className             = "icon";
                    setIconContent(productIconDiv, "fas fa-chart-pie");

                    const productDiv                       = productInfoDiv.appendChild(document.createElement('div'));
                    productDiv.className                 = "text";
                    if (chargingSession.product != null)
                    {
                        productDiv.appendChild(document.createTextNode(chargingSession.product["@id"]));
                        productDiv.appendChild(document.createElement('br'));
                    }

                    if (chargingSession.begin !== undefined && chargingSession.end !== undefined)
                    {

                        productDiv.appendChild(document.createTextNode(
                            this.chargy.GetLocalizedMessage("chargingDurationLabel") + " " +
                            this.formatChargingDuration(
                                chargyLib.parseUTC(chargingSession.end).  valueOf() -
                                chargyLib.parseUTC(chargingSession.begin).valueOf()
                            )
                        ));


                        if (chargingSession.chargingProductRelevance?.time != undefined)
                        {
                            switch (chargingSession.chargingProductRelevance.time)
                            {

                                case "Unknown":
                                case "Ignored":
                                case "Important":
                                    break;

                                case "Informative":
                                    appendRelevanceBadge(productDiv, this.chargy.GetLocalizedMessage("informativeLabel"));
                                    break;

                                default:
                                    appendRelevanceBadge(productDiv, chargingSession.chargingProductRelevance.time);
                                    break;

                            }
                        }

                    }

                    if (chargingSession.measurements)
                    {
                        for (const measurement of chargingSession.measurements)
                        {
                            //<i class="far fa-chart-bar"></i>
                            if (measurement.values.length > 0)
                            {

                                if (measurement.phenomena && measurement.phenomena.length > 0)
                                {

                                    const phenomenon         = measurement.phenomena[0] as MeasurementPhenomenon;

                                    measurement.name         = phenomenon.name        ?? measurement.name;
                                    measurement.obis         = phenomenon.obis        ?? measurement.obis;
                                    measurement.unit         = phenomenon.unit        ?? measurement.unit;
                                    measurement.unitEncoded  = phenomenon.unitEncoded ?? measurement.unitEncoded;
                                    measurement.valueType    = phenomenon.valueType   ?? measurement.valueType;
                                    measurement.scale        = phenomenon.scale       ?? measurement.scale;

                                    // if (measurement.scale == undefined || measurement.scale == null)
                                    //     measurement.scale = 0;

                                }

                                const first  = measurement.values[0]?.value                           ?? new Decimal(0);
                                const last   = measurement.values[measurement.values.length-1]?.value ?? first;
                                let   amount = parseFloat(((last.minus(first)).times(Math.pow(10, measurement.scale))).toFixed(10));

                                switch (measurement.unit)
                                {

                                    case "kWh":
                                    case "KILO_WATT_HOURS":
                                        break;

                                    // "WATT_HOURS" or "Wh"
                                    default:
                                        amount = parseFloat((amount / 1000).toFixed(10));
                                        break;

                                }

                                productDiv.appendChild(document.createElement('br'));
                                productDiv.appendChild(document.createTextNode(
                                    this.localizedMeasurementName(measurement.name) + " " + amount.toString() + " kWh"
                                ));


                                if (chargingSession.chargingProductRelevance?.energy != undefined)
                                {
                                    switch (chargingSession.chargingProductRelevance.energy)
                                    {

                                        case "Unknown":
                                        case "Ignored":
                                        case "Important":
                                            break;

                                        case "Informative":
                                            appendRelevanceBadge(productDiv, this.chargy.GetLocalizedMessage("informativeLabel"));
                                            break;

                                        default:
                                            appendRelevanceBadge(productDiv, chargingSession.chargingProductRelevance.energy);
                                            break;

                                    }
                                }

                            }

                        }
                    }

                }
                catch (exception)
                { 
                    console.log("Could not show energy infos of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#region Show EV verification summary badge (CTR-EV)

                try
                {
                    const evResult = chargingSession.evVerificationResult ??
                                     verifySessionEVData(chargingSession, CTR);
                    if (evResult !== undefined)
                    {
                        const evBadgeContainer = createDiv(chargingSessionDiv, "evSummaryRow");
                        evBadgeContainer.appendChild(
                            renderEVSessionSummaryBadge(evResult, document, {
                                localize: (key: string): string => this.chargy.GetLocalizedMessage(key),
                                language: this.UILanguage
                            })
                        );
                    }
                }
                catch (exception)
                {
                    console.log("Could not show EV verification summary for session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion

                //#endregion

                //#region Show parking infos

                try
                {

                    if (chargingSession.parking && chargingSession.parking.length > 0)
                    {

                        const parkingInfoDiv                   = tableDiv.appendChild(document.createElement('div'));
                        parkingInfoDiv.className             = "parkingInfos";

                        const parkingIconDiv                   = parkingInfoDiv.appendChild(document.createElement('div'));
                        parkingIconDiv.className             = "icon";
                        setIconContent(parkingIconDiv, "fas fa-parking");

                        const parkingDiv                       = parkingInfoDiv.appendChild(document.createElement('div'));
                        parkingDiv.className                 = "text";

                        const lastParking = chargingSession.parking[chargingSession.parking.length-1];

                        if (lastParking?.end != null)
                        {

                            const parkingBegin = chargyLib.parseUTC(chargingSession.parking[0]?.begin ?? "-");
                            const parkingEnd   = chargyLib.parseUTC(lastParking.end);
                            const parkingDurationText =
                                this.chargy.GetLocalizedMessage("parkingDurationLabel") + " " +
                                formatDuration(parkingEnd.valueOf() - parkingBegin.valueOf(), this.UILanguage, "compact");

                            parkingDiv.appendChild(document.createTextNode(parkingDurationText));


                            if (chargingSession.chargingProductRelevance?.parking != undefined)
                            {
                                switch (chargingSession.chargingProductRelevance.parking)
                                {

                                    case "Unknown":
                                    case "Ignored":
                                    case "Important":
                                        break;

                                    case "Informative":
                                        appendRelevanceBadge(parkingDiv, this.chargy.GetLocalizedMessage("informativeLabel"));
                                        break;

                                    default:
                                        appendRelevanceBadge(parkingDiv, chargingSession.chargingProductRelevance.parking);
                                        break;

                                }
                            }

                        }

                    }

                }
                catch (exception)
                { 
                    console.log("Could not show parking infos of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion

                //#region Show authorization start/stop information

                try
                {

                    if (chargingSession.authorizationStart != null)
                    {

                        const authorizationStartDiv            = tableDiv.appendChild(document.createElement('div'));
                            authorizationStartDiv.className  = "authorizationStart";

                        const authorizationStartIconDiv                   = authorizationStartDiv.appendChild(document.createElement('div'));
                        authorizationStartIconDiv.className             = "icon";
                        switch (chargingSession.authorizationStart.type)
                        {

                            case "cryptoKey":
                                setIconContent(authorizationStartIconDiv, "fas fa-key");
                                break;

                            case "eMAId":
                            case "EVCOId":
                                setIconContent(authorizationStartIconDiv, "fas fa-mobile-alt");
                                break;

                            default:
                                setIconContent(authorizationStartIconDiv, "fas fa-id-card");
                                break;

                        }

                        const authorizationStartIdDiv                     = authorizationStartDiv.appendChild(document.createElement('div'));
                        authorizationStartIdDiv.className                 = "id";
                        authorizationStartIdDiv.textContent               = chargingSession.authorizationStart["@id"];

                    }


                    if (chargingSession.authorizationStop != null)
                    {

                        const authorizationStopDiv            = tableDiv.appendChild(document.createElement('div'));
                            authorizationStopDiv.className  = "authorizationStop";

                        const authorizationStopIconDiv                   = authorizationStopDiv.appendChild(document.createElement('div'));
                        authorizationStopIconDiv.className             = "icon";
                        switch (chargingSession.authorizationStop.type)
                        {

                            case "cryptoKey":
                                setIconContent(authorizationStopIconDiv, "fas fa-key");
                                break;

                            case "eMAId":
                            case "EVCOId":
                                setIconContent(authorizationStopIconDiv, "fas fa-mobile-alt");
                                break;

                            default:
                                setIconContent(authorizationStopIconDiv, "fas fa-id-card");
                                break;

                        }

                        const authorizationStopIdDiv                     = authorizationStopDiv.appendChild(document.createElement('div'));
                        authorizationStopIdDiv.className               = "id";
                        authorizationStopIdDiv.textContent             = chargingSession.authorizationStop["@id"];

                    }                        

                } catch (exception)
                {
                    console.log("Could not show authorization start/stop infos of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion

                //#region Show charging station infos...

                try
                {

                    if ((chargingSession.EVSEId ?? "") !== ""            || chargingSession.EVSE            ||
                        (chargingSession.chargingStationId ?? "") !== "" || chargingSession.chargingStation ||
                        (chargingSession.chargingPoolId ?? "") !== ""    || chargingSession.chargingPool)

                         //chargingSession.EVSEId            != "DE*GEF*EVSE*CHARGY*1" &&
                         //chargingSession.chargingStationId != "DE*GEF*STATION*CHARGY*1")

                    {

                        const chargingStationInfoDiv            = tableDiv.appendChild(document.createElement('div'));
                        chargingStationInfoDiv.className      = "chargingStationInfos";

                        const chargingStationIconDiv            = chargingStationInfoDiv.appendChild(document.createElement('div'));
                        chargingStationIconDiv.className      = "icon";
                        setIconContent(chargingStationIconDiv, "fas fa-charging-station");

                        const chargingStationDiv                = chargingStationInfoDiv.appendChild(document.createElement('div'));
                        chargingStationDiv.classList.add("text");

                        if ((chargingSession.EVSEId ?? "") !== "" || chargingSession.EVSE) {

                            // if (chargingSession.EVSE == null || typeof chargingSession.EVSE !== 'object')
                            //     chargingSession.EVSE = this.chargy.GetEVSE(chargingSession.EVSEId);
                            if (!chargingSession.EVSE &&
                                chargingSession.EVSEId != null)
                            {
                                const evse = this.chargy.GetEVSE(chargingSession.EVSEId);
                                if (evse)
                                    chargingSession.EVSE = evse;
                            }

                            chargingStationDiv.classList.add("EVSE");
                            chargingStationDiv.replaceChildren();
                            if (chargingSession.EVSE?.description != null)
                            {
                                chargingStationDiv.appendChild(document.createTextNode(this.chargy.GetLocalizedText(chargingSession.EVSE.description) ?? "-"));
                                chargingStationDiv.appendChild(document.createElement('br'));
                            }
                            chargingStationDiv.appendChild(document.createTextNode(chargingSession.EVSEId ?? chargingSession.EVSE?.["@id"] ?? ""));

                            if (chargingSession.EVSE)
                            {

                                chargingSession.chargingStation   = chargingSession.EVSE.chargingStation;
                                chargingSession.chargingStationId = chargingSession.EVSE.chargingStationId;

                                if (chargingSession.EVSE.chargingStation)
                                {
                                    chargingSession.chargingPool      = chargingSession.EVSE.chargingStation.chargingPool;
                                    chargingSession.chargingPoolId    = chargingSession.EVSE.chargingStation.chargingPoolId;
                                    address                           = chargingSession.EVSE.chargingStation.address;
                                }

                            }

                        }

                        else if ((chargingSession.chargingStationId ?? "") !== "" || chargingSession.chargingStation) {

                            // if (chargingSession.chargingStation == null || chargingSession.chargingStation == undefined || typeof chargingSession.chargingStation !== 'object')
                            //     chargingSession.chargingStation = this.chargy.GetChargingStation(chargingSession.chargingStationId ?? "");
                            if (!chargingSession.chargingStation)
                            {
                                const station = this.chargy.GetChargingStation(chargingSession.chargingStationId ?? "");
                                if (station)
                                    chargingSession.chargingStation = station;
                            }

                            if (chargingSession.chargingStation)
                            {

                                chargingStationDiv.classList.add("chargingStation");
                                chargingStationDiv.replaceChildren();
                                if (chargingSession.chargingStation.description != null)
                                {
                                    chargingStationDiv.appendChild(document.createTextNode(this.chargy.GetLocalizedText(chargingSession.chargingStation.description) ?? "-"));
                                    chargingStationDiv.appendChild(document.createElement('br'));
                                }
                                chargingStationDiv.appendChild(document.createTextNode(chargingSession.chargingStationId ?? chargingSession.chargingStation["@id"]));

                                chargingSession.chargingPool      = chargingSession.chargingStation.chargingPool;
                                chargingSession.chargingPoolId    = chargingSession.chargingStation.chargingPoolId;

                            }
                            else
                                chargingStationDiv.remove();

                        }

                        else if ((chargingSession.chargingPoolId ?? "") !== "" || chargingSession.chargingPool) {

                            // if (chargingSession.chargingPool == null || chargingSession.chargingPool == undefined || typeof chargingSession.chargingPool !== 'object')
                            //     chargingSession.chargingPool = this.chargy.GetChargingPool(chargingSession.chargingPoolId ?? "");
                            if (!chargingSession.chargingPool)
                            {
                                const pool = this.chargy.GetChargingPool(chargingSession.chargingPoolId ?? "");
                                if (pool)
                                    chargingSession.chargingPool = pool;
                            }

                            if (chargingSession.chargingPool)
                            {

                                chargingStationDiv.classList.add("chargingPool");
                                chargingStationDiv.replaceChildren();
                                if (chargingSession.chargingPool.description != null)
                                {
                                    chargingStationDiv.appendChild(document.createTextNode(this.chargy.GetLocalizedText(chargingSession.chargingPool.description) ?? "-"));
                                    chargingStationDiv.appendChild(document.createElement('br'));
                                }
                                chargingStationDiv.appendChild(document.createTextNode(chargingSession.chargingPoolId ?? chargingSession.chargingPool["@id"]));

                            }
                            else
                                chargingStationDiv.remove();

                        }

                    }

                } catch (exception)
                {
                    console.log("Could not show charging station infos of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion

                //#region Show location infos...

                try
                {

                    if (chargingSession.chargingStation?.address != null)
                        address = chargingSession.chargingStation.address;

                    else if (chargingSession.chargingPool?.address != null)
                        address = chargingSession.chargingPool.address;

                    if (address != null)
                    {

                        const locationInfoDiv        = tableDiv.appendChild(document.createElement('div'));
                        locationInfoDiv.className  = "locationInfos";

                        const locationIconDiv        = locationInfoDiv.appendChild(document.createElement('div'));
                        locationIconDiv.className  = "icon";
                        setIconContent(locationIconDiv, "fas fa-map-marker-alt");

                        const locationDiv            = locationInfoDiv.appendChild(document.createElement('div'));
                        locationDiv.classList.add("text");
                        locationDiv.textContent    =   (address.street      != null ? " " + address.street        : "") +
                                                       (address.houseNumber != null ? " " + address.houseNumber   : "") +

                                                       (address.postalCode  != null || address.city != null ? "," : "") +
                                                       (address.postalCode  != null ? " " + address.postalCode    : "") +
                                                       (address.city        != null ? " " + address.city : "");

                    }

                } catch (exception)
                {
                    console.log("Could not show location infos of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion

                //#region Show total costs...

                try
                {

                    if (chargingSession.totalCosts != null)
                    {

                        const costsInfoDiv        = tableDiv.appendChild(document.createElement('div'));
                        costsInfoDiv.className  = "costsInfos";

                        const costsIconDiv        = costsInfoDiv.appendChild(document.createElement('div'));
                        costsIconDiv.className  = "icon";
                        setIconContent(costsIconDiv, "fa-solid fa-euro-sign");

                        const textDiv             = costsInfoDiv.appendChild(document.createElement('div'));
                        textDiv.classList.add("text");

                        const costsDiv            = textDiv.appendChild(document.createElement('div'));
                        costsDiv.classList.add("costs");

                        if (chargingSession.totalCosts.total != 0)
                        {

                            const totalCostsDiv      = costsDiv.appendChild(document.createElement('div'));
                            totalCostsDiv.classList.add("totalCosts");

                            const totalCostsCost     = totalCostsDiv.appendChild(document.createElement('div'));
                            totalCostsCost.classList.add("totalCost");
                            totalCostsCost.textContent     = chargingSession.totalCosts.total.toString();

                            const totalCostsCurrency = totalCostsDiv.appendChild(document.createElement('div'));
                            totalCostsCurrency.classList.add("totalCostCurrency");
                            totalCostsCurrency.textContent = chargingSession.totalCosts.currency;

                        }

                    }

                } catch (exception)
                {
                    console.log("Could not show costs of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion


                //#region Add marker to map

                // First clear the map...
                for (const marker of this.markers)
                    this.map.removeLayer(marker);
                this.markers.length = 0;

                const markerLeaflet = leaflet as MarkerLeaflet;

                const redMarker     = markerLeaflet.AwesomeMarkers?.icon({
                    prefix:               'fa',
                    icon:                 'exclamation',
                    markerColor:          'red',
                    iconColor:            '#ecc8c3'
                });

                const orangeMarker  = markerLeaflet.AwesomeMarkers?.icon({
                    prefix:               'fa',
                    icon:                 this.isWarningSession(chargingSession) ? 'exclamation' : 'question',
                    markerColor:          'orange',
                    iconColor:            '#ae6a0a'
                });

                const greenMarker   = markerLeaflet.AwesomeMarkers?.icon({
                    prefix:               'fa',
                    icon:                 'charging-station',
                    //markerColor:          'green',
                    //iconColor:            '#c2ec8e'
                    markerColor:          'cadetblue',
                    iconColor:            '#c1e9e0'
                });

                let markerIcon      = redMarker;

                if (chargingSession.verificationResult)
                {
                    switch (chargingSession.verificationResult.status) {

                        case chargyInterfaces.SessionVerificationResult.UnknownSessionFormat:
                        case chargyInterfaces.SessionVerificationResult.InplausibleMeasurement:
                            markerIcon = orangeMarker;
                            break;

                        case chargyInterfaces.SessionVerificationResult.PublicKeyNotFound:
                        case chargyInterfaces.SessionVerificationResult.InvalidPublicKey:
                        case chargyInterfaces.SessionVerificationResult.InvalidSignature:
                            markerIcon = redMarker;
                            break;

                        case chargyInterfaces.SessionVerificationResult.ValidSignature:
                            markerIcon = greenMarker;
                            break;

                        default:
                            break;

                    }
                }

             //   if (markerIcon == null)
             //       markerIcon = L.divIcon({className: 'my-div-icon', html: "here"});

                let geoLocation = null;

                if (chargingSession.chargingPool?.geoLocation != null)
                {
                    geoLocation = chargingSession.chargingPool.geoLocation;
                }

                if (chargingSession.chargingStation?.geoLocation != null)
                {
                    geoLocation = chargingSession.chargingStation.geoLocation;
                }

                if (geoLocation     != null &&
                    geoLocation.lat != 0    &&
                    geoLocation.lng != 0 )
                {

                    const marker = markerIcon == null
                                       ? leaflet.marker([geoLocation.lat, geoLocation.lng]).addTo(this.map)
                                       : leaflet.marker([geoLocation.lat, geoLocation.lng], { icon: markerIcon }).addTo(this.map);

                    this.markers.push(marker);

                    if (this.minlat > geoLocation.lat)
                        this.minlat = geoLocation.lat;

                    if (this.maxlat < geoLocation.lat)
                        this.maxlat = geoLocation.lat;

                    if (this.minlng > geoLocation.lng)
                        this.minlng = geoLocation.lng;

                    if (this.maxlng < geoLocation.lng)
                        this.maxlng = geoLocation.lng;

                    if (chargingSession.verificationResult)
                    {
                        switch (chargingSession.verificationResult.status)
                        {

                            case chargyInterfaces.SessionVerificationResult.Unvalidated:
                                marker.bindPopup(createTextPopup(this.chargy.GetLocalizedMessage("Unvalidated")));
                                break;

                            case chargyInterfaces.SessionVerificationResult.UnknownSessionFormat:
                                marker.bindPopup(createTextPopup(this.chargy.GetLocalizedMessage("UnknownOrInvalidChargingSessionFormat")));
                                break;

                            case chargyInterfaces.SessionVerificationResult.InplausibleMeasurement:
                                marker.bindPopup(createTextPopup(this.chargy.GetLocalizedMessage("sessionValidationWarningsLabel")));
                                break;

                            case chargyInterfaces.SessionVerificationResult.PublicKeyNotFound:
                                marker.bindPopup(createTextPopup(this.chargy.GetLocalizedMessage("Public key not found")));
                                break;

                            case chargyInterfaces.SessionVerificationResult.InvalidPublicKey:
                                marker.bindPopup(createTextPopup(this.chargy.GetLocalizedMessage("Invalid public key")));
                                break;

                            case chargyInterfaces.SessionVerificationResult.InvalidSignature:
                                marker.bindPopup(createTextPopup(this.chargy.GetLocalizedMessage("Invalid signature")));
                                break;

                            case chargyInterfaces.SessionVerificationResult.ValidSignature:
                                marker.bindPopup(createTextPopup(this.chargy.GetLocalizedMessage("ValidChargingSession")));
                                break;

                            default:
                                marker.bindPopup(createTextPopup(this.getSessionCryptoResultText(chargingSession.verificationResult)));
                                break;

                        }
                    }

                }

                //#endregion

                //#region Show verification status

                const verificationStatusDiv = chargingSessionDiv.appendChild(document.createElement('div'));
                verificationStatusDiv.className = "verificationStatus";

                if (chargingSession.verificationResult)
                {
                    switch (chargingSession.verificationResult.status)
                    {

                        case chargyInterfaces.SessionVerificationResult.Unvalidated:
                            setIconContent(verificationStatusDiv, "fas fa-question-circle", this.chargy.GetLocalizedMessage("Unvalidated"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.UnknownCTRFormat:
                            setIconContent(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Unknown charge transparency data format!"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.NoChargeTransparencyRecordsFound:
                            setIconContent(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("No charge transparency records found!"));
                            break;


                        case chargyInterfaces.SessionVerificationResult.UnknownSessionFormat:
                            setIconContent(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("InvalidChargingSession"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.InplausibleMeasurement:
                            verificationStatusDiv.classList.add("warning");
                            setIconContent(verificationStatusDiv, "fas fa-exclamation-circle", this.chargy.GetLocalizedMessage("sessionValidationWarningsLabel"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.PublicKeyNotFound:
                            setIconContent(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Public key not found"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.InvalidPublicKey:
                        case chargyInterfaces.SessionVerificationResult.InvalidSignature:
                            setIconContent(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("InvalidChargingSession"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.ValidSignature:
                            if (this.hasSessionWarnings(chargingSession)) {
                                verificationStatusDiv.classList.add("warning");
                                setIconContent(verificationStatusDiv, "fas fa-exclamation-circle", this.chargy.GetLocalizedMessage("sessionValidationWarningsLabel"));
                            }
                            else
                                setIconContent(verificationStatusDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("ValidChargingSession"));
                            break;

                        default:
                            setIconContent(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("InvalidChargingSession"));
                            break;

                    }
                }

                //#endregion

            }

            // If there is at least one charging session show its details at once...
            const firstChargingSession = CTR.chargingSessions[0];
            if (firstChargingSession !== undefined)
                this.sessionElements.get(firstChargingSession)?.click();

            if (this.minlat ==  1000 &&
                this.maxlat == -1000 &&
                this.minlng ==  1000 &&
                this.maxlng == -1000)
            {
                this.map.setView([0, 0], 1);
            }
            else
                this.map.fitBounds([[this.minlat, this.minlng], [this.maxlat, this.maxlng]],
                                   { padding: [40, 40] });

        }

        //#endregion


        //#region Show invalid data sets

        if (CTR.invalidDataSets && CTR.invalidDataSets.length > 0)
        {

            this.invalidDataSetsScreenDiv.style.display  = "flex";
            this.hideVerificationReport();

            const headlineDiv       = this.invalidDataSetsScreenDiv.appendChild(document.createElement('div'));
            headlineDiv.id          = "description";
            headlineDiv.textContent = this.chargy.GetLocalizedMessage("invalidDataSets");

            const invalidDataSetsDiv  = this.invalidDataSetsScreenDiv.appendChild(document.createElement('div'));
            invalidDataSetsDiv.id   = "invalidDataSets";

            for (const invalidDataSet of CTR.invalidDataSets)
            {

                const result = invalidDataSet.result;

                if (chargeTransparencyRecord.IsASessionCryptoResult(result))
                {

                    const invalidDataSetDiv = createDiv(invalidDataSetsDiv, "invalidDataSet");

                    const filenameDiv = createDiv(invalidDataSetDiv, "row");
                    createDiv(filenameDiv, "key",   this.chargy.GetLocalizedMessage("fileNameLabel"));
                    createDiv(filenameDiv, "value", invalidDataSet.name);

                    const resultDiv = createDiv(invalidDataSetDiv, "row");
                    createDiv(resultDiv,   "key",   this.chargy.GetLocalizedMessage("errorLabel"));
                    const valueDiv  = createDiv(resultDiv, "value");

                    if (result.message)
                        valueDiv.textContent  = this.chargy.GetLocalizedText(result.message) ?? "";

                    else
                        switch (result.status)
                        {

                            case chargyInterfaces.SessionVerificationResult.InvalidSessionFormat:
                                valueDiv.textContent  = this.chargy.GetLocalizedMessage("invalidTransparencyFormat");
                                break;

                            default:
                                valueDiv.textContent  = result.status;

                        }

                }

            }

        }

        //#endregion

    }

    //#endregion

    //#region Charging progress chart helpers

    private clearChargingSessionCharts(): void
    {

        for (const chart of this.chargingSessionCharts)
            chart.destroy();

        this.chargingSessionCharts.length = 0;

    }

    // The readings in the order the meter took them, each one only once.
    //
    // Documents overlap: the classic OCMF transaction document repeats the
    // start reading next to the end reading, an OCMF file may carry the same
    // document twice, and some meters send every reading again and again -
    // KEBA sends 190 of them where 17 readings were taken. Sorted by timestamp
    // those repetitions come to lie next to each other, and a reading that
    // repeats the one before it, same instant and same value, is not a new
    // reading: it gets no row of its own, no bar and no interval.
    //
    // The measurement itself is left alone. Its values are the attestations,
    // and a reading attested twice was attested twice - only the presentation
    // shows it once. Two readings that share a timestamp but differ in value
    // are both kept, and readings sharing a timestamp keep their relative
    // order, which matters for meters whose clock was never set and that stamp
    // every reading with the same instant.
    private distinctValuesInTimeOrder(measurementValues: Array<chargeTransparencyRecord.IMeasurementValue>)
        : Array<chargeTransparencyRecord.IMeasurementValue>
    {

        const inTimeOrder    = measurementValues.
                                   map(measurementValue => ({
                                       measurementValue,
                                       timestamp:  chargyLib.parseUTC(measurementValue.timestamp).valueOf()
                                   })).
                                   sort((entry1, entry2) => entry1.timestamp - entry2.timestamp);

        const distinctValues = new Array<chargeTransparencyRecord.IMeasurementValue>();

        let   previousTimestamp:  number  | undefined;
        let   previousValue:      Decimal | undefined;

        for (const entry of inTimeOrder)
        {

            if (previousTimestamp === entry.timestamp &&
                previousValue?.equals(entry.measurementValue.value) === true)
            {
                continue;
            }

            distinctValues.push(entry.measurementValue);

            previousTimestamp = entry.timestamp;
            previousValue     = entry.measurementValue.value;

        }

        return distinctValues;

    }

    private getMeasurementValueInKWh(measurement:       chargeTransparencyRecord.IMeasurement,
                                     measurementValue:  chargeTransparencyRecord.IMeasurementValue): Decimal
    {

        const value = measurementValue.value.times(Math.pow(10, measurement.scale));

        switch (measurement.unit)
        {

            case "kWh":
            case "KILO_WATT_HOURS":
                return value;

            default:
                return value.div(1000);

        }

    }

    private formatChargingDuration(milliseconds: number): string
    {
        return formatDuration(milliseconds, this.UILanguage, "long");
    }

    /**
     * Human-readable measurement name in the UI language. Core's
     * measurementName2human() only knows the German name for ENERGY_TOTAL,
     * which also reaches some records (e.g. ChargePoint) as that literal.
     */
    private localizedMeasurementName(name: string): string
    {
        const human = chargyLib.measurementName2human(name);
        return name === "ENERGY_TOTAL" || human === "Bezogene Energiemenge"
                   ? this.chargy.GetLocalizedMessage("energyTotalLabel")
                   : human;
    }

    private formatChargingProgressTimestamp(timestamp: number): string
    {

        return chargyLib.formatLocalTimeHMS(new Date(timestamp));

    }

    private isValidMeasurementValueSignature(measurementValue: chargeTransparencyRecord.IMeasurementValue): boolean
    {

        switch (measurementValue.result?.status)
        {

            case chargyInterfaces.VerificationResult.ValidSignature:
            case chargyInterfaces.VerificationResult.ValidStartValue:
            case chargyInterfaces.VerificationResult.ValidIntermediateValue:
            case chargyInterfaces.VerificationResult.ValidStopValue:
                return true;

            default:
                return false;

        }

    }

    private getMeasurementValueSignatureStatusText(measurementValue: chargeTransparencyRecord.IMeasurementValue): string
    {

        if (measurementValue.result == null)
            return this.chargy.GetLocalizedMessage("Invalid signature");

        switch (measurementValue.result.status)
        {

            case chargyInterfaces.VerificationResult.ValidationError:

                if      (measurementValue.errors                    &&
                         measurementValue.errors.length         > 0 &&
                         measurementValue.errors[0]            != null)
                    return this.chargy.GetLocalizedText(measurementValue.errors[0].message) ?? this.chargy.GetLocalizedMessage("GeneralError");

                else if (measurementValue.result.errors             &&
                         measurementValue.result.errors.length  > 0 &&
                         measurementValue.result.errors[0]     != null)
                    return this.chargy.GetLocalizedText(measurementValue.result.errors[0].message) ?? this.chargy.GetLocalizedMessage("GeneralError");

                return this.chargy.GetLocalizedMessage("GeneralError");

            case chargyInterfaces.VerificationResult.UnknownCTRFormat:
                return this.chargy.GetLocalizedMessage("Unknown charge transparency data format!");

            case chargyInterfaces.VerificationResult.EnergyMeterNotFound:
                return this.chargy.GetLocalizedMessage("Energy meter not found");

            case chargyInterfaces.VerificationResult.PublicKeyNotFound:
                return this.chargy.GetLocalizedMessage("Public key not found");

            case chargyInterfaces.VerificationResult.InvalidPublicKey:
                return this.chargy.GetLocalizedMessage("Invalid public key");

            case chargyInterfaces.VerificationResult.InvalidSignature:
                return this.chargy.GetLocalizedMessage("Invalid signature");

            case chargyInterfaces.VerificationResult.InvalidStartValue:
                return this.chargy.GetLocalizedMessage("Invalid start value");

            case chargyInterfaces.VerificationResult.InvalidIntermediateValue:
                return this.chargy.GetLocalizedMessage("Invalid intermediate value");

            case chargyInterfaces.VerificationResult.InvalidStopValue:
                return this.chargy.GetLocalizedMessage("Invalid stop value");

            case chargyInterfaces.VerificationResult.NoOperation:
                return this.chargy.GetLocalizedMessage("Meter value");

            case chargyInterfaces.VerificationResult.StartValue:
                return this.chargy.GetLocalizedMessage("Start value");

            case chargyInterfaces.VerificationResult.IntermediateValue:
                return this.chargy.GetLocalizedMessage("Intermediate value");

            case chargyInterfaces.VerificationResult.StopValue:
                return this.chargy.GetLocalizedMessage("End value");

            case chargyInterfaces.VerificationResult.ValidSignature:
                return this.chargy.GetLocalizedMessage("Valid signature");

            case chargyInterfaces.VerificationResult.ValidStartValue:
                return this.chargy.GetLocalizedMessage("Valid start value");

            case chargyInterfaces.VerificationResult.ValidIntermediateValue:
                return this.chargy.GetLocalizedMessage("Valid intermediate value");

            case chargyInterfaces.VerificationResult.ValidStopValue:
                return this.chargy.GetLocalizedMessage("Valid stop value");

            default:
                return this.chargy.GetLocalizedMessage("Invalid signature");

        }

    }

    private getChargingProgressChartData(measurement:  chargeTransparencyRecord.IMeasurement,
                                         mode:         ChargingProgressChartMode): ChargingProgressChartData | null
    {

        const measurementValues = this.distinctValuesInTimeOrder(measurement.values);

        if (measurementValues.length <= 2)
            return null;

        const points: ChargingProgressChartPoint[] = [];
        const tickTimestamps: number[] = [];
        const tickStatuses: ChargingProgressTickStatus[] = [];
        let   previousValue: Decimal | null = null;
        let   previousTimestamp: number | null = null;

        for (const measurementValue of measurementValues)
        {

            const currentValue     = this.getMeasurementValueInKWh(measurement, measurementValue);
            const currentTimestamp = chargyLib.parseUTC(measurementValue.timestamp).valueOf();

            // A measurement value that does not advance the clock cannot describe an
            // interval. The classic OCMF transaction document repeats the start reading
            // next to the end reading, so a session assembled from separate documents
            // carries that reading a second time and out of order. Charting it would
            // draw one bar running backwards and a second one spanning the whole
            // session. Such a value is skipped and the last one still stands.
            if (previousTimestamp !== null && currentTimestamp <= previousTimestamp)
                continue;

            tickTimestamps.push(currentTimestamp);
            tickStatuses.push({
                timestamp:        currentTimestamp,
                isValidSignature: this.isValidMeasurementValueSignature(measurementValue)
            });

            if (previousValue     !== null &&
                previousTimestamp !== null)
            {
                const chargedEnergy = currentValue.minus(previousValue);
                const elapsedHours  = (currentTimestamp - previousTimestamp) / 3600000;
                const chartValue    = mode === "power" && elapsedHours > 0
                                          ? chargedEnergy.div(elapsedHours)
                                          : chargedEnergy;

                points.push({
                    x:                   previousTimestamp + (currentTimestamp - previousTimestamp) / 2,
                    y:                   parseFloat(chartValue.toFixed(3)),
                    start:               previousTimestamp,
                    end:                 currentTimestamp,
                    intervalLabel:       this.formatChargingProgressTimestamp(previousTimestamp) + " - " +
                                         this.formatChargingProgressTimestamp(currentTimestamp),
                    isValidSignature:    this.isValidMeasurementValueSignature(measurementValue),
                    signatureStatusText: this.getMeasurementValueSignatureStatusText(measurementValue)
                });
            }

            previousValue     = currentValue;
            previousTimestamp = currentTimestamp;

        }

        if (points.length === 0)
            return null;

        return mode === "power"
            ? {
                  points,
                  tickTimestamps,
                  tickStatuses,
                  unit:         "KW",
                  datasetLabel: this.chargy.GetLocalizedMessage("chargingProgressPowerDatasetLabel"),
                  yAxisLabel:   this.chargy.GetLocalizedMessage("chargingProgressPowerYAxisLabel")
              }
            : {
                  points,
                  tickTimestamps,
                  tickStatuses,
                  unit:         "kWh",
                  datasetLabel: this.chargy.GetLocalizedMessage("chargingProgressEnergyDatasetLabel"),
                  yAxisLabel:   this.chargy.GetLocalizedMessage("chargingProgressEnergyYAxisLabel")
              };

    }

    private createChargingProgressChart(chartFrame:   HTMLDivElement,
                                        measurement:  chargeTransparencyRecord.IMeasurement,
                                        mode:         ChargingProgressChartMode): ChargingProgressChart | null
    {

        const chartData = this.getChargingProgressChartData(measurement, mode);

        if (!chartData)
            return null;

        const canvas                  = chartFrame.appendChild(document.createElement('canvas'));
        const unit                    = chartData.unit;
        const lastTickIndex           = chartData.tickTimestamps.length - 1;
        const lastTickTimestamp       = chartData.tickTimestamps[lastTickIndex];
        if (lastTickTimestamp === undefined)
            return null;
        const previousTickTimestamp   = chartData.tickTimestamps[lastTickIndex - 1] ?? lastTickTimestamp;
        const rightAxisPadding        = Math.max(1, lastTickTimestamp - previousTickTimestamp) * 0.35;
        const intervalBarPlugin: Plugin<'bar'> = {
            id: "chargingProgressIntervalBars",
            afterBuildTicks: (_chart, args): void => {

                if (args.scale.id === "x")
                    args.scale.ticks = chartData.tickTimestamps.map(timestamp => ({ value: timestamp }));

            },
            beforeDatasetsDraw: (chart): void => {

                const xScale = chart.scales["x"];
                const meta   = chart.getDatasetMeta(0);

                if (xScale == null)
                    return;

                meta.data.forEach((element, index) => {

                    const point = chartData.points[index];

                    if (point == null)
                        return;

                    const startX = xScale.getPixelForValue(point.start);
                    const endX   = xScale.getPixelForValue(point.end);
                    const bar    = element as unknown as { x: number; width: number };

                    bar.x     = startX + (endX - startX) / 2;
                    bar.width = Math.max(1, Math.abs(endX - startX));

                });

            },
            afterDraw: (chart): void => {

                const xScale = chart.scales["x"];

                if (xScale == null)
                    return;

                const ctx        = chart.ctx;
                const radius     = 6;
                const tickCenterY = chart.chartArea.bottom + 18;

                ctx.save();
                ctx.font         = "11px sans-serif";
                ctx.textBaseline = "middle";

                for (const tickStatus of chartData.tickStatuses)
                {

                    const tickLabel   = this.formatChargingProgressTimestamp(tickStatus.timestamp);
                    const tickX       = xScale.getPixelForValue(tickStatus.timestamp);
                    const textWidth   = ctx.measureText(tickLabel).width;
                    const iconCenterX = Math.min(
                                            chart.width - radius - 2,
                                            tickX + textWidth / 2 + radius + 5
                                        );

                    ctx.beginPath();
                    ctx.fillStyle = tickStatus.isValidSignature
                                        ? "#5aad31"
                                        : "#d94841";
                    ctx.arc(iconCenterX, tickCenterY, radius, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = "#ffffff";
                    ctx.lineWidth   = 1.7;
                    ctx.lineCap     = "round";
                    ctx.lineJoin    = "round";
                    ctx.beginPath();

                    if (tickStatus.isValidSignature)
                    {
                        ctx.moveTo(iconCenterX - 3.2, tickCenterY - 0.2);
                        ctx.lineTo(iconCenterX - 1.0, tickCenterY + 2.3);
                        ctx.lineTo(iconCenterX + 3.4, tickCenterY - 3.0);
                    }
                    else
                    {
                        ctx.moveTo(iconCenterX - 2.6, tickCenterY - 2.6);
                        ctx.lineTo(iconCenterX + 2.6, tickCenterY + 2.6);
                        ctx.moveTo(iconCenterX + 2.6, tickCenterY - 2.6);
                        ctx.lineTo(iconCenterX - 2.6, tickCenterY + 2.6);
                    }

                    ctx.stroke();
                    ctx.font = "11px sans-serif";

                }

                ctx.restore();

            }
        };

        const chart = new Chart(canvas, {
            type: 'bar',
            data: {
                datasets: [{
                    label:           chartData.datasetLabel,
                    data:            chartData.points as unknown as number[],
                    backgroundColor: "rgba(48, 126, 181, 0.72)",
                    borderColor:     "rgba(44, 74, 96, 0.95)",
                    borderWidth:     1,
                    borderRadius:    0,
                    borderSkipped:   false,
                    categoryPercentage: 1,
                    barPercentage:      1
                }]
            },
            options: {
                responsive:          true,
                maintainAspectRatio: false,
                layout: {
                    padding: {
                        right: 18
                    }
                },
                parsing: {
                    xAxisKey: "x",
                    yAxisKey: "y"
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        displayColors: false,
                        callbacks: {
                            title: (context: Array<TooltipItem<'bar'>>): string => {
                                const raw = context[0]?.raw as ChargingProgressChartPoint | undefined;
                                return raw?.intervalLabel ?? "";
                            },
                            label: (context: TooltipItem<'bar'>): string[] => {
                                const value = typeof context.parsed.y === "number"
                                    ? context.parsed.y
                                    : Number(context.raw);
                                const raw = context.raw as ChargingProgressChartPoint | undefined;
                                const valueText = mode === "power"
                                    ? "Ø " + value.toString() + " " + unit
                                    : (value >= 0 ? "+" : "") + value.toString() + " " + unit;

                                return [
                                    valueText,
                                    (raw?.isValidSignature === true ? "✅ " : "❌ ") +
                                    (raw?.signatureStatusText ?? this.chargy.GetLocalizedMessage("Invalid signature"))
                                ];
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        type: "linear",
                        min:  chartData.tickTimestamps[0],
                        max:  lastTickTimestamp + rightAxisPadding,
                        offset: false,
                        grid: {
                            offset: false
                        },
                        ticks: {
                            callback: (value): string => {
                                const timestamp = typeof value === "number"
                                    ? value
                                    : parseFloat(value);
                                return Number.isFinite(timestamp)
                                    ? this.formatChargingProgressTimestamp(timestamp)
                                    : value.toString();
                            }
                        },
                        title: {
                            display: true,
                            text:    this.chargy.GetLocalizedMessage("Timestamp")
                        }
                    },
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text:    chartData.yAxisLabel + " (" + unit + ")"
                        }
                    }
                }
            },
            plugins: [
                intervalBarPlugin
            ]
        });

        this.chargingSessionCharts.push(chart);
        return chart;

    }

    private createMeasurementValuesViewLinks(viewLinksDiv:          HTMLDivElement,
                                             measurementRowsDiv:    HTMLDivElement,
                                             chartDiv:              HTMLDivElement,
                                             chartFrame:            HTMLDivElement,
                                             measurement:           chargeTransparencyRecord.IMeasurement): void
    {

        let   chart: ChargingProgressChart | null = null;

        const showRows = (): void => {
            this.measurementValuesViewMode = "measurements";
            measurementRowsDiv.style.display = "";
            chartDiv.style.display           = "none";
            setActive(measurementsButton);
        };

        const showChart = (mode: ChargingProgressChartMode, button: HTMLButtonElement): void => {

            this.measurementValuesViewMode   = mode;
            measurementRowsDiv.style.display = "none";
            chartDiv.style.display           = "block";

            if (chart !== null) {
                chart.destroy();

                const chartIndex = this.chargingSessionCharts.indexOf(chart);
                if (chartIndex >= 0)
                    this.chargingSessionCharts.splice(chartIndex, 1);

                chartFrame.replaceChildren();
            }

            chart = this.createChargingProgressChart(chartFrame, measurement, mode);
            setActive(button);

        };

        const setActive = (activeButton: HTMLButtonElement): void => {
            for (const button of [ measurementsButton, energyButton, powerButton ]) {
                button.classList.toggle("activated", button === activeButton);
                button.disabled = button === activeButton;
            }
        };

        const measurementsButton       = viewLinksDiv.appendChild(document.createElement('button'));
        measurementsButton.type        = "button";
        measurementsButton.className   = "viewLink";
        measurementsButton.textContent = this.chargy.GetLocalizedMessage("Meter Values");

        const energyButton             = viewLinksDiv.appendChild(document.createElement('button'));
        energyButton.type              = "button";
        energyButton.className         = "viewLink";
        energyButton.textContent       = this.chargy.GetLocalizedMessage("chargingProgressEnergyLinkLabel");

        const powerButton              = viewLinksDiv.appendChild(document.createElement('button'));
        powerButton.type               = "button";
        powerButton.className          = "viewLink";
        powerButton.textContent        = this.chargy.GetLocalizedMessage("chargingProgressPowerLinkLabel");

        measurementsButton.onclick = showRows;
        energyButton.onclick       = (): void => { showChart("energy", energyButton); };
        powerButton.onclick        = (): void => { showChart("power",  powerButton); };

        chartDiv.style.display = "none";

        switch (this.measurementValuesViewMode)
        {

            case "energy":
                showChart("energy", energyButton);
                break;

            case "power":
                showChart("power", powerButton);
                break;

            default:
                showRows();
                break;

        }

    }

    //#endregion

    private hasSessionPOIContext(owner: object): boolean {
        return (this.sessionPOISources.get(owner)?.length ?? 0) > 0 || this.livePOIStates.get(owner) !== undefined;
    }

    private mountSessionPOI(parent: HTMLElement, owner: object, evseId: string | undefined, sessionId: string, count: number,
        sourceSession?: chargeTransparencyRecord.IChargingSession): void {
        this.sessionPOIPanel?.dispose(); this.sessionPOIPanel = null;
        const sources   = this.sessionPOISources.get(owner) ?? [];
        const liveState = this.livePOIStates.get(owner);
        if (sources.length === 0 && liveState === undefined)
            return;
        if (evseId === undefined) {
            const invalid = sources.find(item => item.error !== undefined);
            if (invalid !== undefined)
                throw new Error(invalid.error);
            const root = parent.appendChild(document.createElement('section'));
            root.className = 'sessionPOI';
            root.appendChild(document.createElement('p')).textContent = this.chargy.GetLocalizedMessage('poiSessionNoEVSE');
            return;
        }
        const evidence = evidenceForSession(sources, evseId, sessionId, count);
        if (evidence === undefined && liveState === undefined)
            return;
        const root = parent.appendChild(document.createElement('section'));
        root.className = 'sessionPOI';
        let priceDocument:SessionPriceDocument|undefined=evidence?.priceEvidence===undefined?undefined:{
            text:evidence.priceEvidence,origin:evidence.priceSource?.origin??'embedded',sourceURL:evidence.priceSource?.sourceURL??'input:session',receivedAt:evidence.priceSource?.receivedAt??new Date().toISOString()
        };
        let stationForPrices:JSONValue|undefined=evidence?.document===undefined?undefined:parseJSON(evidence.document.text);
        if(stationForPrices===undefined&&evidence?.historicalEvidence!==undefined)stationForPrices=parseHistoricalMeterEvidence(parseJSON(evidence.historicalEvidence)).versions[0]?.proof;
        const checkHistory = async (policyId: string, signal: AbortSignal): Promise<{
            readonly evidence: Awaited<ReturnType<POITrustService['verifyHistoricalMeterEvidence']>>['evidence'];
            readonly readings: Awaited<ReturnType<typeof verifyHistoricalOCMFSession>>;
            readonly context: Awaited<ReturnType<POITrustService['resolveHistorical']>>;
        }> => {
            if (sourceSession === undefined || evidence?.historicalEvidence === undefined) throw new Error('Original session and historical evidence required');
            const service = new POITrustService(this.trustStore,bundledTrustedPublicKeys);
            const material = ocmfSessionMaterial(sourceSession);
            const times = (sourceSession.measurements ?? []).flatMap(measurement => measurement.values.map(value => Date.parse(value.timestamp)));
            const checked = await service.verifyHistoricalMeterEvidence(policyId,parseJSON(evidence.historicalEvidence),{
                evseId,meterSerialNumber:material.meterSerialNumber,measurementTimes:times,keyFormat:'spki-der'
            },signal);
            signal.throwIfAborted();
            const readings = await verifyHistoricalOCMFSession(this.chargy,sourceSession,checked.evidence.bindings,{signal});
            const current = await service.resolveHistorical(policyId); signal.throwIfAborted();
            if (current.keyStatementDigest !== checked.context.keyStatementDigest || current.evaluatedAt > checked.context.validUntil ||
                JSON.stringify(current.authorizedHolders) !== JSON.stringify(checked.context.authorizedHolders) || current.requiredConsensus !== checked.context.requiredConsensus)
                throw new Error('Historical authorization changed or expired during verification');
            return { ...checked,readings };
        };
        const checkPrices=async(policyId:string,signal:AbortSignal,supplied?:SessionPriceDocument):Promise<SessionPriceCheck&{readonly context:Awaited<ReturnType<POITrustService['resolveHistorical']>>}>=>{
            if(sourceSession===undefined)throw new Error('Original session required for price binding');
            const document=supplied??priceDocument;if(document===undefined)throw new Error('No original price evidence supplied');
            const service=new POITrustService(this.trustStore,bundledTrustedPublicKeys),subject=await readOCMFSessionPriceContext(this.chargy,sourceSession);
            const parsed=parseSessionPriceEvidence(parseJSON(document.text));
            const checkedMeter=await service.verifyHistoricalMeterEvidence(policyId,{
                '@context':HISTORICAL_METER_EVIDENCE_CONTEXT,EVSEId:evseId,versions:[{chargingStationProof:parsed.proof}]
            },{evseId,meterSerialNumber:subject.meterSerialNumber,measurementTimes:[subject.chargingStarted],keyFormat:'spki-der'},signal);
            const binding=checkedMeter.evidence.bindings[0];if(binding===undefined)throw new Error('No start-meter key association');
            signal.throwIfAborted();const start=await verifyOCMFPriceStart(this.chargy,sourceSession,subject,binding,{signal});
            signal.throwIfAborted();
            const related=evidence?.historicalEvidence===undefined?[]:parseHistoricalMeterEvidence(parseJSON(evidence.historicalEvidence)).versions.flatMap(version=>version.checkpoints);
            const checked=await service.verifySessionPriceEvidence(policyId,parseJSON(document.text),subject,related,signal);
            if(!checkedMeter.consistency.accepted&&checked.consistency.accepted)throw new POIHistoryError(checkedMeter.consistency);
            const current=await service.resolveHistorical(policyId);signal.throwIfAborted();
            if(current.keyStatementDigest!==checkedMeter.context.keyStatementDigest||current.evaluatedAt>checkedMeter.context.validUntil||
                JSON.stringify(current.authorizedHolders)!==JSON.stringify(checkedMeter.context.authorizedHolders)||current.requiredConsensus!==checkedMeter.context.requiredConsensus||
                current.evaluatedAt>checked.context.validUntil||current.requiredConsensus!==checked.context.requiredConsensus||current.keyStatementDigest!==checked.context.keyStatementDigest||JSON.stringify(current.authorizedHolders)!==JSON.stringify(checked.context.authorizedHolders))throw new Error('Price authorization changed during verification');
            const rates=compareOCMFPriceRates(subject,checked.price.selected?.rates);
            await service.assertPublicationPolicy(checked.publicationPolicyRevision);signal.throwIfAborted();
            return {...checked,start,rates,document};
        };
        const saveEvidence=async(policyId:string,signal:AbortSignal):Promise<void>=>{
            if(evidence?.historicalEvidence!==undefined)await checkHistory(policyId,signal);
            if(priceDocument!==undefined)await checkPrices(policyId,signal);
            const checked=await new POITrustService(this.trustStore,bundledTrustedPublicKeys).resolveHistorical(policyId);
            if(this.currentChargeTransparencyRecord!==owner&&this.currentChargeTransparencyLiveLink!==owner)throw new Error('The session changed before archiving');
            const snapshot=await this.trustStore.trustSnapshot(policyId);signal.throwIfAborted();
            const policySnapshot=JSON.stringify({purpose:'audit-only; never restored as authorization',checkedAt:checked.evaluatedAt,
                anchorQRCode:checked.evidence.anchorQRCode,keyStatement:checked.evidence.keyStatement,trustedKeys:snapshot.record?.trustedKeys,deletedBundledKeys:[...snapshot.deleted],
                inputEvidence:evidence?.historicalSource,priceEvidenceSource:priceDocument===undefined?undefined:{origin:priceDocument.origin,sourceURL:priceDocument.sourceURL,receivedAt:priceDocument.receivedAt},
                timeBasis:'signed-measurement-timestamps',independentTime:'not-proven'});
            const exported=JSON.parse(this.getChargeTransparencyRecordExportJSON(this.currentChargeTransparencyLiveLink===owner?this.currentLiveLinkMeterValues??undefined:undefined,owner)) as Record<string,unknown>,poi=exported['poiEvidence'];
            if(poi===null||typeof poi!=='object')throw new Error('Original POI evidence required for archive');
            (poi as Record<string,unknown>)['archiveAudit']=policySnapshot;
            await new SessionEvidenceStore().save({anchorPolicyId:policyId,evseId,sessionId,document:JSON.stringify(exported,null,4),policySnapshot},signal);
        };
        const panel = new SessionPOIPanel(root, this.trustStore, bundledTrustedPublicKeys, evseId, evidence,
            key => this.chargy.GetLocalizedMessage(key), this.UILanguage, transportAllowances,
            bootstrap => { this.showQRCodeScannerTrustAnchor({ anchor: bootstrap.anchor, text: bootstrap.anchor.toQRCode() }, bootstrap.document,evidence?.historicalEvidence !== undefined||evidence?.priceEvidence!==undefined); }, {
                check: async (proof, signal): Promise<SessionMeterKeyCheck> => {
                    stationForPrices=parseJSON(proof.document.text);
                    const service = new POITrustService(this.trustStore, bundledTrustedPublicKeys);
                    const declared = proof.station.evses.find(item => item['@id'] === evseId)?.['energyMeter'];
                    const serial = sourceSession === undefined
                        ? isObject(declared) && typeof declared['serialNumber'] === 'string'
                            ? declared['serialNumber'] : undefined
                        : ocmfSessionMaterial(sourceSession).meterSerialNumber;
                    if (serial === undefined) throw new Error('The proof provides no unambiguous EVSE meter serial number');
                    const { binding,context:authorized } = await service.verifyMeterKey(proof.context.anchorPolicyId, parseJSON(proof.document.text), {
                        evseId, meterSerialNumber: serial, keyFormat: 'spki-der'
                    },signal);
                    signal.throwIfAborted();
                    const result = sourceSession === undefined ? undefined
                        : await verifyOCMFSessionWithMeterKey(this.chargy, sourceSession, binding, { signal });
                    signal.throwIfAborted();
                    // A key check is not an authorization lease: withdrawal during crypto work must take effect too.
                    const current = await service.resolve(proof.context.anchorPolicyId);
                    if (current.keyStatementDigest !== binding.evidence.keyStatementDigest || current.evaluatedAt > binding.evidence.validUntil ||
                        JSON.stringify(current.authorizedHolders) !== JSON.stringify(authorized.authorizedHolders) || current.requiredConsensus !== authorized.requiredConsensus)
                        throw new Error('The meter-key authorization changed or expired while readings were being checked');
                    signal.throwIfAborted();
                    if(this.currentChargeTransparencyLiveLink===owner){
                        const existing=this.livePOIStates.get(owner),raw=this.liveOriginalInputs.get(owner);
                        if(existing!==undefined){existing.evidence=existing.evidence.map(item=>({...item,document:proof.document}));this.sessionPOISources.set(owner,existing.evidence);}
                        else if(raw!==undefined){
                            const prepared=prepareLivePOIState(raw,[{evseId,document:proof.document}]);prepared.policyId=proof.context.anchorPolicyId;
                            this.livePOIStates.set(owner,prepared);this.sessionPOISources.set(owner,prepared.evidence);
                        }
                    }
                    return { binding, ...(result === undefined ? {} : { result }) };
                },
                showReading: (value): void => { this.showMeasurementCryptoDetails(value); }
            }, evidence?.historicalEvidence === undefined || sourceSession === undefined ? undefined : {
                check: checkHistory,
                showReading: (value): void => { this.showMeasurementCryptoDetails(value); },
                save:saveEvidence
            },sourceSession===undefined&&liveState===undefined?undefined:{
                waitingForStart:sourceSession===undefined,
                get hasEvidence():boolean{return priceDocument!==undefined;},
                check:checkPrices,
                loadPublication:async(policyId,signal):Promise<SessionPriceCheck>=>{
                    const original=await checkPrices(policyId,signal),policy=await new POIWitnessTrustStore().snapshot();
                    const selected=original.price.selected;if(selected===undefined||original.price.publication!=='valid')throw new Error('An included selected price is required');
                    const result=await loadPricePublicationReceipts(original.document,policy,{roamingNetworkId:original.context.roamingNetworkId,evseId,digest:selected.digest,...pricePublicationOfferHashes(PriceStatement.parse(selected.statement),selected.tariff),checkpointIds:original.price.checkpointIds},
                        async document=>{
                            const checked=await checkPrices(policyId,signal,document);
                            if(checked.price.publicationBeforeStart!=='witnessed-before-signed-start')throw new Error('The received receipts do not meet the locally authorized pre-start witness quorum');
                            return checked;
                        },{signal,allowances:transportAllowances});
                    if((await new POIWitnessTrustStore().snapshot()).revision!==policy.revision)throw new Error('Witness policy changed during retrieval');signal.throwIfAborted();
                    priceDocument=result.document;
                    const existing=this.sessionPOISources.get(owner)??[],base=existing.find(item=>item.evseId===evseId&&item.sessionId===sessionId)??evidence??{evseId,sessionId};
                    this.sessionPOISources.set(owner,replaceSessionPOIEvidence(existing,{...base,priceEvidence:result.document.text,priceSource:{origin:result.document.origin,sourceURL:result.document.sourceURL,receivedAt:result.document.receivedAt}},sessionId,count));
                    if(liveState!==undefined)liveState.evidence=this.sessionPOISources.get(owner)??[];
                    return result;
                },
                load:async(policyId,signal):Promise<SessionPriceCheck>=>{
                    const current=await new POITrustService(this.trustStore,bundledTrustedPublicKeys).resolveHistorical(policyId);
                    const result=await loadSessionPriceEvidence(TrustAnchor.parse(current.evidence.anchorQRCode).urls,evseId,stationForPrices??null,async document=>{
                        const checked=await checkPrices(policyId,signal,document);
                        if(checked.price.signatures!=='valid'||checked.price.selected===undefined)throw new Error(checked.price.diagnostics.join('; '));
                        return checked;
                    },{signal,allowances:transportAllowances});
                    signal.throwIfAborted();
                    priceDocument=result.document;
                    const updated:SessionPOIEvidence={...(evidence??{evseId,sessionId}),priceEvidence:result.document.text,
                        priceSource:{origin:result.document.origin,sourceURL:result.document.sourceURL,receivedAt:result.document.receivedAt},
                        ...(evidence?.bootstrap===undefined?{bootstrap:{anchor:TrustAnchor.parse(result.context.evidence.anchorQRCode),document:result.context.evidence.keyStatement}}:{})};
                    const existing=this.sessionPOISources.get(owner)??[];
                    this.sessionPOISources.set(owner,replaceSessionPOIEvidence(existing,updated,sessionId,count));
                    if(liveState!==undefined){liveState.evidence=this.sessionPOISources.get(owner)??[];if(result.price.applicability==='bound'&&result.start.signaturesValid&&result.rates.status==='rates-match'&&result.price.publication!=='invalid')liveState.pricePinned=true;}
                    return result;
                },
                ...(evidence?.historicalEvidence===undefined?{save:saveEvidence}:{})

            },liveState===undefined?undefined:{
                get policyId():string{return liveState.policyId;},get priceChanged():boolean{return liveState.priceChanged;},
                selected:(id:string):void=>{
                    if(liveState.policyId!==id)this.liveLinkRequestController?.abort();
                    liveState.policyId=id;
                },
                check:async(_id,signal):Promise<LivePOICheck>=>{
                    const checked=await checkLivePOISession(this.chargy,new POITrustService(this.trustStore,bundledTrustedPublicKeys),liveState,sourceSession,signal);
                    if(checked.stage==='complete'&&this.currentChargeTransparencyLiveLink===owner){this.stopLiveLinkRefresh();this.renderLiveLinkPollStatus();}
                    return checked;
                }
            });
        this.sessionPOIPanel = panel;
        void panel.mount();
    }

    private showSessionPOIError(parent: HTMLElement, error: unknown): void {
        const root = parent.appendChild(document.createElement('section'));
        root.className = 'sessionPOI'; root.setAttribute('role', 'alert');
        root.appendChild(document.createElement('p')).textContent = this.chargy.GetLocalizedMessage('poiSessionAssociationFailed');
        const details = root.appendChild(document.createElement('details'));
        details.appendChild(document.createElement('summary')).textContent = this.chargy.GetLocalizedMessage('poiDiagnostics');
        details.appendChild(document.createElement('pre')).textContent = error instanceof Error ? error.message : String(error);
    }

    private mountEVSessionPanel(
        parent:          HTMLElement,
        chargingSession: chargeTransparencyRecord.IChargingSession
    ): void {
        this.evSessionPanel?.clear();
        this.evSessionPanel = null;

        const enclosing = chargingSession.ctr ?? this.currentChargeTransparencyRecord;
        const evResult  = chargingSession.evVerificationResult ??
                          (enclosing !== null
                               ? verifySessionEVData(chargingSession, enclosing)
                               : undefined);

        if (evResult === undefined)
            return;

        const root  = parent.appendChild(document.createElement("section"));
        const panel = new EVSessionPanel(root, {
            localize: (key: string): string => this.chargy.GetLocalizedMessage(key),
            language: this.UILanguage
        });
        panel.render(chargingSession, evResult);
        this.evSessionPanel = panel;
    }

    //#region showChargingSessionDetails    (chargingSession)

    private showChargingSessionDetails(chargingSession: chargeTransparencyRecord.IChargingSession) : void
    {

        try
        {

            this.clearChargingSessionCharts();
            this.sessionPOIPanel?.dispose(); this.sessionPOIPanel = null;
            this.evSessionPanel?.clear();    this.evSessionPanel  = null;
            this.detailedInfosDiv.replaceChildren();
            try {
                const owner = this.currentChargeTransparencyLiveLink ?? this.currentChargeTransparencyRecord;
                if (owner !== null && this.hasSessionPOIContext(owner))
                    this.mountSessionPOI(this.detailedInfosDiv, owner, sessionEVSEId(chargingSession), chargyLib.asString(this.currentChargeTransparencyLiveLink?.['@id'])??chargingSession['@id'],
                        this.currentChargeTransparencyLiveLink === null ? this.currentChargeTransparencyRecord?.chargingSessions?.length ?? 0 : 1, chargingSession);
            }
            catch (error) { this.showSessionPOIError(this.detailedInfosDiv, error); }

            try {
                this.mountEVSessionPanel(this.detailedInfosDiv, chargingSession);
            }
            catch (error) {
                console.log("Could not render EV session panel: " + String(error));
            }

            if (chargingSession.measurements)
            {
                for (const measurement of chargingSession.measurements)
                {

                    measurement.chargingSession         = chargingSession;

                    const detailedInfosHeadlineDiv      = this.detailedInfosDiv.appendChild(document.createElement('div'));
                    detailedInfosHeadlineDiv.className  = "headline";
                    detailedInfosHeadlineDiv.textContent = this.chargy.GetLocalizedMessage("Charging Session Information");

                    //#region Show Charging Station Infos

                    const chargingStation = measurement.chargingSession.chargingStation;
                    const chargingStationManufacturer = namedDeviceValue(chargingStation?.manufacturer);
                    const chargingStationModel        = namedDeviceValue(chargingStation?.model);
                    const chargingStationSerialNumber = chargingStation?.hardware?.serialNumber;
                    const chargingStationFirmware     = chargingStation?.firmware?.version;

                    if (chargingStation != null &&
                       (chargingStation["@id"] !== "DE*GEF*STATION*CHARGY*1" ||
                        (chargingStationManufacturer ?? "") !== "" ||
                        (chargingStationModel ?? "") !== "" ||
                        (chargingStationSerialNumber ?? "") !== "" ||
                        (chargingStationFirmware ?? "") !== "" ||
                        chargingStation.legalCompliance))
                    {

                        const chargingStationInfosDiv  = createDiv(this.detailedInfosDiv,  "chargingStationInfos");
                                                         createDiv(chargingStationInfosDiv,  "headline2",
                                                                   this.chargy.GetLocalizedMessage("Charging Station"));

                        if (chargingStation["@id"] &&
                            chargingStation["@id"].length > 0 &&
                            chargingStation["@id"] !== "DE*GEF*STATION*CHARGY*1")
                        {
                            createDiv2(chargingStationInfosDiv, "chargingStationId",
                                       this.chargy.GetLocalizedMessage("Identification"),
                                       chargingStation["@id"]);
                        }

                        if (chargingStationManufacturer != null &&
                            chargingStationManufacturer.length > 0)
                        {
                            createDiv2(chargingStationInfosDiv, "manufacturer",
                                       this.chargy.GetLocalizedMessage("Manufacturer"),
                                       chargingStationManufacturer);
                        }

                        if (chargingStationModel != null &&
                            chargingStationModel.length > 0)
                        {
                            createDiv2(chargingStationInfosDiv, "model",
                                       this.chargy.GetLocalizedMessage("Model"),
                                       chargingStationModel);
                        }

                        if (chargingStationSerialNumber != null &&
                            chargingStationSerialNumber.length > 0)
                        {
                            createDiv2(chargingStationInfosDiv, "serialNumber",
                                       this.chargy.GetLocalizedMessage("Serial Number"),
                                       chargingStationSerialNumber);
                        }

                        if (chargingStationFirmware != null &&
                            chargingStationFirmware.length > 0)
                        {
                            createDiv2(chargingStationInfosDiv, "firmwareVersion",
                                       this.chargy.GetLocalizedMessage("Firmware Version"),
                                       chargingStationFirmware);
                        }

                        if (chargingStation.legalCompliance?.freeText != null &&
                            chargingStation.legalCompliance.freeText.length > 0)
                        {
                            createDiv2(chargingStationInfosDiv, "legalCompliance",
                                       this.chargy.GetLocalizedMessage("Legal Compliance"),
                                       chargingStation.legalCompliance.freeText);
                        }

                        if (chargingStation.legalCompliance?.conformity &&
                            chargingStation.legalCompliance.conformity.length > 0 &&
                            chargingStation.legalCompliance.conformity[0]?.freeText != null &&
                            chargingStation.legalCompliance.conformity[0].freeText.length > 0)
                        {
                            createDiv2(chargingStationInfosDiv, "conformity",
                                       this.chargy.GetLocalizedMessage("Conformity"),
                                       chargingStation.legalCompliance.conformity[0].freeText);
                        }

                        if (chargingStation.legalCompliance?.calibration &&
                            chargingStation.legalCompliance.calibration.length > 0 &&
                            chargingStation.legalCompliance.calibration[0]?.freeText != null &&
                            chargingStation.legalCompliance.calibration[0].freeText.length > 0)
                        {
                            createDiv2(chargingStationInfosDiv, "calibration",
                                       this.chargy.GetLocalizedMessage("Calibration"),
                                       chargingStation.legalCompliance.calibration[0].freeText);
                        }

                    }

                    //#endregion

                    //#region Show Energy Meter Infos...

                    //#region Show Energy Meter details...

                    const energyMeterInfosDiv = createDiv(this.detailedInfosDiv, "energyMeterInfos");
                                                createDiv(energyMeterInfosDiv, "headline2",
                                                          this.chargy.GetLocalizedMessage("Energy Meter"));

                    const meter = this.chargy.GetMeter(measurement.energyMeterId);
                    if (meter != null)
                    {
                        const meterManufacturer = namedDeviceValue(meter.manufacturer);
                        const meterModel        = namedDeviceValue(meter.model);
                        const meterHardware     = meter.hardware?.revision;
                        const meterFirmware     = meter.firmware?.version;

                            createDiv2(energyMeterInfosDiv, "meterId",
                                       this.chargy.GetLocalizedMessage("Serial Number"),
                                       measurement.energyMeterId);

                        if (meterManufacturer != null && meterManufacturer.length > 0)
                            createDiv2(energyMeterInfosDiv, "meterManufacturer",
                                       this.chargy.GetLocalizedMessage("Manufacturer"),
                                       createSafeExternalLink(meterManufacturer, meter.manufacturer?.contact?.web));

                        if (meterModel != null && meterModel.length > 0)
                            createDiv2(energyMeterInfosDiv, "meterModel",
                                       this.chargy.GetLocalizedMessage("Model"),
                                       createSafeExternalLink(meterModel, meter.model?.url));

                        if (meterHardware != null && meterHardware.length > 0)
                            createDiv2(energyMeterInfosDiv, "meterHardwareVersion",
                                       this.chargy.GetLocalizedMessage("Hardware Version"),
                                       meterHardware);

                        if (meterFirmware != null && meterFirmware.length > 0)
                            createDiv2(energyMeterInfosDiv, "meterFirmwareVersion",
                                       this.chargy.GetLocalizedMessage("Firmware Version"),
                                       meterFirmware);

                    }

                    //#endregion

                    //#region ...or just show the Energy Meter Identification

                    else
                        createDiv2(energyMeterInfosDiv, "meterId",
                                   this.chargy.GetLocalizedMessage("Meter serial number"),
                                   measurement.energyMeterId);

                    //#endregion

                    //#region Show measurement infos

                    createDiv2(energyMeterInfosDiv, "measurement",
                               this.chargy.GetLocalizedMessage("Measurement"),
                               (measurement.phenomena?.[0] as MeasurementPhenomenon | undefined)?.name ?? measurement.name);

                    createDiv2(energyMeterInfosDiv, "OBIS",
                               this.chargy.GetLocalizedMessage("OBIS code"),
                               (measurement.phenomena?.[0] as MeasurementPhenomenon | undefined)?.obis ?? measurement.obis);

                    //#endregion

                    //#endregion

                    //#region Show charging tariffs...

                    if (chargingSession.chargingTariffs && chargingSession.chargingTariffs.length > 0)
                    {

                        // Should we also test whether the charging periods are valid?

                        const tariffInfosDiv = createDiv(this.detailedInfosDiv,  "chargingTariffsInfos");
                                               createDiv(tariffInfosDiv,  "headline2",
                                                         this.chargy.GetLocalizedMessage("Charging Tariffs"));

                        const tariffTableDiv       = tariffInfosDiv.appendChild(document.createElement('div'));
                        tariffTableDiv.classList.add("tariffsTable");

                        for (const tariff of chargingSession.chargingTariffs)
                        {

                            if (showChargingTariff(tariffTableDiv,
                                                  tariff,
                                                  this.UILanguage,
                                                  key => this.chargy.GetLocalizedMessage(key)))
                                continue;

                            const chargingPeriodRow      = tariffTableDiv.appendChild(document.createElement('div'));
                            chargingPeriodRow.classList.add("chargingTariffRow");
                            chargingPeriodRow.onclick  = (): void => {
                                this.showChargingTariffDetails(tariff);
                            };

                            const tariffShortName        = chargingPeriodRow.appendChild(document.createElement('div'));
                            tariffShortName.classList.add("shortName");
                            tariffShortName.textContent = tariff.shortName && Object.keys(tariff.shortName).length > 0
                                                                ? tariff.shortName[this.UILanguage] ?? tariff["@id"]
                                                                : tariff["@id"];

                            if (tariff.summary && Object.keys(tariff.summary).length > 0)
                            {
                                const tariffSummary        = chargingPeriodRow.appendChild(document.createElement('div'));
                                tariffSummary.classList.add("summary");
                                tariffSummary.innerText  = tariff.summary[this.UILanguage] ?? "";
                            }

                        }

                        const interpretedBETTariffs = chargingSession.chargingTariffs
                                                                     .map(tariff => chargyLib.tryParseOCMFBonnTariffText(tariff["@id"]))
                                                                     .filter(tariff => tariff !== undefined);
                        const interpretedBETTariff  = interpretedBETTariffs.length === 1
                                                          ? interpretedBETTariffs[0]
                                                          : undefined;

                        if (interpretedBETTariff !== undefined)
                        {
                            const costs = calculateBETTariffTotal(interpretedBETTariff, measurement);

                            if (costs !== undefined)
                            {
                                const totalDiv = tariffTableDiv.appendChild(document.createElement('div'));
                                totalDiv.classList.add("betTariffTotal");

                                const totalLabelDiv = totalDiv.appendChild(document.createElement('div'));
                                totalLabelDiv.classList.add("label");
                                totalLabelDiv.textContent = this.chargy.GetLocalizedMessage("BET tariff total price");

                                const totalAmountDiv = totalDiv.appendChild(document.createElement('div'));
                                totalAmountDiv.classList.add("amount");
                                totalAmountDiv.textContent = formatBETEuroAmount(costs.totalPrice, this.UILanguage);
                            }
                        }

                    }

                    //#endregion

                    //#region Show charging periods (when more than one exists)

                    if (chargingSession.chargingPeriods && chargingSession.chargingPeriods.length > 1)
                    {

                        const totalCostsDiv          = createDiv(this.detailedInfosDiv,  "chargingPeriodsInfos");
                                                       createDiv(totalCostsDiv,  "headline2",
                                                                 this.chargy.GetLocalizedMessage("Charging Periods"));

                        const chargingPeriodsTableDiv  = totalCostsDiv.appendChild(document.createElement('div'));
                        chargingPeriodsTableDiv.classList.add("chargingPeriodsTable");

                        for (let i=0; i<chargingSession.chargingPeriods.length; i++)
                        {

                            const chargingPeriod = chargingSession.chargingPeriods[i];

                            if (chargingPeriod)
                            {

                                const chargingPeriodRow        = chargingPeriodsTableDiv.appendChild(document.createElement('div'));
                                chargingPeriodRow.classList.add("chargingPeriodRow");
                                chargingPeriodRow.onclick    = (): void => {
                                    this.showChargingPeriodDetails(chargingPeriod);
                                };

                                const startTimestmapDiv      = chargingPeriodRow.appendChild(document.createElement('div'));
                                startTimestmapDiv.classList.add("startTimestamp");
                                startTimestmapDiv.textContent = chargyLib.formatLocalDateTimeNumeric(chargingPeriod.startTimestamp);

                                const periodMs = chargyLib.parseUTC(
                                                     chargingPeriod.endTimestamp  ??
                                                     chargingPeriod.stopTimestamp ??
                                                     chargingSession.chargingPeriods[i+1]?.startTimestamp ??
                                                     ""
                                                 ).valueOf()
                                                  -
                                                 chargyLib.parseUTC(chargingPeriod.startTimestamp).valueOf();

                                const totalSeconds = Number.isFinite(periodMs) ? Math.trunc(periodMs / 1000) : 0;
                                const hours        = Math.trunc((totalSeconds % 86_400) / 3600);
                                const minutes      = Math.trunc((totalSeconds % 3600) / 60);
                                const seconds      = totalSeconds % 60;

                                const durationDiv            = chargingPeriodRow.appendChild(document.createElement('div'));
                                durationDiv.classList.add("duration");
                                durationDiv.textContent      = hours.toString() + "h " + minutes.toString() + "m" + seconds.toString() + "s";

                            }

                        }

                    }

                    //#endregion

                    //#region Show charging total costs

                    if (chargingSession.totalCosts)
                    {

                        const totalCostsDiv     = createDiv(this.detailedInfosDiv,  "totalCosts");
                                                  createDiv(totalCostsDiv,  "headline2",
                                                            this.chargy.GetLocalizedMessage("Total Costs"));

                        const costsTableDiv       = totalCostsDiv.appendChild(document.createElement('div'));
                        costsTableDiv.classList.add("costsTable");

                        if (chargingSession.totalCosts.reservation?.cost != null)
                        {

                            const reservationCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            reservationCostsRow.classList.add("costsRow");

                            const reservationCostsType     = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsType.classList.add("type");
                            reservationCostsType.textContent    = this.chargy.GetLocalizedMessage("Reservation");

                            const reservationCostsAmount   = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsAmount.classList.add("amount");
                            reservationCostsAmount.textContent  = chargingSession.totalCosts.reservation.amount.toString();

                            const reservationCostsUnit     = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsUnit.classList.add("unit");
                            reservationCostsUnit.textContent    = chargingSession.totalCosts.reservation.unit;

                            const reservationCostsCost     = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsCost.classList.add("cost");
                            reservationCostsCost.textContent   = chargingSession.totalCosts.reservation.cost.toString();

                            const reservationCostsCurrency = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsCurrency.classList.add("currency");
                            reservationCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.energy?.cost != null)
                        {

                            const energyCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            energyCostsRow.classList.add("costsRow");

                            const energyCostsType     = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsType.classList.add("type");
                            energyCostsType.textContent    = this.chargy.GetLocalizedMessage("Energy");

                            const energyCostsAmount   = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsAmount.classList.add("amount");
                            energyCostsAmount.textContent  = chargingSession.totalCosts.energy.amount.toString();

                            const energyCostsUnit     = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsUnit.classList.add("unit");
                            energyCostsUnit.textContent    = chargingSession.totalCosts.energy.unit;

                            const energyCostsCost     = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsCost.classList.add("cost");
                            energyCostsCost.textContent   = chargingSession.totalCosts.energy.cost.toString();

                            const energyCostsCurrency = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsCurrency.classList.add("currency");
                            energyCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.time?.cost != null)
                        {

                            const timeCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            timeCostsRow.classList.add("costsRow");

                            const timeCostsType     = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsType.classList.add("type");
                            timeCostsType.textContent    = this.chargy.GetLocalizedMessage("Time");

                            const timeCostsAmount   = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsAmount.classList.add("amount");
                            timeCostsAmount.textContent  = chargingSession.totalCosts.time.amount.toString();

                            const timeCostsUnit     = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsUnit.classList.add("unit");
                            timeCostsUnit.textContent    = chargingSession.totalCosts.time.unit;

                            const timeCostsCost     = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsCost.classList.add("cost");
                            timeCostsCost.textContent   = chargingSession.totalCosts.time.cost.toString();

                            const timeCostsCurrency = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsCurrency.classList.add("currency");
                            timeCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.idle?.cost != null)
                        {

                            const idleCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            idleCostsRow.classList.add("costsRow");

                            const idleCostsType     = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsType.classList.add("type");
                            idleCostsType.textContent    = this.chargy.GetLocalizedMessage("Idle");

                            const idleCostsAmount   = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsAmount.classList.add("amount");
                            idleCostsAmount.textContent  = chargingSession.totalCosts.idle.amount.toString();

                            const idleCostsUnit     = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsUnit.classList.add("unit");
                            idleCostsUnit.textContent    = chargingSession.totalCosts.idle.unit;

                            const idleCostsCost     = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsCost.classList.add("cost");
                            idleCostsCost.textContent   = chargingSession.totalCosts.idle.cost.toString();

                            const idleCostsCurrency = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsCurrency.classList.add("currency");
                            idleCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.flat?.cost != null)
                        {

                            const flatCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            flatCostsRow.classList.add("costsRow");

                            const flatCostsType     = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsType.classList.add("type");
                            flatCostsType.textContent    = this.chargy.GetLocalizedMessage("Flat");

                            const flatCostsAmount   = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsAmount.classList.add("amount");

                            const flatCostsUnit     = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsUnit.classList.add("unit");

                            const flatCostsCost     = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsCost.classList.add("cost");
                            flatCostsCost.textContent   = chargingSession.totalCosts.flat.cost.toString();

                            const flatCostsCurrency = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsCurrency.classList.add("currency");
                            flatCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                    }

                    //#endregion

                    //#region Show measurement values...

                    const measurementValues     = this.distinctValuesInTimeOrder(measurement.values);

                    if (measurementValues.length > 0)
                    {

                        let   measurementCounter    = 0;
                        let   previousValue         = new Decimal(0);

                        const measurementValuesDiv  = createDiv(this.detailedInfosDiv, "measurementValues");
                                                      createDiv(measurementValuesDiv,  "headline2",
                                                                this.chargy.GetLocalizedMessage("Meter Values"));

                        const viewLinksDiv          = measurementValues.length > 2
                                                          ? createDiv(measurementValuesDiv, "measurementValueViews")
                                                          : null;
                        const measurementRowsDiv    = createDiv(measurementValuesDiv, "measurementValueRows");

                        if (viewLinksDiv !== null)
                        {

                            const chartDiv   = createDiv(measurementValuesDiv, "chargingProgressChart");
                            const chartFrame = createDiv(chartDiv,             "chartFrame");

                            this.createMeasurementValuesViewLinks(
                                viewLinksDiv,
                                measurementRowsDiv,
                                chartDiv,
                                chartFrame,
                                measurement
                            );

                        }

                        for (const measurementValue of measurementValues)
                        {

                            measurementCounter++;
                            measurementValue.measurement  = measurement;

                            const measurementValueDiv     = createDiv(measurementRowsDiv, "measurementValue");
                            makeKeyboardActivatable(measurementValueDiv);
                            measurementValueDiv.onclick   = (): void => {
                                this.showMeasurementCryptoDetails(measurementValue);
                            };

                            //#region Show the timestamp

                            createDiv(measurementValueDiv, "timestamp",
                                      formatTimeOfDay(chargyLib.formatLocalTimeHMS(measurementValue.timestamp), this.UILanguage));

                            //#endregion

                            //#region Show current energy value

                            let currentValue  = measurementValue.value.times(Math.pow(10, measurementValue.measurement.scale));

                            // Display the energy value differently from its native energy meter representation.
                            // This can be a regulatory requirement based on the calibration law.
                            if (measurementValue.value_displayPrefix != null &&
                                measurementValue.value_displayPrecision != null)
                            {
                                if (measurement.unit === "kWh" || measurement.unit === "KILO_WATT_HOURS")
                                {
                                    switch (measurementValue.value_displayPrefix)
                                    {
                                        case chargyInterfaces.DisplayPrefixes.KILO:
                                            currentValue = new Decimal((currentValue                ).toFixed(measurementValue.value_displayPrecision));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.MEGA:
                                            currentValue = new Decimal((currentValue.div(      1000)).toFixed(measurementValue.value_displayPrecision));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.GIGA:
                                            currentValue = new Decimal((currentValue.div(   1000000)).toFixed(measurementValue.value_displayPrecision));
                                            break;
                                        default:
                                            currentValue = new Decimal((currentValue.times(    1000)).toFixed(measurementValue.value_displayPrecision));
                                    }
                                }
                                else // Wh
                                {
                                    switch (measurementValue.value_displayPrefix)
                                    {
                                        case chargyInterfaces.DisplayPrefixes.KILO:
                                            currentValue = new Decimal((currentValue.div(      1000).toFixed(measurementValue.value_displayPrecision)));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.MEGA:
                                            currentValue = new Decimal((currentValue.div(   1000000).toFixed(measurementValue.value_displayPrecision)));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.GIGA:
                                            currentValue = new Decimal((currentValue.div(1000000000).toFixed(measurementValue.value_displayPrecision)));
                                            break;
                                        default:
                                            currentValue = new Decimal((currentValue               ).toFixed(measurementValue.value_displayPrecision));
                                    }
                                }
                            }
                            else
                            {
                                //currentValue = new Decimal(currentValue.toFixed(Math.abs(measurementValue.measurement.scale)));
                            }

                            // Show energy value
                            createDiv(measurementValueDiv, "value1",
                                      currentValue.toString());

                            //#endregion

                            //#region Show energy unit (kWh or Wh...)

                            // Display the energy unit differently from its native energy meter representation.
                            // This can be a regulatory requirement based on the calibration law.
                            if (measurementValue.value_displayPrefix != null)
                            {
                                switch (measurementValue.value_displayPrefix)
                                {

                                    case chargyInterfaces.DisplayPrefixes.KILO:
                                        createDiv(measurementValueDiv, "unit1", "kWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.MEGA:
                                        createDiv(measurementValueDiv, "unit1", "MWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.GIGA:
                                        createDiv(measurementValueDiv, "unit1", "GWh");
                                        break;

                                    default:
                                        createDiv(measurementValueDiv, "unit1", "Wh");
                                        break;

                                }
                            }
                            else
                            {
                                switch (measurement.unit)
                                {

                                    case "kWh":
                                    case "KILO_WATT_HOURS":
                                        createDiv(measurementValueDiv, "unit1", "kWh");
                                        break;

                                    // "WATT_HOURS"
                                    default:
                                        createDiv(measurementValueDiv, "unit1", "Wh");
                                        break;

                                }
                            }

                            //#endregion

                            //#region Show energy difference

                            // Difference (will use the same DisplayPrefix like the plain value!)
                            createDiv(measurementValueDiv, "value2",
                                      measurementCounter > 1
                                          ? (currentValue.minus(previousValue).toNumber() >= 0 ? "+" : "") +
                                            String(measurementValue.value_displayPrecision != null
                                                 ? parseFloat((currentValue.minus(previousValue)).toFixed(Math.abs(measurementValue.value_displayPrecision)))
                                                 //: parseFloat((currentValue.minus(previousValue)).toFixed(Math.abs(measurementValue.measurement.scale))))
                                                 : parseFloat((currentValue.minus(previousValue)).toString()))
                                          : "0");

                            // Unit
                            if (measurementCounter <= 1)
                                createDiv(measurementValueDiv, "unit2",  "");

                            else if (measurementValue.value_displayPrefix != null)
                            {
                                switch (measurementValue.value_displayPrefix)
                                {

                                    case chargyInterfaces.DisplayPrefixes.GIGA:
                                        createDiv(measurementValueDiv, "unit2", "GWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.MEGA:
                                        createDiv(measurementValueDiv, "unit2", "MWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.KILO:
                                        createDiv(measurementValueDiv, "unit2", "kWh");
                                        break;

                                    default:
                                        createDiv(measurementValueDiv, "unit2",  "Wh");
                                        break;

                                }
                            }
                            else
                            {
                                switch (measurement.unit)
                                {

                                    case "kWh":
                                    case "KILO_WATT_HOURS":
                                        createDiv(measurementValueDiv, "unit1", "kWh");
                                        break;

                                    // "WATT_HOURS"
                                    default:
                                        createDiv(measurementValueDiv, "unit1", "Wh");
                                        break;

                                }
                            }

                            previousValue = currentValue;

                            //#endregion

                            //#region Show signature status

                            const verificationStatusDiv = createDiv(measurementValueDiv, "verificationStatus");
                            let statusIconClass: string | null = "fas fa-times-circle";
                            let statusLabel = this.chargy.GetLocalizedMessage("Invalid signature");

                            if (measurementValue.result)
                                switch (measurementValue.result.status)
                                {

                                    case chargyInterfaces.VerificationResult.ValidationError:

                                        statusIconClass = "fas fa-times-circle";

                                        // Format validation errors...
                                        if      (measurementValue.errors                    &&
                                                 measurementValue.errors.length         > 0 &&
                                                 measurementValue.errors[0]            != null)
                                            statusLabel = this.chargy.GetLocalizedText(measurementValue.errors[0].message) ?? this.chargy.GetLocalizedMessage("GeneralError");

                                        // Validation errors...
                                        else if (measurementValue.result.errors             &&
                                                 measurementValue.result.errors.length  > 0 &&
                                                 measurementValue.result.errors[0]     != null)
                                            statusLabel = this.chargy.GetLocalizedText(measurementValue.result.errors[0].message) ?? this.chargy.GetLocalizedMessage("GeneralError");

                                        else
                                            statusLabel = this.chargy.GetLocalizedMessage("GeneralError");

                                        break;

                                    case chargyInterfaces.VerificationResult.UnknownCTRFormat:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Unknown charge transparency data format!");
                                        break;

                                    case chargyInterfaces.VerificationResult.EnergyMeterNotFound:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Energy meter not found");
                                        break;

                                    case chargyInterfaces.VerificationResult.PublicKeyNotFound:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Public key not found");
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidPublicKey:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Invalid public key");
                                        break;


                                    case chargyInterfaces.VerificationResult.InvalidSignature:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Invalid signature");
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidStartValue:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Invalid start value");
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidIntermediateValue:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Invalid intermediate value");
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidStopValue:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Invalid stop value");
                                        break;


                                    case chargyInterfaces.VerificationResult.NoOperation:
                                        statusIconClass = null;
                                        statusLabel = this.chargy.GetLocalizedMessage("Meter value");
                                        break;

                                    case chargyInterfaces.VerificationResult.StartValue:
                                        statusIconClass = null;
                                        statusLabel = this.chargy.GetLocalizedMessage("Start value");
                                        break;

                                    case chargyInterfaces.VerificationResult.IntermediateValue:
                                        statusIconClass = null;
                                        statusLabel = this.chargy.GetLocalizedMessage("Intermediate value");
                                        break;

                                    case chargyInterfaces.VerificationResult.StopValue:
                                        statusIconClass = null;
                                        statusLabel = this.chargy.GetLocalizedMessage("End value");
                                        break;


                                    case chargyInterfaces.VerificationResult.ValidSignature:
                                        statusIconClass = "fas fa-check-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Valid signature");
                                        break;

                                    case chargyInterfaces.VerificationResult.ValidStartValue:
                                        statusIconClass = "fas fa-check-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Valid start value");
                                        break;

                                    case chargyInterfaces.VerificationResult.ValidIntermediateValue:
                                        statusIconClass = "fas fa-check-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Valid intermediate value");
                                        break;

                                    case chargyInterfaces.VerificationResult.ValidStopValue:
                                        statusIconClass = "fas fa-check-circle";
                                        statusLabel = this.chargy.GetLocalizedMessage("Valid stop value");
                                        break;

                                    default:
                                        statusIconClass = "fas fa-times-circle";
                                        statusLabel = this.getMeasurementValueSignatureStatusText(measurementValue);
                                        break;

                                }

                            if (statusIconClass !== null)
                                setIconContent(verificationStatusDiv, statusIconClass, statusLabel);
                            else
                                createDiv(verificationStatusDiv, "noValidation", statusLabel);

                            //#endregion

                        }

                    }

                    const sessionWarnings = this.getSessionWarnings(chargingSession);

                    if (sessionWarnings.length > 0) {

                        const validationWarningsDiv = createDiv(this.detailedInfosDiv, "sessionValidationWarnings");
                        createDiv(validationWarningsDiv, "headline2",
                                  this.chargy.GetLocalizedMessage("sessionValidationLabel"));

                        const warningRowsDiv = createDiv(validationWarningsDiv, "warningRows");

                        for (const warning of sessionWarnings) {

                            const warningRowDiv = createDiv(warningRowsDiv, "warningRow " + warning.level);
                            createDiv(warningRowDiv, "level", this.chargy.GetLocalizedMessage("warningLevel_" + warning.level));
                            createDiv(warningRowDiv, "text",  this.chargy.GetLocalizedText(warning.message) ?? "");

                        }

                    }

                    //#endregion

                }
            }

        }
        catch (exception)
        {
            this.doGlobalError({
                status:     chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message:    this.chargy.GetMultilanguageText("Unknown or invalid charge transparency record!"),
                exception:  exception,
                certainty:  0
            });
        }

    }

    //#endregion

    //#region showChargingTariffDetails     (measurementValue)

    private showChargingTariffDetails(_measurementValue:  chargyInterfaces.IChargingTariff) : void
    {

        //#region Headline

        const headlineDiv               = this.chargingTariffDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.    querySelector('.error')                   as HTMLDivElement;
        const introDiv                  = headlineDiv.    querySelector('.intro')                   as HTMLDivElement;
        errorDiv.replaceChildren();
        introDiv.style.display          = "block";

        //#endregion

        // if (!measurementValue?.measurement ||
        //     !measurementValue.method)
        // {
        //     doError(this.chargy.GetLocalizedMessage("Unknown meter data record format!"));
        //     return;
        // }

        //#region Show data and result on overlay

        this.openModalOverlay(this.chargingTariffDetailsDiv);

        //#endregion

        //#region Footer

        const footerDiv                 = this.chargingTariffDetailsDiv.querySelector('.footer')        as HTMLDivElement;
        const signatureCheckDiv         = footerDiv.      querySelector('.signatureCheck')                as HTMLDivElement;

        signatureCheckDiv.replaceChildren();

        //#endregion

    }

    //#endregion

    //#region showChargingPeriodDetails     (chargingPeriod)

    private showChargingPeriodDetails(_chargingPeriod:  chargyInterfaces.IChargingPeriod) : void
    {

        //#region Headline

        const headlineDiv               = this.chargingPeriodDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.    querySelector('.error')                   as HTMLDivElement;
        const introDiv                  = headlineDiv.    querySelector('.intro')                   as HTMLDivElement;
        errorDiv.replaceChildren();
        introDiv.style.display          = "block";

        //#endregion

        //#region Show data and result on overlay

        this.openModalOverlay(this.chargingPeriodDetailsDiv);

        //#endregion

        //#region Footer

        const footerDiv                 = this.chargingPeriodDetailsDiv.querySelector('.footer')          as HTMLDivElement;
        const signatureCheckDiv         = footerDiv.      querySelector('.signatureCheck')                as HTMLDivElement;

        signatureCheckDiv.replaceChildren();

        //#endregion

    }

    //#endregion

    //#region showMeasurementCryptoDetails  (measurementValue)

    private showMeasurementCryptoDetails(measurementValue:  chargeTransparencyRecord.IMeasurementValue) : void
    {

        function doError(text: string): void
        {
            setIconContent(errorDiv, "fas fa-times-circle", text);
            introDiv.style.display      = "none";
        }

        function setErrorPlaceholder(target: HTMLElement): void
        {
            const span = document.createElement("span");
            span.className = "error";
            span.textContent = "0x00000000000000000000000000000000000";
            target.replaceChildren(span);
        }

        //#region Headline

        const headlineDiv               = this.measurementsDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.    querySelector('.error')     as HTMLDivElement;
        const introDiv                  = headlineDiv.    querySelector('.intro')     as HTMLDivElement;
        errorDiv.replaceChildren();
        introDiv.style.display          = "block";

        //#endregion

        if (!measurementValue.measurement ||
            !measurementValue.method)
        {
            doError(this.chargy.GetLocalizedMessage("Unknown meter data record format!"));
            return;
        }

        //#region Show data and result on overlay

        this.openModalOverlay(this.measurementsDetailsDiv);

        const dataDiv                   = this.measurementsDetailsDiv.querySelector('.data')                      as HTMLDivElement;
        const cryptoDataDiv             = dataDiv.        querySelector('#cryptoData')                as HTMLDivElement;
        const bufferDiv                 = dataDiv.        querySelector('#buffer .value')             as HTMLDivElement;
        const hashedBufferDiv           = dataDiv.        querySelector('#hashedBuffer .value')       as HTMLDivElement;
        const publicKeyDiv              = dataDiv.        querySelector('#publicKey .value')          as HTMLDivElement;
        const signatureExpectedDiv      = dataDiv.        querySelector('#signatureExpected .value')  as HTMLDivElement;

        cryptoDataDiv.replaceChildren();
        bufferDiv.replaceChildren();
        setErrorPlaceholder(hashedBufferDiv);
        setErrorPlaceholder(publicKeyDiv);
        setErrorPlaceholder(signatureExpectedDiv);

        //#endregion

        //#region Footer

        const footerDiv                 = this.measurementsDetailsDiv.querySelector('.footer')                    as HTMLDivElement;
        const signatureCheckDiv         = footerDiv.      querySelector('#signatureCheck')            as HTMLDivElement;

        signatureCheckDiv.replaceChildren();

        //#endregion

        void renderMeasurementValueDetails(
                 measurementValue,
                 {
                     errorDiv,
                     introDiv,
                     infoDiv:                cryptoDataDiv,
                     bufferValue:            bufferDiv,
                     hashedBufferValue:      hashedBufferDiv,
                     publicKeyValue:         publicKeyDiv,
                     signatureExpectedValue: signatureExpectedDiv,
                     signatureCheckValue:    signatureCheckDiv
                 },
                 {
                     onShowPKIDetails: this.showPKIDetails.bind(this)
                 }
             );

    }

    //#endregion

    //#region showPKIDetails                (pkiData)

    private showPKIDetails(_pkiData:  unknown) : void
    {

        //#region Headline

        const headlineDiv               = this.pkiDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.       querySelector('.error')     as HTMLDivElement;
        const introDiv                  = headlineDiv.       querySelector('.intro')     as HTMLDivElement;
        errorDiv.replaceChildren();
        introDiv.style.display          = "block";

        //#endregion

        //#region Show data and result on overlay

        this.openModalOverlay(this.pkiDetailsDiv);

        //#endregion

    }

    //#endregion

}


// Remember to set the application file name for generating the application hash!
// Remember to set Content-Security-Policy for customer support URLs!
// Remember to set Customer Privacy Statement!
// Remember to set Customer Mapbox Access Token and MapId!

new ChargyApp(
    "",
    "© 2018-2026 GraphDefined GmbH",
    "https://chargy.charging.cloud/apps/web/versions",
    true, // Show Feedback Section
    ["support@open.charging.cloud", "?subject=Chargy%20WebApp%20Support"],
    undefined, //["+4993219319101",         "+49 9321 9319 101"],
    "https://chargy.charging.cloud/desktop/issues"
);
