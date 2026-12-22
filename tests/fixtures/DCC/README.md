# Calibration certificate fixtures

Copied unchanged from ChargyCore.TS v0.27.0 (`87fa74f`),
`tests/fixtures/DCC/dc-overbilling-60kwh/`, and licensed AGPL-3.0-only like their source.

- `session.json` - a DC charging session that names a calibration certificate (PTB DCC) for
  the station meter and one for the vehicle meter, each by its SHA-256 digest and an address.
- `station-meter-dcc.xml`, `ev-inlet-meter-dcc.xml` - the two certificates it names.

| File | SHA-256 |
| --- | --- |
| `session.json` | `e8e389fa024feeccf1ef44e335a5a1e4bb4a112825b1eca327f41676fe6fb947` |
| `station-meter-dcc.xml` | `7d562116c64db2821aba03ad2e38dcd8ef889fa1a573ca524457ec46d09d3dbb` |
| `ev-inlet-meter-dcc.xml` | `4be4aa46543dd1745047f0c2eab3ec9ef980274430ed4c7001814dcd6dd410cf` |

The trust policy of the scenario is left out on purpose: its laboratory keys are public TEST
keys, and this application carries no laboratory keys at all. The certificates are therefore
checked but not trusted, which is what the tests assert.
