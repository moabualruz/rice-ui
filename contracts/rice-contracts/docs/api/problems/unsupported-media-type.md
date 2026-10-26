# Unsupported media type

Code: `unsupported-media-type`

HTTP status: `415`

Type: <https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/unsupported-media-type.md>

Required response headers: `Cache-Control: no-store`

The request media type is not supported by this operation.

Every response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.
