Test fixtures for `src/import.ts`. `variables-local.json` is written by hand from the documented response
schema of the Figma REST API `GET /v1/files/:file_key/variables/local`
(https://developers.figma.com/docs/rest-api/variables-endpoints/), not captured from a live file: the endpoint is
available to full members of Enterprise organizations only. `mapping.json` places the Color collection's Light and
Dark modes under the rice palettes.
