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

**A development build also sends one.** Only a build that was told to carry the stand-in
verification service shows the notice of decision D6 and can send the package; see below.
A shipped build carries no service at all.

## What it deliberately does not do yet

A build without the stand-in signs nothing, sends nothing and fetches nothing. Three
consequences, each visible in the display rather than hidden:

- **Signatures are listed as unchecked.** The application carries no pinned key of a
  verification service, so it can say who claims what, not whether the key is the right one.
  How such a key reaches the app - built into the bundle, fetched from a well-known URL,
  pinned in a release manifest, or compared by hand - is open (G13 of the work plan). The
  stand-in takes the first of those, which is the least of them: a key change needs a release.
- **No time evidence is weighed.** Dating an unsigned package needs a long-term policy, the
  COSE keys of the time authorities and a quorum. Where the application gets that
  configuration, who updates it and what the default is, is open (G14). The stand-in brings
  one for its own time stamp service, and for nothing else.
- **No report is created.** Creating a package needs the application identity in the form
  Core expects - per-file digests, commit, components, runtime, origin - which this
  application does not assemble yet. Everything the service flow does here starts from a
  package that was loaded, not from one this application made.

A refusal is still recognisable without any of this: a signer whose own replay found
something else is shown as a refusal, with the differing paths recomputed locally from the
report the signer stored in the chain. That follows from the signed claim, not from local
trust.

## The stand-in verification service

Decision D1 puts the signature at a service and not in the application, because a page in a
browser cannot hold a key that identifies its operator. The stand-in keeps that property: it
is a process of its own, `build-tools/standInVerificationService.mjs`, the package really
leaves the page over HTTP, and the page holds only the public half of its key. A stand-in
that signed inside the page would take away the one property the flow rests on.

Two processes, in either order:

    node build-tools/standInVerificationService.mjs
    npm run start:verification-service

The dev server proxies `/verification-service` to `127.0.0.1:1609`, so the page talks to its
own origin and neither the Content-Security-Policy nor a CORS rule has to be opened for a
test tool. `--refuse` makes the service replay with its own settings for every package, which
is how the refusal path is exercised; `--print-keys` prints what the application pins.

The switch follows the same rule as the transport switches: it is taken at build time, a
production build refuses it, and webpack says so. The production bundle contains neither the
key nor the endpoint - the branch is dead and is dropped.

**The keys are public TEST keys.** They are derived from a constant scalar and are the ones
ChargyCore.TS signs its own flow fixtures with, so `step2-endorsed.vepl` also verifies
against them. Anyone can sign with them; they are never a trust root of a shipped
application. `tests/standInVerificationService.test.ts` compares what the application pins
with what the service signs, because a drift between the two would otherwise show up as
`unknownSigner` in the running application and nowhere else.

**What the stand-in is not.** It replays with the same implementation the application uses,
so its report matches byte for byte, which no independent implementation would manage - in a
real answer `reportMatches` is false and only `findingsMatch` is true. It accepts the one
archived policy listed in `build-tools/standInApprovedPolicies.json`, and a package whose
policy is not listed is replayed with the service's own settings instead, which is what
produces a signed refusal rather than a confirmation of findings it never checked. Its
release check compares a name and a version against
`build-tools/standInKnownReleases.json` and nothing else.

### Two limits this uncovered, neither of them local

- **An answered package cannot be answered again.** A time round wraps the chain in parallel,
  and `appendEvidenceEndorsement` refuses such an archive, so a second service cannot endorse
  a chain that was already stamped - and every answer carries a round. The stand-in says so
  in words rather than failing deeper, and the application shows it as a report without a
  service signature. The GUI's submission, though, exports a `.vepl` whenever the review has
  a chain and documents that a service "has to append its endorsement to it", which cannot be
  done for the shape every answer has.
- **A fresh time round proves nothing yet.** A round attests that something existed *before*
  an instant, so one whose attested time lies after the evaluation is read as `FUTURE_TIME`
  and the whole assessment as `broken`. A service whose clock runs ahead of the page's - or
  one on this very machine, answering inside the uncertainty its own round declares -
  produces exactly that, and the view then prints "time evidence: broken", which reads as a
  verdict about the evidence rather than as "too fresh to say". Over the real HTTP hop the
  answers seen here read `preserved`; the test suite pins both cases.

## The user interface language

The report is drawn in the language the application is set to, and it is drawn again when
that is switched: the opened report is kept, not the rendered HTML. Both languages come from
the GUI, which carries reviewed German and English wording for this view, so the application
adds no strings of its own beyond what it has to say itself: the two messages for a report
that cannot be read or did not arrive alone, one for a service that could not be asked, and
the wording of the stand-in's notice, which is the host's to write (G17). That wording is
read again every time the report is drawn, so it follows a language switch like the rest -
the pinned key does not, because it is a constant of the build.

## Checking it

`tests/verificationReportPanel.test.ts` runs the read path and the whole service flow against
the flow fixtures of ChargyCore.TS, driving the very tool the development build talks to
behind the transport the GUI asks the host for: confirmation, signed refusal, an already
stamped chain, a round from a clock ahead of this one, and both languages.
`tests/standInVerificationService.test.ts` covers the service itself and the pinned keys.
`tests/fixtures/VerificationReportFlow/README.md` names the source of the fixtures; what the
read-path tests assert comes from their `expected.json`.
