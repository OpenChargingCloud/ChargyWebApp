# Chargy Deep Links

The hosted WebApp supports deep links for CPOs and backend systems that want to send customers directly to a verification result.

### Inline payloads

Small charge transparency records can be embedded directly in the URL via the `verify` query parameter:

```
https://chargy.charging.cloud?verify=<unpadded-base64url-encoded-data>
```

The `verify` value **must use unpadded Base64URL encoding** as defined by RFC 4648 section 5. Standard Base64 is not accepted: use `-` and `_` instead of `+` and `/`, and omit trailing `=` padding. The payload is decoded by the browser and then processed like data received via drag and drop or clipboard paste.

This variant should only be used for small text payloads such as compact JSON, XML or OCMF data. Large payloads are not recommended because URL size limits vary between browsers, proxies, mail clients and QR-code workflows. As a practical rule of thumb, keep the full URL below a few kilobytes whenever possible.

### External payload URLs

Larger payloads can be referenced via `verifyURL`:

```
https://chargy.charging.cloud?verifyURL=https%3A%2F%2Fapi.example.org%2Fctrs%2F12345.json
```

The `verifyURL` must reference a concrete charge transparency payload resource, not a directory or collection URL.

An optional temporary access token can be provided with the `token` query parameter:

```
https://chargy.charging.cloud?verifyURL=https%3A%2F%2Fapi.example.org%2Fctrs%2F12345.json&token=<temporary-token>
```

The WebApp appends this token to the downloaded URL as its own `token` query parameter. If the target URL already contains a query string, the token is merged into it:

```
https://api.example.org/ctrs/12345.json?format=chargy
```

becomes:

```
https://api.example.org/ctrs/12345.json?format=chargy&token=<temporary-token>
```

Alternatively, or in addition, a bearer token can be provided with the `bearerToken` query parameter:

```
https://chargy.charging.cloud?verifyURL=https%3A%2F%2Fapi.example.org%2Fctrs%2F12345.json%3Fformat%3Dchargy&bearerToken=<temporary-token>
```

This token is sent as an HTTP authorization header when downloading the payload:

```
Authorization: Bearer <temporary-token>
```

The `token` and `bearerToken` parameters may be used at the same time, even if that is redundant.

#### HTTP Basic Auth (an easy way in, not the recommended one)

For a backend that knows nothing but HTTP Basic Auth yet, e.g. the REST API of a test system, the user name and password may be written into the `verifyURL` itself:

```
https://chargy.charging.cloud?verifyURL=https%3A%2F%2Freader%3Asecret%40steve.example.org%2Fsteve%2Fapi%2Fv1%2Ftransactions%2F1%2Fsafe.xml
```

The WebApp removes `reader:secret@` from the URL, checks the remaining URL against `externalURLs.conf` and sends the credentials as

```
Authorization: Basic <base64(UTF-8 "user:password")>
```

Encode the whole `verifyURL` with `encodeURIComponent`. A `@`, `:` or `%` inside the password itself has to be percent-encoded *before*, as `%40`, `%3A` and `%25`. A user name with a colon is refused, because HTTP Basic Auth (RFC 7617) cuts user name and password at the first colon. Credentials and `bearerToken` cannot be combined, as both would set the `Authorization` header.

**Chargy recommends `token` or `bearerToken` instead.** Basic Auth is meant only as a first step, until the backend can issue tokens:

- **The credentials are long-lived.** A token can be valid for minutes and for one payload. A password usually is valid until someone changes it, and often for far more than this one payload. With the REST API of SteVe, for example, any user with an API password may use *every* API operation, including remote starts and resets, not only downloads.
- **The link is the secret.** Whoever has the link has the password. Links are forwarded, printed as QR codes, pasted into tickets and chats, and kept in browser histories, bookmarks and the history of a messenger. Revoking such a link means changing the password, which breaks every other link and client using it.
- **Server logs.** The deep link is a query parameter, so the web server delivering Chargy logs the credentials with every request, and so does any proxy in between.
- **CORS gets harder.** The `Authorization` header makes the browser send a preflight `OPTIONS` request first, which the target has to answer without asking for credentials (see [CORS](#cors)).

If you use it anyway, give the link its own user with the least rights the backend can give, never an administrator, and change its password regularly.

What the WebApp does to limit the damage, for `token` and `bearerToken` as well:

- Right after reading the deep link it removes `token`, `bearerToken` and the credentials of `verifyURL` from the address bar via `history.replaceState()`. The address bar, the back/forward entry of this tab and a bookmark or reload made afterwards then no longer contain them. A deep link with secrets therefore works only once; open the original link again to fetch the payload again.

  This cleans up only what happens *after* the page was loaded. The original link has already reached the web server delivering Chargy and any proxy in between, and their access logs keep it. Browsers usually record the original address in their global history and in the suggestions of the address bar when the page loads, and `replaceState()` does not remove that entry. Neither does it reach copies of the link in the clipboard, chats, mails or tickets.
- The payload is downloaded with `referrerPolicy: "no-referrer"`, so the target does not learn the address of the page that held the deep link.
- The credentials never appear in the file name or the source URL that Chargy shows for the loaded payload.

The WebApp will only download external payloads from URL prefixes explicitly allowed by a local `externalURLs.conf` file served next to `index.html`. The same file governs the second thing that fetches URLs from outside this installation: the `https` transports of a [charge transparency live link](#charge-transparency-live-links).

The file format is one rule per line:

```
# <URL-prefix> <max-payload-size-in-kbytes>
https://api.example.org/ctrs/ 100
```

Blank lines and lines starting with `#` are ignored. The requested `verifyURL` must start with one of the configured URL prefixes. Redirects are only accepted when the final URL still starts with the same allowed prefix.

An optional `mode` line decides what happens to a live link transport that **no** prefix covers:

```
mode strict
```

`mode open` (the default) offers such an origin to the user, once per origin and remembered. `mode strict` never offers and never polls it — only the listed prefixes and the installation's own origin reload, so a self-hosting operator's drivers are never asked a trust question they cannot judge. This shapes only whether Chargy *asks*; the `verifyURL` deep link knows no dialog at all and always requires a prefix here.

The size limit is enforced twice:

- If the server sends a `Content-Length` header larger than the configured limit, the download is rejected before reading the body.
- If the response is streamed without a usable `Content-Length`, the WebApp counts bytes while reading and aborts as soon as the configured limit is exceeded.

The generated build includes an empty template at `build/externalURLs.conf`. Production deployments should replace or extend this file with the allowed API prefixes.

### CORS

Because `verifyURL` downloads are performed by the user's browser, the target API must allow cross-origin requests from the WebApp origin. For the public deployment this means allowing:

```
Access-Control-Allow-Origin: https://chargy.charging.cloud
```

When `bearerToken` or [Basic Auth credentials](#http-basic-auth-an-easy-way-in-not-the-recommended-one) are used, the target API must also allow the `Authorization` request header, for example:

```
Access-Control-Allow-Headers: Authorization
```

The `Authorization` header makes the browser send a preflight `OPTIONS` request first, **without** the credentials. It has to be answered with a 2xx and the headers above; a backend that demands authentication for every request (SteVe's REST API, for example) answers it with 401 and the download fails. If the backend cannot be changed, a reverse proxy in front of it can answer the preflight itself and add the headers to the real answers. With nginx:

```nginx
location /api/v1/transactions/ {

    # The preflight carries no credentials: answer it here, never at the backend.
    if ($request_method = OPTIONS) {
        add_header Access-Control-Allow-Origin   "https://chargy.charging.cloud" always;
        add_header Access-Control-Allow-Methods  "GET, OPTIONS"                  always;
        add_header Access-Control-Allow-Headers  "Authorization"                 always;
        add_header Access-Control-Max-Age        "86400"                         always;
        add_header Vary                          "Origin"                        always;
        return 204;
    }

    # "always" also covers 401/404, so Chargy sees the status instead of a CORS error.
    add_header Access-Control-Allow-Origin  "https://chargy.charging.cloud" always;
    add_header Vary                         "Origin"                        always;

    proxy_pass http://127.0.0.1:8080;
}
```

`add_header` in a `location` replaces *all* `add_header` lines inherited from the `server` block (e.g. `Strict-Transport-Security`), so repeat those there. If the backend sends CORS headers of its own, remove them with `proxy_hide_header`, as a doubled `Access-Control-Allow-Origin` is rejected by the browser.

A live link endpoint has to allow the WebApp origin the same way, and one that expects a custom header has to answer the browser's `OPTIONS` preflight as well — with a 2xx, no redirect, no authentication required, and every header named in `Access-Control-Allow-Headers`. An `Access-Control-Max-Age` keeps a ten-second poll from paying for a preflight every single time.

The WebApp fetches external payloads without cookies (`credentials: "omit"`), so APIs should not require cookies or a browser login for these verification payload URLs. Prefer short-lived, unguessable URLs or backend-issued tokens when payloads are not public.

Tokens passed in URLs can appear in browser history, server logs and referrer logs. They should therefore be short-lived, scoped to a single payload and invalidated after use whenever possible.
