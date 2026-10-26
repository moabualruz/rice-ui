# Conflict

Code: `conflict`

HTTP status: `409`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/conflict.md>

Required response headers: `Cache-Control: no-store`

The request conflicts with the current resource or operation state.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
