import { describe, expect, test } from "vitest";
import { DOMImplementation } from "@oozcitak/dom";
import type { IChargeTransparencyRecord, IChargingSession } from "@open-charging-cloud/chargy-gui";
import {
    EVSessionPanel,
    reconcileDualCTRs,
    renderDualCTRMergeView,
    verifySessionEVData
} from "../src/ts/evSessionPanel";

function createDoc(): Document {
    return new DOMImplementation().createHTMLDocument("ChargyWebApp EV Test") as unknown as Document;
}

describe("ChargyWebApp CTR-EV integration (M4)", () => {

    test("renders EVSessionPanel and Dual-Custody CTR merge view cleanly through WebApp re-exports", () => {

        const doc  = createDoc();
        const root = doc.createElement("div");

        const session: IChargingSession = {
            "@id":             "urn:session:webapp-ev-1",
            electricVehicleId: "urn:ev:webapp-1",
            evMeasurements: [
                {
                    energyMeterId:     "urn:ev-meter:webapp:inlet",
                    electricVehicleId: "urn:ev:webapp-1",
                    measuringPoint:    "inlet",
                    direction:         "charge",
                    signConvention:    "iso15118-20",
                    independentOfEVSE: true,
                    name:              "EV_ENERGY_CHARGED",
                    obis:              "1-0:1.8.0*255",
                    valueType:         "counter",
                    values: [
                        { timestamp: "2026-12-01T21:45:00Z", value: "(100.000 ±0.100) kWh, k=2", uptime: "1200 s" },
                        { timestamp: "2026-12-01T22:00:00Z", value: "(125.500 ±0.120) kWh, k=2", uptime: "2100 s" }
                    ]
                }
            ]
        };

        const ctr: IChargeTransparencyRecord = {
            "@id":      "urn:ctr:webapp-ev-1",
            "@context": "https://open.charging.cloud/contexts/CTR+json",
            certainty:  1,
            electricVehicles: [
                {
                    "@id": "urn:ev:webapp-1",
                    energyMeters: [
                        { "@id": "urn:ev-meter:webapp:inlet", measuringPoint: "inlet", calibrated: false }
                    ]
                }
            ],
            chargingSessions: [ session ]
        };

        const evResult = verifySessionEVData(session, ctr);
        expect(evResult).toBeDefined();
        expect(evResult?.evMeasurementResults[0]?.delta).toBe("25.5 kWh");

        const panel = new EVSessionPanel(root, { language: "de" });
        panel.render(session, evResult);
        expect(root.textContent).toContain("(100.000 ±0.100) kWh, k=2");
        expect(root.textContent).toContain("1200 s");
        expect(root.textContent).toContain("25.5 kWh");

        const mergeResult = reconcileDualCTRs(
            { "@id": "urn:ctr:st", "@context": "https://open.charging.cloud/contexts/CTR+json", certainty: 1, chargingSessions: [ { "@id": "urn:session:webapp-ev-1" } ] },
            ctr
        );
        const mergeView = renderDualCTRMergeView(mergeResult, doc, { language: "de" });
        expect(mergeView.textContent).toContain("Dual-Custody CTR-Abgleich");

    });

});
