# Precondition failed

Code: `precondition-failed`

HTTP status: `412`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/precondition-failed.md>

Required response headers: `Cache-Control: no-store`

A supplied strong version precondition does not match the current representation.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
