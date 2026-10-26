# Permission denied

Code: `permission-denied`

HTTP status: `403`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/permission-denied.md>

Required response headers: `Cache-Control: no-store`

The authenticated caller is not permitted to perform this operation.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
