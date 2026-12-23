# Verification reports in the WebApp

A **Verification Evidence Package** (`.vep`) holds everything a check was made from: the
original inputs, the report, the decision log and the policy that was in force. A **long-term
chain** (`.vepl`) wraps such a package and carries what came after it: signatures of other
parties and time rounds. Both are described in ChargyCore.TS, in
`documentation/VerificationEvidencePackage.md` and `documentation/EvidenceEndorsements.md`.

## What this application does today

**It creates one.** After a charge transparency record has been checked, "Prüfbericht
erstellen" packages it: Core runs the verification again, offline, over copies of exactly the
bytes that were loaded, and the result goes into a `.vep` together with those inputs, the
decision log, the policy and this application's identity. The report can then be saved,
replayed, and - in a development build - sent to a verification service.

The report is not a transcript of the screen. It is an independent run over the input files
alone, without the live link, the resolved URLs or anything else the session view may have
fetched while showing them, and it says only what those files on their own show. That is
what makes it replayable by someone who has nothing but the file.

The back button leads from a created report back to the record it was made from, with the same
session selected. A report opened from a file has no such record, so there it leads to the
start screen.

**It reads one.** Load a `.vep` or a `.vepl` through "Datensätze laden" or drop it on the
input area, and the report is shown: what was checked, what the producing application claims
about itself, which signatures the archive carries and what the report does not establish.
"Offline erneut prüfen" runs the verification again against this application's own rules and
says whether the report and its policy still match - never using the pin the archive carries.

A report is opened on its own. Dropped together with other files it is refused rather than
merged with them, because opening one replaces the whole screen.

A report that does not open shows the application's own sentence - damaged, or from a newer
version - and underneath it the message of the verification library, labelled as such and
marked as untranslated. The two cases call for opposite things: a damaged file is lost, a
file from a newer version only needs a newer application, and Core's message is the only
place that says which of the two it is.

**A development build also sends one.** Only a build that was told to carry the stand-in
verification service shows the notice of decision D6 and can send the package; see below.
A shipped build carries no service at all.

## The identity of this build

A created package names the build that made it, in `software/application.json`: the release
name and version, the full Git commit where the build was given one, the versions of
chargy-core and chargy-gui, the runtime, the origin the page was served from, and a digest
pair and byte count for every file the page actually loaded - `index.html`, the stylesheet
and the bundle, under the paths they have relative to the page.

Every one of those is a claim of this build about this build, and a modified build can copy
all of them, so none of it is evidence on its own. What it is for is a replay: it names the
release someone else has to obtain independently, and the per-file digests are what a rebuild
of that release is compared against, file by file.

Since chargy-core 0.24.1 the report view also shows **one** value over those files,
`applicationBuildDigest`: the hash of the artifact list sorted by path, in canonical JSON, so
the same files give the same value in any order and an identity, a published release and a
release manifest can be compared without reading three lists side by side. It is derived, not
stored, and nothing in this application computes or keeps it.

### Two hashes of the same files, and the two questions they answer

The application shows a second SHA-512 over the very same files, in the About screen, and the
two are never the same number. They are labelled by their question rather than by their
algorithm, because "SHA-512 of this software" would fit both and distinguish nothing:

| Question | Value | Where |
| --- | --- | --- |
| **Are these delivered bytes the build published under this version?** | `computeApplicationSHA512`: the per-file SHA-512 digests concatenated in the order the page loaded them, hashed once more. Compared against what `chargy.charging.cloud/apps/web/versions/<version>` publishes, whose package entry also carries signatures. | About screen |
| **Which files does this build consist of?** | `applicationBuildDigest` (Core): canonical JSON of the artifact list sorted by path, written `SHA-512:…`. Compared with the same value over another list - a release, a release manifest, the release in an `applicationCheck`. | Report view, beside the list of files |

The first needs the bytes and has a published counterpart, so its byte form is not this
repository's to change: a different formula would make the check read "false" for every
genuine build until every published version is re-issued and re-signed. The second needs only
a report, which is exactly why a verification service or another implementation can ask it.
`versionCheckHashOfArtifacts` in `applicationIntegrity.ts` derives the first from the
artifacts of a report, and a test holds the two to the same value, so the report and the
version check can never quietly name different builds. It is deliberately not called a build
digest - that name belongs to the other question.

Two of the fields are not in the sources and have to come from the build:

    CHARGY_COMMIT=<full 40 or 64 hex digits> npm run bundle -- --mode production

A build that was not given one states `null` rather than an abbreviated hash or a tag, which
would name a commit nobody can resolve. The chargy-gui version is read from the package that
is really bundled, not from the range `package.json` asks for, and chargy-core is not claimed
at all: Core writes that itself and rejects a claim of its own version.

The runtime description is the browser's user agent. A replay wants to know which engine
produced a report, and the string travels with every request to a verification service
anyway - but it is also the most identifying field in the whole identity, and the notice of
D6 does not name it (G17 and new). Whether an identity should carry the full user agent, a
reduced form, or nothing, is a question for the specification.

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
- **No release reference exists to check an identity against.** The identity states the
  digests of the files that were served; nothing published alongside a release says what they
  should be. A signed release manifest and a reproducible build are what would turn the
  identity from a claim into something checkable, and neither exists yet.
- **Only loaded files become a report.** A report is made of input bytes that were captured
  whole, before anything parsed or expanded them. A live link has no such set - it keeps
  changing - and a run with a file that failed to load has none either. In both cases the
  button is simply not offered, rather than a report being made of something else.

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

**It checks its own answer before it sends it.** Since chargy-core 0.25.0 the service asks
`chainExtends` the question the application asks of the answer when it arrives: does this still
hold everything that was sent, each entry at its place? Both steps are asked separately, after
the endorsement and after the time round, so the message names the one that lost an entry. This
adds no trust - the application never takes the service's word for it - what it adds is the
moment of asking: a service that notices its own mistake answers with an error rather than
handing out an archive that every reader rejects and nobody can explain. While Core appends
correctly it cannot fire, so the test calls the guard with a pair that does not extend, which
is the only way to see that it would catch one.

**What the stand-in is not.** It replays with the same implementation the application uses,
so its report matches byte for byte, which no independent implementation would manage - in a
real answer `reportMatches` is false and only `findingsMatch` is true. It accepts the one
archived policy listed in `build-tools/standInApprovedPolicies.json`, and a package whose
policy is not listed is replayed with the service's own settings instead, which is what
produces a signed refusal rather than a confirmation of findings it never checked.

Its release check is real as far as it goes: it looks the identity up in
`build-tools/standInReleaseReference.json`, the document that stands in for a published
release manifest, and compares it the way Core does - same name, version and commit, and every
file the identity claims has to be a file of the release with the same size and digests. The
endorsement then carries the release itself and the URI and digest of that document, so a
reader sees which build was meant without fetching anything. Point the service at another
document with `--releases <file>`.

The one release listed is the one the ChargyCore.TS flow fixtures use, so the fixture path
shows `knownRelease`. **A report this development build creates is `unknownRelease`**, and
that is the truth rather than a shortcoming of the stand-in: nothing publishes the digests of
a development build, so no reference can contain them. That is the open item below, not a
missing feature here. Nobody fetches the reference URI either - not Core, not the GUI, and a
page should not: whoever wants to check a `knownRelease` does it by hand or in another tool.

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
The created path is checked there too, over a charge transparency record fixture: that the
package carries this application's identity, that a dated report still reproduces byte for
byte from the archived files alone, and that a created report goes to the service and comes
back signed. `tests/applicationIdentity.test.ts` checks the claims against the only judge
that matters, Core's own normalization, and `tests/applicationIntegrity.test.ts` checks that
the per-file digests derive exactly the combined hash the version check compares, so the
report and the version check can never name two different builds.
`tests/fixtures/VerificationReportFlow/README.md` names the source of the fixtures; what the
read-path tests assert comes from their `expected.json`.

**The fixtures and the installed Core have to be one pair.** `tests/verificationReportFixtures.test.ts`
compares `SOURCE.json` - the source commit, the digest of every copied file and a digest over
every file of the installed `dist` - with what is actually installed, and opens every fixture
to check that each still does what `expected.json` says. The version number alone would not
do: two Core builds carried the number 0.24.0 and disagreed about the format of
`applicationCheck`, so every copied chain stopped opening in the running application while the
test suite stayed green, because the copy and the installed build were both from the older
state and agreed with each other. When that test fails, copy the fixtures again from
ChargyCore.TS and regenerate `SOURCE.json`; do not edit either by hand.

**Which Core this is.** This application does not depend on chargy-core directly: it reaches
it through chargy-gui. Since chargy-gui 0.9.0, which asks for chargy-core `^0.27.0`, both come
from the registry and the lockfile names them, so `npm ci` installs the build these fixtures
were made with. The fixture test above still compares the two: a newer Core in the lockfile
needs its fixtures copied again.

**Calibration certificates.** Since chargy-core 0.27.0 every calibration certificate (PTB DCC)
a record names is checked, and such a session makes the report a v6. This application carries
no laboratory keys, so a certificate can be intact and still is not trusted: the session reads
"not evaluated", and what the certificate states about itself is shown as not authenticated.
Records without certificates keep their report version.
