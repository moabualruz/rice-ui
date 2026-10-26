# Method not allowed

Code: `method-not-allowed`

HTTP status: `405`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/method-not-allowed.md>

Required response headers: `Cache-Control: no-store`, `Allow`

The resource does not support the requested HTTP method.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
