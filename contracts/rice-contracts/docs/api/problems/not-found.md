# Not found

Code: `not-found`

HTTP status: `404`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/not-found.md>

Required response headers: `Cache-Control: no-store`

The requested resource does not exist or its existence is intentionally hidden.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
