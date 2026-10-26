# Authentication required

Code: `unauthenticated`

HTTP status: `401`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/unauthenticated.md>

Required response headers: `Cache-Control: no-store`, `WWW-Authenticate`

The request does not include valid authentication credentials.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
