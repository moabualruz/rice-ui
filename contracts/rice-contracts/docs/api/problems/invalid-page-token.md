# Invalid page token

Code: `invalid-page-token`

HTTP status: `400`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/invalid-page-token.md>

Required response headers: `Cache-Control: no-store`

The page token is malformed, expired, or bound to a different collection query.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
