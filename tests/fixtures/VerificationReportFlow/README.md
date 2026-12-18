# Verification report flow fixtures

Copied unchanged from ChargyCore.TS, `tests/fixtures/VerificationReportFlow/` at commit
`ed388ca` (tag `v0.24.0`), by way of ChargyGUI.TS, which carries the same files. They are
licensed AGPL-3.0-only like their source.

- `step1-export.vep` - a Verification Evidence Package as a web application creates it:
  unsigned manifest, with an application identity.
- `step2-endorsed.vepl` - the long-term chain after a verification service replayed that
  package, confirmed the findings, signed and appended a time round.
- `step2-refused.vepl` - the same, but the service's own replay found something else. The
  refusal is signed and carries the service's report, so its differences can be recomputed.
- `expected.json` - what an application has to show for each file, as Core states it.

Every key involved is a public TEST key. They are never trust roots of this application.

These files are not in the npm tarball of chargy-core. After a Core version change they have
to be regenerated there and copied here again; do not edit them here.
