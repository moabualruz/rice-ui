# Payload too large

Code: `payload-too-large`

HTTP status: `413`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/payload-too-large.md>

Required response headers: `Cache-Control: no-store`

The request body exceeds the documented size limit.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
