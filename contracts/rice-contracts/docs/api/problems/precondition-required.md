# Precondition required

Code: `precondition-required`

HTTP status: `428`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/precondition-required.md>

Required response headers: `Cache-Control: no-store`

The operation requires a strong version precondition.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
