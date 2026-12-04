# Chargy WebApp

[![CI](https://github.com/OpenChargingCloud/ChargyWebApp/actions/workflows/ci.yml/badge.svg)](https://github.com/OpenChargingCloud/ChargyWebApp/actions/workflows/ci.yml)
[![Nightly](https://github.com/OpenChargingCloud/ChargyWebApp/actions/workflows/nightly.yml/badge.svg)](https://github.com/OpenChargingCloud/ChargyWebApp/actions/workflows/nightly.yml)

Chargy is a web-based ***Transparency Software*** for the validation of secure and transparent e-mobility charging sessions, as defined by the *German Calibration Law ("Eichrecht")* in combination with the new [Measuring Instruments Directive (MI-011)](https://single-market-economy.ec.europa.eu/single-market/goods/european-standards/harmonised-standards/measuring-instruments-mid_en) of the European Commission, the [European Digital Quality Infrastructure](https://www.qi-digital.de/en/) and the [Alternative Fuels Infrastructure Regulation (AFIR)](https://transport.ec.europa.eu/transport-themes/clean-transport/alternative-fuels-sustainable-mobility-europe/alternative-fuels-infrastructure_en). The software allows you to verify the cryptographic signatures of energy measurements within invoices and comes with a couple of useful extentions to simplify and secure the entire process for EV drivers, charging station operators and e-mobility providers.

<kbd>
  <img src="documentation/Screenshot02.png" alt="Screenshot" />
</kbd>

You can test the Chargy WebApp at: [https://chargy.charging.cloud](https://chargy.charging.cloud)


## Benefits of Chargy

1. Chargy comes with __*additional meta data*__. True charging transparency is more than just signed smart meter values. Chargy allows you to group multiple signed smart meter values to entire charging sessions and to add additional meta data like EVSE information, geo coordinates, tariffs, ... within your backend in order to improve the user experience for the ev drivers.

2. Chargy is __*live*__. Chargy already implements a prototypic support of the upcoming [Measuring Instruments Directive (MI-011)](https://single-market-economy.ec.europa.eu/single-market/goods/european-standards/harmonised-standards/measuring-instruments-mid_en) allowing live measurements betwenn an energy meter, a smartphone and the connected electric vehicle.

3. Chargy is __*vehicle-aware*__. Electric vehicles should not blindly trust the energy measurements provided by charging stations. Chargy aims to establish a secure metrological dialogue between charging stations and electric vehicles via ISO 15118 and its extensions, allowing both parties to *synchronize their clocks*, exchange and *acknowledge signed energy measurements*, and *cross-validate* them against independent measurements from the vehicle's battery and auxiliary systems. This enables mutual metrological verification, the detection of measurement discrepancies and a better understanding of energy losses during both charging and discharging.

4. Chargy is __*metrologically precise*__. Real-world measurements are more than just numbers. Chargy can process [*Metrological CBOR*](https://github.com/Vanaheimr/MetrologicalCBOR.TS), our extension of the [*Concise Binary Object Representation (CBOR)*](https://en.wikipedia.org/wiki/CBOR) specifically designed for metrological data exchange. It enables the lossless representation of decimal measurement values, physical units, measurement uncertainties and associated metrological metadata in a compact format. This provides a solid foundation for automated metrological cross-validation, traceability to [SI units](https://www.bipm.org/en/measurement-units) and the integration of [*Digital Calibration Certificates (DCCs)*](https://www.dmet.ptb.de/dcc) within a future [*European Digital Quality Infrastructure*](https://www.qi-digital.de/en/).

5. Chargy is __*anchored in trust*__. A digital signature is only as trustworthy as the origin of its public key. Instead of blindly trusting public keys delivered alongside signed energy measurements, Chargy aims to retrieve them from independently verifiable [*Point-of-Interest (POI)*](https://github.com/OpenChargingCloud/WWCP_POI.TS). To make the verification of millions of *charging points*, *energy meter public keys* and *charging tariffs* scalable, we use *Merkle trees* and *inclusion proofs*. This allows individual data records to be verified against published cryptographic commitments without having to retrieve and validate the entire dataset, providing evidence not only of data authenticity but also of its inclusion in a *published dataset* under [EU AFIR](https://transport.ec.europa.eu/transport-themes/clean-transport/alternative-fuels-sustainable-mobility-europe/alternative-fuels-infrastructure_en).

6. Chargy is __*accessible*__. For public sector bodies Chargy fully supports the [EU directive 2016/2102](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX:32016L2102) on the accessibility of websites and mobile applications and provides a context-sensitive feedback-mechanism and methods for dispute resolution.

7. Chargy is __*open source*__. In contrast to other vendors in e-mobility, we belief that true transparency is only trustworthy if the entire process and the required software is open and reusable under a fair [copyleft license (AGPL)](LICENSE).

8. Chargy is __*open for your contributions*__. We currently support adapters for the protocols of different charging station vendors. If you want to add your protocol or a protocol adapter feel free to read the [contributor license agreement](CONTRIBUTING.md), send us a *pull request* or talk to us directly.


## Supported Charge Transparency Data Formats

Currently supported formats for transparent energy meter values of a charging station include:

- **Alfen** charge transparency data
- **Bauer** energy meter data (2 format variants)
- **ChargePoint** transparency data (2 format variants)
- **EDL40** and **ISA-EDL40 SML** data
- **EMH** energy meter data
- **Mennekes** XML
- **OCMF**, versions v1.1 to v1.4
  - Bonner Eichrechtstage **Tariff Text** Extensions
  - EdDSA support: Ed25519 and Ed448
  - Post-Quantum Cryptography support: ML-DSA-44, ML-DSA-65, ML-DSA-87
- **Porsche Charging Data Format (PCDF)**

Supported representations include:

- **Plain Files** containing a single charge transparency data set.
- **chargeIT Container Format**, a JSON-based container format for a single charging session (2 format variants).
- **Chargy Container Format**, a JSON-based container format for multiple charging sessions.
- **SAFE XML Container Format**, an XML-based container format for a single charging session, optionally enriched with additional Chargy metadata about the charging session.
- **PTB Container Format**, a JSON-based container format for a single charging session.
- **Archive formats** such as ***tar, ZIP, tar.gz***, and similar formats that combine or compress multiple charge transparency files.
- **QR-Code images**, such as ***PNG, JPG, JPEG or SVG files***, where the QR-Code represents a charge transparency data set.
- **PDF/A-3** files transporting a charge transparency file as an embedded additional data stream.
- **Charge Transparency Live Links**, a JSON-LD document describing a charging session that is still **running**: where its live data can be fetched, the public keys to verify it with, and the signed meter values measured so far. See [Charge Transparency Live Links](#charge-transparency-live-links) below.


## Deep Links

The hosted WebApp supports [deep links](documentation/DeepLinks.md) for CPOs and backend systems that want to send customers directly to a verification result.

### Inline payloads

Small charge transparency records can be embedded directly in the URL via the `verify` query parameter:

```
https://chargy.charging.cloud?verify=<unpadded-base64url-encoded-data>
```

More details can be found in the [deep links](documentation/DeepLinks.md) documentation.

### External payload URLs

Larger payloads can be referenced via `verifyURL`:

```
https://chargy.charging.cloud?verifyURL=https%3A%2F%2Fapi.example.org%2Fctrs%2F12345.json
```

The `verifyURL` must reference a concrete charge transparency payload resource, not a directory or collection URL.

More details and how to include *optional temporary access token* can be found in the [deep links](documentation/DeepLinks.md) documentation. Be aware, that the WebApp will only download external payloads from URL prefixes explicitly allowed by a local `externalURLs.conf` and you must enable *Cross-Origin Resource Sharing (CORS)* on your servers.



## Charge Transparency Live Links

A *Charge Transparency Record (CTR)* describes a charging session that has **finished**. A *Charge Transparency Live Link* describes one that is still **running**: it carries what is already known — the station, the meter, the public keys, the signed meter values measured so far — and says where the next version of itself can be fetched.

The WebApp reloads such a document while the session runs. Because the document comes from outside and may name any URL at all, four gates decide what is actually fetched:

- **The scheme**: only `https` and `wss`, and only hosts on the public internet. No document, setting or user decision widens this; only a [test bench build](#compile-time-switches-for-test-benches) does.
- **`externalURLs.conf`**: an origin listed there is polled without asking anyone, and so is the installation's own origin.
- **The user**, for everything else: asked once per origin and remembered — trust on first use, revocable in the settings, expiring after six months without use. The remembered decisions are stored the way OpenSSH stores a hashed `known_hosts`: salted hashes rather than the origins themselves, so a copy of the store does not reveal where its owner charges.
- **The browser's Content-Security-Policy**, which bounds the hosts the page may reach at all.

The polling period is what the document asks for, clamped: no faster than every 5 seconds, no slower than once a day, and 10 seconds when the document does not say. Answers are size-capped, redirects are refused, and a transport may state HTTP headers to send with every request — a literal value, or a one-time password computed per request with [`@open-charging-cloud/totp`](https://www.npmjs.com/package/@open-charging-cloud/totp).

The document format, what operators must provide (including the CORS preflight custom headers require), and what a client may do with these URLs are documented in [Charge Transparency Live](tests/fixtures/ChargeTransparencyLive/README.md).



## Installation

Assuming you have Node.js 22.18 or newer installed, you can clone this repository, install all JavaScript dependencies, compile it and run the webpack development server...

```
git clone https://github.com/OpenChargingCloud/ChargyWebApp.git
cd ChargyWebApp
npm install
npm run build
npm start
```

Your prefered web browser should automagically open http://localhost:1608

For Linux production deployments, build the static web application and serve the generated `build/` directory with a web server such as nginx. See [Chargy WebApp on Linux](documentation/LinuxService.md).



## Sample transparency records

The `documentation/` folder carries example records for most of the formats above. They are meant to be **tried by hand**: load them from the start screen, drag them onto the window, or paste their content.

| Folder | Contents |
|--------|----------|
| [`documentation/Alfen`](documentation/Alfen) | SAFE XML containers, including two that are supposed to **fail** verification, and the same session in the old and the new chargeIT container |
| [`documentation/ChargePoint`](documentation/ChargePoint) | ChargePoint records with their public keys, as `.chargy`, `.pem` and the raw signed payload |
| [`documentation/chargeIT`](documentation/chargeIT) | chargeIT containers in both format variants, the BSM/WS36A records — several of them **deliberately forged**, one value at a time — and the same data packed as `zip`, `tar`, `tar.gz` and `tgz` |
| [`documentation/GraphDefined`](documentation/GraphDefined) | A single session and a collection of sessions |
| [`documentation/XML`](documentation/XML) | An XML charge transparency container |

The forged and failing records are the interesting ones: a transparency software that accepts them is broken, so they are the quickest way to see that verification actually verifies.

These files are for manual use. The automated test suite has its own fixtures under `tests/fixtures/`.



## Editions, Versions and Milestones

Version 1.2.x of the Chargy Transparency Software (Desktop) was reviewed and certified by [Verband der Elektrotechnik Elektronik Informationstechnik e.V. (VDE)](https://www.vde.com/de). If you are a charge point vendor and want to use this software to verify the compliance with the German Eichrecht you can talk to our partner [ChargePoint](https://www.chargepoint.com/de-de/) and obtain the required legal documents.

Version 1.0.x of the Chargy Transparency Software (Desktop) was reviewed and certified by [Physikalisch-Technische Bundesanstalt (PTB)](https://www.ptb.de). If you are a charge point vendor and want to use this software to verify the compliance with the German Eichrecht you can talk to our partner [chargeIT mobility](https://www.chargeit-mobility.com) and obtain the required legal documents.

If you need help with the Chargy Transparency Software or want to include your smarty energy meter or transparency data format, talk to [us](https://open.charging.cloud).

This software is also available as [Desktop App](https://github.com/OpenChargingCloud/ChargyDesktopApp), [Mobile App](https://github.com/OpenChargingCloud/ChargyDesktopApp) and [.NET library](https://github.com/OpenChargingCloud/ChargyCore.NET)



## Credits

- <a href="https://github.com/sirhcel">Christian Meusel</a> for more BSM validations.


## Awards

The Chargy Transparency Software is one of the winners of the [1. Thuringia's Open-Source Prize](https://www.it-leistungsschau.de/programm/TOSP2019/) </a> in March 2019. This prize was awarded by [Wolfgang Tiefensee](https://de.wikipedia.org/wiki/Wolfgang_Tiefensee), [Thuringia’s Secretary of Commerce](https://www.thueringen.de/th6/tmwwdg/), in conjunction with the board of directors of the IT industry network [ITNet Thuringia](https://www.itnet-th.de).

<center>
  <img src="static/images/TMWWDG.svg" width="300"> <img src="static/images/ITnet_Thueringen_small.png" height="60">
</center>

The [session price evidence guide](documentation/WWCP-POI-Session-Prices.md) describes the implemented CPO-signed
price workflow, experimental fixed-at-start assignment, exact start-rate
comparison and separate price inclusion, with signed examples and screenshots.
Customer consent and full billing remain unproven. Pre-start public retrieval
needs the separately authorized witness receipts described below.

The [complete cumulative live pilot](documentation/WWCP-POI-Live-Pilot.md) is now implemented, including
preparation before readings, verification before adoption, fixed-price retention,
verified completion and original-envelope archival. Wider discovery, variable
prices and wider automatic discovery remain separate. CPO signer authorization
and experimental publication witnessing are described in the following guides.

The [locally observed versions guide](documentation/WWCP-POI-Observed-Versions.md)
describes persistent rollback/fork constraints across reloads and tabs, historical
fixed-price compatibility, explicit reset and rechecking remembered live originals.
These local observations do not establish a globally latest state.

The [CPO authority and trust-succession guide](documentation/WWCP-POI-Trust-Succession.md)
describes independent initial-envelope authorization, CPO document-key rotation,
explicit dual-quorum compact policy delegation and verified epoch continuation.
The compact delegation profile is experimental; existing negative history remains.

The [price publication guide](documentation/WWCP-POI-Price-Publication.md) describes
the experimental public-retrieval receipts, separate witness organization/time
policy, explicit bounded retrieval and scoped pre-signed-start claim, with real
signed fixtures and screenshots. Actual physical charging time, customer agreement
and globally latest/sole offer remain independently unproven.


## Funding

This Open Source project is partially funded by the [NGI Zero Commons Fund](https://nlnet.nl/commonsfund/) as part of our [EVQI project](https://nlnet.nl/project/EVQI/).

We also appreciate any additional funding and long-term support for the Chargy family, for example via [GitHub Sponsors](https://github.com/sponsors/GraphDefined), as it helps us keep the project sustainable, independent and useful for the entire e-mobility community.

<center>
  <img src="static/images/NGI0_tag.svg" height="30">
</center>
