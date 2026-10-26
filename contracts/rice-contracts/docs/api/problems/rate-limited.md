# Rate limited

Code: `rate-limited`

HTTP status: `429`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/rate-limited.md>

Required response headers: `Cache-Control: no-store`, `Retry-After`

The caller has exceeded an operation limit and may retry later.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
