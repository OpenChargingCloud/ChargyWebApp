# Verification reports in the WebApp

A **Verification Evidence Package** (`.vep`) holds everything a check was made from: the
original inputs, the report, the decision log and the policy that was in force. A **long-term
chain** (`.vepl`) wraps such a package and carries what came after it: signatures of other
parties and time rounds. Both are described in ChargyCore.TS, in
`documentation/VerificationEvidencePackage.md` and `documentation/EvidenceEndorsements.md`.

## What this application does today

**It reads one.** Load a `.vep` or a `.vepl` through "Datensätze laden" or drop it on the
input area, and the report is shown: what was checked, what the producing application claims
about itself, which signatures the archive carries and what the report does not establish.

A report is opened on its own. Dropped together with other files it is refused rather than
merged with them, because opening one replaces the whole screen.

## What it deliberately does not do yet

The read path signs nothing, sends nothing and fetches nothing. Three consequences, each
visible in the display rather than hidden:

- **Signatures are listed as unchecked.** The application carries no pinned key of a
  verification service, so it can say who claims what, not whether the key is the right one.
  How such a key reaches the app - built into the bundle, fetched from a well-known URL,
  pinned in a release manifest, or compared by hand - is open (G13 of the work plan).
- **No time evidence is weighed.** Dating an unsigned package needs a long-term policy, the
  COSE keys of the time authorities and a quorum. Where the application gets that
  configuration, who updates it and what the default is, is open (G14).
- **No report is created and none is submitted.** Creating a package needs the application
  identity in the form Core expects, and submitting it needs the notice and the verification
  service itself, which does not exist yet.

A refusal is still recognisable without any of this: a signer whose own replay found
something else is shown as a refusal, with the differing paths recomputed locally from the
report the signer stored in the chain. That follows from the signed claim, not from local
trust.

## The user interface language

The report is drawn in the language the application is set to, and it is drawn again when
that is switched: the opened report is kept, not the rendered HTML. Both languages come from
the GUI, which carries reviewed German and English wording for this view, so the application
adds no strings of its own beyond the two messages for a report that cannot be read or did
not arrive alone.

## Checking it

`tests/verificationReportPanel.test.ts` runs the read path against the flow fixtures of
ChargyCore.TS; `tests/fixtures/VerificationReportFlow/README.md` names their source. What the
tests assert comes from the `expected.json` of those fixtures.
