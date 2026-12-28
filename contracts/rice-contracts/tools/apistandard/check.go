package apistandard

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/moabualruz/rice-contracts/conformance"
	"github.com/moabualruz/rice-contracts/tools/apikit"
)

const profileVersion = "1.0.0"

var fieldKinds = map[string]string{"id": "string", "name": "string", "state": "string", "createdAt": "time", "enabled": "bool", "count": "number"}
var filterTerm = regexp.MustCompile(`^([A-Za-z][A-Za-z0-9_.]*)\s*(<=|>=|!=|=|<|>)\s*(.+)$`)
var numberLiteral = regexp.MustCompile(`^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$`)

func Check(root string) error {
	if err := checkProfileIntegrity(root); err != nil {
		return err
	}
	profile, err := readJSON(filepath.Join(root, "api-standard/v1/profile.json"))
	if err != nil {
		return err
	}
	var meta struct {
		Profile    string `json:"profile"`
		Version    string `json:"version"`
		OpenAPI    string `json:"openapi"`
		JSONSchema string `json:"jsonSchema"`
		Spectral   struct {
			Package string `json:"package"`
			Version string `json:"version"`
			Ruleset string `json:"ruleset"`
		} `json:"spectral"`
	}
	if err := json.Unmarshal(profile, &meta); err != nil || meta.Profile != "api-standard/v1" || meta.Version != profileVersion || meta.OpenAPI != "3.1.2" || meta.JSONSchema != "2020-12" || meta.Spectral.Package != "@stoplight/spectral-cli" || meta.Spectral.Version != "6.17.0" || meta.Spectral.Ruleset != "spectral:oas" {
		return errors.New("api-standard: profile metadata is missing or unsupported")
	}
	if err := checkProblems(root); err != nil {
		return err
	}
	if err := checkCacheClasses(root); err != nil {
		return err
	}
	if err := checkSchemas(root); err != nil {
		return err
	}
	if err := checkToolLock(root); err != nil {
		return err
	}
	if err := checkVectors(root); err != nil {
		return err
	}
	if err := checkRouteManifest(root); err != nil {
		return err
	}
	if err := checkOpenAPIFixtures(root); err != nil {
		return err
	}
	return nil
}

func readJSON(path string) ([]byte, error) {
	b, err := os.ReadFile(path) // #nosec G304 -- a JSON file in the checkout that the caller names
	if err != nil {
		return nil, fmt.Errorf("api-standard: required file unavailable: %s", filepath.Base(path))
	}
	var v any
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.UseNumber()
	if err := dec.Decode(&v); err != nil {
		return nil, fmt.Errorf("api-standard: malformed JSON: %s", filepath.Base(path))
	}
	if err := dec.Decode(&v); err != io.EOF {
		return nil, fmt.Errorf("api-standard: trailing JSON: %s", filepath.Base(path))
	}
	return b, nil
}

type problemType struct {
	Code    string   `json:"code"`
	Status  int      `json:"status"`
	Title   string   `json:"title"`
	Detail  string   `json:"detail"`
	Headers []string `json:"headers"`
}

// Match api-standard/v1/schemas/problem.schema.json before using codes as filenames.
var problemCode = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

func readProblemRegistry(root string) (string, []problemType, error) {
	b, err := readJSON(filepath.Join(root, "api-standard/v1/problems.json"))
	if err != nil {
		return "", nil, err
	}
	var registry struct {
		Version  string        `json:"version"`
		BaseType string        `json:"baseType"`
		Types    []problemType `json:"types"`
	}
	if json.Unmarshal(b, &registry) != nil || registry.Version != profileVersion || !strings.HasSuffix(registry.BaseType, "/docs/api/problems/") || len(registry.Types) != 14 {
		return "", nil, errors.New("api-standard: invalid problem type registry")
	}
	seen := map[string]bool{}
	for _, p := range registry.Types {
		if !problemCode.MatchString(p.Code) || p.Title == "" || p.Detail == "" || p.Status < 400 || p.Status > 599 || seen[p.Code] {
			return "", nil, errors.New("api-standard: invalid or duplicate problem type")
		}
		seen[p.Code] = true
	}
	return registry.BaseType, registry.Types, nil
}

func problemDocument(baseType string, problem problemType) []byte {
	headers := []string{"`Cache-Control: no-store`"}
	for _, name := range problem.Headers {
		headers = append(headers, "`"+name+"`")
	}
	return []byte(fmt.Sprintf("# %s\n\nCode: `%s`\n\nHTTP status: `%d`\n\nType: <%s%s.md>\n\nRequired response headers: %s\n\n%s\n\nEvery response uses `application/problem+json`, includes a safe `detail`, an `instance`, and a non-secret `correlation_id`. The `status` member equals the HTTP status. Clients branch on the type URI or code, not translated detail text. Do not automatically fetch this documentation URI.\n", problem.Title, problem.Code, problem.Status, baseType, problem.Code, strings.Join(headers, ", "), problem.Detail))
}

func WriteProblemDocs(root string) (int, error) {
	baseType, problems, err := readProblemRegistry(root)
	if err != nil {
		return 0, err
	}
	repo, err := os.OpenRoot(root)
	if err != nil {
		return 0, err
	}
	defer repo.Close()
	const dir = "docs/api/problems"
	if err := repo.MkdirAll(dir, 0o755); err != nil {
		return 0, fmt.Errorf("api-standard: create problem documentation directory: %w", err)
	}
	for _, problem := range problems {
		path := filepath.Join(dir, problem.Code+".md")
		if err := repo.WriteFile(path, problemDocument(baseType, problem), 0o644); err != nil {
			return 0, fmt.Errorf("api-standard: write problem documentation: %s", problem.Code)
		}
	}
	return len(problems), nil
}

func checkProblems(root string) error {
	baseType, problems, err := readProblemRegistry(root)
	if err != nil {
		return err
	}
	repo, err := os.OpenRoot(root)
	if err != nil {
		return err
	}
	defer repo.Close()
	for _, problem := range problems {
		path := filepath.Join("docs/api/problems", problem.Code+".md")
		actual, err := repo.ReadFile(path)
		if err != nil || !bytes.Equal(actual, problemDocument(baseType, problem)) {
			return fmt.Errorf("api-standard: problem documentation is missing or stale: %s", problem.Code)
		}
	}
	return nil
}

func checkCacheClasses(root string) error {
	b, err := readJSON(filepath.Join(root, "api-standard/v1/cache-classes.json"))
	if err != nil {
		return err
	}
	var doc struct {
		Version string `json:"version"`
		Classes map[string]struct {
			CacheControl string `json:"cacheControl"`
		} `json:"classes"`
	}
	if json.Unmarshal(b, &doc) != nil || doc.Version != profileVersion || len(doc.Classes) != 6 {
		return errors.New("api-standard: invalid cache class registry")
	}
	want := map[string]string{
		"mutable-authorized":  "private, no-cache, must-revalidate",
		"mutable-public":      "public, max-age=0, must-revalidate",
		"public-immutable":    "public, max-age=31536000, immutable",
		"protected-immutable": "private, no-cache, must-revalidate",
		"public-metadata":     "public, max-age=300, must-revalidate",
		"no-store":            "no-store",
	}
	for name, header := range want {
		if got := doc.Classes[name].CacheControl; got != header {
			return fmt.Errorf("api-standard: cache class %s has an invalid policy", name)
		}
	}
	return nil
}

func checkToolLock(root string) error {
	for _, path := range []string{"api-standard/v1/package.json", "api-standard/v1/package-lock.json"} {
		if _, err := readJSON(filepath.Join(root, path)); err != nil {
			return err
		}
	}
	b, _ := os.ReadFile(filepath.Join(root, "api-standard/v1/package-lock.json")) // #nosec G304 -- a file with a fixed name in the checkout that the caller names
	var lock struct {
		Packages map[string]struct {
			DevDependencies map[string]string `json:"devDependencies"`
		} `json:"packages"`
	}
	if json.Unmarshal(b, &lock) != nil || lock.Packages[""].DevDependencies["@stoplight/spectral-cli"] != "6.17.0" {
		return errors.New("api-standard: pinned Spectral package lock is missing")
	}
	return nil
}

func checkSchemas(root string) error {
	contracts, err := conformance.OpenDir(filepath.Join(root, "api-standard/v1"))
	if err != nil {
		return fmt.Errorf("api-standard: compile profile schemas: %w", err)
	}
	cases := []struct {
		schema  string
		valid   []byte
		invalid []byte
	}{
		{"list-page.schema.json", []byte(`{"items":[{"id":"a"}],"next_page_token":"opaque"}`), []byte(`{"items":[],"next_page_token":"","total":0}`)},
		{"list-parameters.schema.json", []byte(`{"page_size":0,"page_token":"","order_by":"name desc"}`), []byte(`{"offset":10}`)},
		{"problem.schema.json", []byte(`{"type":"https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/invalid-argument.md","title":"Invalid argument","status":400,"detail":"The request is invalid.","instance":"/api/v1/widgets","code":"invalid-argument","correlation_id":"fixture"}`), []byte(`{"type":"urn:problem","title":"Bad","status":700,"detail":"bad","instance":"/widgets","code":"Bad Code","correlation_id":"fixture"}`)},
		{"cache-class.schema.json", []byte(`"no-store"`), []byte(`"unbounded"`)},
	}
	for _, tc := range cases {
		if err := contracts.Validate(tc.schema, tc.valid); err != nil {
			return fmt.Errorf("api-standard: valid %s fixture rejected: %w", tc.schema, err)
		}
		if err := contracts.Validate(tc.schema, tc.invalid); err == nil {
			return fmt.Errorf("api-standard: invalid %s fixture accepted", tc.schema)
		}
	}
	manifest, err := os.ReadFile(filepath.Join(root, "api-standard/v1/route-manifest.json")) // #nosec G304 -- a file with a fixed name in the checkout that the caller names
	if err != nil {
		return errors.New("api-standard: route manifest is unavailable")
	}
	if err := contracts.Validate("route-manifest.schema.json", manifest); err != nil {
		return fmt.Errorf("api-standard: route manifest schema rejected: %w", err)
	}
	invalidManifest := []byte(`{"profileVersion":"1.0.0","profileDigest":"0000000000000000000000000000000000000000000000000000000000000000","routes":[{"method":"GET","path":"/api/v1/widgets"}]}`)
	if err := contracts.Validate("route-manifest.schema.json", invalidManifest); err == nil {
		return errors.New("api-standard: incomplete route classification accepted")
	}
	return nil
}

func checkVectors(root string) error {
	b, err := readJSON(filepath.Join(root, "api-standard/v1/fixtures/list-cases.json"))
	if err != nil {
		return err
	}
	var cases struct {
		Version string `json:"version"`
		Valid   []struct {
			Name            string         `json:"name"`
			Input           map[string]any `json:"input"`
			PageSize        int            `json:"pageSize"`
			NormalizedOrder []string       `json:"normalizedOrder"`
			Response        map[string]any `json:"response"`
			Terminal        bool           `json:"terminal"`
		} `json:"valid"`
		Invalid []struct {
			Name  string         `json:"name"`
			Input map[string]any `json:"input"`
			Code  string         `json:"code"`
		} `json:"invalid"`
	}
	if json.Unmarshal(b, &cases) != nil || cases.Version != profileVersion || len(cases.Valid) < 6 || len(cases.Invalid) < 8 {
		return errors.New("api-standard: list golden vectors are incomplete")
	}
	for _, tc := range cases.Valid {
		if tc.Name == "" {
			return errors.New("api-standard: unnamed valid list vector")
		}
		if len(tc.Input) != 0 {
			if _, err := parseQuery(tc.Input); err != nil {
				return fmt.Errorf("api-standard: valid vector %s refused: %v", tc.Name, err)
			}
		}
		if tc.PageSize != 0 {
			got, err := PageSize(tc.Input["page_size"])
			if err != nil || got != tc.PageSize {
				return fmt.Errorf("api-standard: page size vector %s failed", tc.Name)
			}
		}
		if tc.NormalizedOrder != nil {
			got, err := OrderBy(stringValue(tc.Input["order_by"]), fieldKinds, "id")
			if err != nil || !equalStrings(got, tc.NormalizedOrder) {
				return fmt.Errorf("api-standard: order vector %s failed", tc.Name)
			}
		}
		if tc.Response != nil {
			if err := ListPage(tc.Response); err != nil {
				return fmt.Errorf("api-standard: page vector %s failed: %v", tc.Name, err)
			}
			_, hasToken := tc.Response["next_page_token"]
			if !hasToken || tc.Terminal != (tc.Response["next_page_token"] == "") {
				return fmt.Errorf("api-standard: terminal token vector %s failed", tc.Name)
			}
		}
	}
	for _, tc := range cases.Invalid {
		if tc.Name == "" || tc.Code != "invalid-argument" {
			return errors.New("api-standard: invalid vector has no expected problem code")
		}
		if _, err := parseQuery(tc.Input); err == nil {
			return fmt.Errorf("api-standard: invalid list vector accepted: %s", tc.Name)
		}
	}
	return nil
}

func checkRouteManifest(root string) error {
	manifest, err := readJSON(filepath.Join(root, "api-standard/v1/route-manifest.json"))
	if err != nil {
		return err
	}
	var doc struct {
		ProfileVersion string `json:"profileVersion"`
		ProfileDigest  string `json:"profileDigest"`
		Routes         []struct {
			Method         string `json:"method"`
			Path           string `json:"path"`
			OperationID    string `json:"operationId"`
			EnabledWhen    string `json:"enabledWhen"`
			CacheClass     string `json:"cacheClass"`
			OperationClass string `json:"operationClass"`
			Mount          string `json:"mount"`
			Transport      string `json:"transport"`
		} `json:"routes"`
	}
	if json.Unmarshal(manifest, &doc) != nil || doc.ProfileVersion != profileVersion || len(doc.ProfileDigest) != 64 || len(doc.Routes) == 0 {
		return errors.New("api-standard: route manifest is missing profile binding or routes")
	}
	sums, err := os.ReadFile(filepath.Join(root, "api-standard/v1/SHA256SUMS")) // #nosec G304 -- a file with a fixed name in the checkout that the caller names
	if err != nil {
		return errors.New("api-standard: integrity manifest is unavailable")
	}
	profileHash := sha256.Sum256(sums)
	if doc.ProfileDigest != hex.EncodeToString(profileHash[:]) {
		return errors.New("api-standard: route manifest profile digest differs")
	}
	for _, route := range doc.Routes {
		if route.Method == "" || route.Path == "" || route.OperationID == "" || route.EnabledWhen == "" || route.CacheClass == "" || route.OperationClass == "" || route.Mount == "" || route.Transport == "" {
			return errors.New("api-standard: route is missing classification")
		}
	}
	routes := make([]apikit.Route, 0, len(doc.Routes))
	for _, route := range doc.Routes {
		routes = append(routes, apikit.Route{Method: route.Method, Path: route.Path})
	}
	raw, _ := json.Marshal(routes)
	spec, err := readJSON(filepath.Join(root, "api-standard/v1/components.openapi.json"))
	if err != nil {
		return err
	}
	var version struct {
		OpenAPI string `json:"openapi"`
		Paths   map[string]map[string]struct {
			OperationID    string `json:"operationId"`
			OperationClass string `json:"x-rice-operation-class"`
			CacheClass     string `json:"x-rice-cache-class"`
		} `json:"paths"`
	}
	if json.Unmarshal(spec, &version) != nil || version.OpenAPI != "3.1.2" {
		return errors.New("api-standard: OpenAPI 3.1.2 is required")
	}
	for _, route := range doc.Routes {
		operation, ok := version.Paths[route.Path][strings.ToLower(route.Method)]
		if !ok || operation.OperationID != route.OperationID || operation.OperationClass != route.OperationClass || operation.CacheClass != route.CacheClass {
			return fmt.Errorf("api-standard: route classification differs from OpenAPI: %s %s", route.Method, route.Path)
		}
	}
	if err := apikit.Check(spec, raw, "/api/v1"); err != nil {
		return fmt.Errorf("api-standard: %w", err)
	}
	return nil
}

func PageSize(v any) (int, error) {
	if v == nil {
		return 50, nil
	}
	var n int64
	switch x := v.(type) {
	case json.Number:
		parsed, err := strconv.ParseInt(string(x), 10, 64)
		if err != nil {
			var numberError *strconv.NumError
			if errors.As(err, &numberError) && numberError.Err == strconv.ErrRange && !strings.HasPrefix(string(x), "-") {
				return 200, nil
			}
			return 0, errors.New("invalid-argument")
		}
		n = parsed
	case int:
		n = int64(x)
	case int64:
		n = x
	case float64:
		if math.IsNaN(x) || math.IsInf(x, 0) || math.Trunc(x) != x || x < 0 {
			return 0, errors.New("invalid-argument")
		}
		if x > 200 {
			return 200, nil
		}
		n = int64(x)
	default:
		return 0, errors.New("invalid-argument")
	}
	if n < 0 {
		return 0, errors.New("invalid-argument")
	}
	if n == 0 {
		return 50, nil
	}
	if n > 200 {
		return 200, nil
	}
	return int(n), nil
}

func PageToken(token string) error {
	if len(token) > 4096 {
		return errors.New("invalid-page-token")
	}
	return nil
}

func OrderBy(input string, fields map[string]string, uniqueKey string) ([]string, error) {
	if len(input) > 512 {
		return nil, errors.New("invalid-argument")
	}
	if strings.TrimSpace(input) == "" {
		return []string{uniqueKey + " asc"}, nil
	}
	parts := strings.Split(input, ",")
	if len(parts) > 3 {
		return nil, errors.New("invalid-argument")
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(parts)+1)
	for _, part := range parts {
		bits := strings.Fields(part)
		if len(bits) < 1 || len(bits) > 2 {
			return nil, errors.New("invalid-argument")
		}
		field := bits[0]
		if _, ok := fields[field]; !ok || seen[field] {
			return nil, errors.New("invalid-argument")
		}
		seen[field] = true
		direction := "asc"
		if len(bits) == 2 {
			direction = strings.ToLower(bits[1])
		}
		if direction != "asc" && direction != "desc" {
			return nil, errors.New("invalid-argument")
		}
		out = append(out, field+" "+direction)
	}
	if !seen[uniqueKey] {
		out = append(out, uniqueKey+" asc")
	}
	return out, nil
}

func ValidateFilter(input string, fields map[string]string) error {
	if len(input) > 4096 {
		return errors.New("invalid-argument")
	}
	if strings.TrimSpace(input) == "" {
		return nil
	}
	terms, err := FilterTerms(input)
	if err != nil {
		return err
	}
	for _, term := range terms {
		match := filterTerm.FindStringSubmatch(strings.TrimSpace(term))
		if match == nil {
			return errors.New("invalid-argument")
		}
		kind, ok := fields[match[1]]
		if !ok {
			return errors.New("invalid-argument")
		}
		op, literal := match[2], strings.TrimSpace(match[3])
		if kind == "string" {
			var value string
			if (op != "=" && op != "!=") || json.Unmarshal([]byte(literal), &value) != nil {
				return errors.New("invalid-argument")
			}
		} else if kind == "bool" {
			if (op != "=" && op != "!=") || (literal != "true" && literal != "false") {
				return errors.New("invalid-argument")
			}
		} else if kind == "number" {
			if !numberLiteral.MatchString(literal) {
				return errors.New("invalid-argument")
			}
			value, err := strconv.ParseFloat(literal, 64)
			if err != nil || math.IsInf(value, 0) || math.IsNaN(value) {
				return errors.New("invalid-argument")
			}
		} else if kind == "time" {
			var value string
			if json.Unmarshal([]byte(literal), &value) != nil {
				return errors.New("invalid-argument")
			}
			if _, err := time.Parse(time.RFC3339Nano, value); err != nil {
				return errors.New("invalid-argument")
			}
		} else {
			return errors.New("invalid-argument")
		}
	}
	return nil
}

// FilterTerms splits the supported AND conjunction while preserving quoted literals.
func FilterTerms(input string) ([]string, error) {
	var terms []string
	start := 0
	quoted, escaped := false, false
	for i := 0; i < len(input); i++ {
		if quoted {
			if escaped {
				escaped = false
				continue
			}
			if input[i] == '\\' {
				escaped = true
				continue
			}
			if input[i] == '"' {
				quoted = false
			}
			continue
		}
		if input[i] == '"' {
			quoted = true
			continue
		}
		if strings.HasPrefix(input[i:], " AND ") {
			terms = append(terms, input[start:i])
			i += len(" AND ") - 1
			start = i + 1
		}
	}
	if quoted || escaped {
		return nil, errors.New("invalid-argument")
	}
	terms = append(terms, input[start:])
	return terms, nil
}

func parseQuery(input map[string]any) (int, error) {
	for key := range input {
		switch key {
		case "page_size", "page_token", "filter", "order_by":
		default:
			return 0, errors.New("invalid-argument")
		}
	}
	size, err := PageSize(input["page_size"])
	if err != nil {
		return 0, err
	}
	if token, ok := input["page_token"].(string); ok {
		if err := PageToken(token); err != nil {
			return 0, err
		}
	} else if input["page_token"] != nil {
		return 0, errors.New("invalid-page-token")
	}
	if filter, ok := input["filter"].(string); ok {
		if err := ValidateFilter(filter, fieldKinds); err != nil {
			return 0, err
		}
	} else if input["filter"] != nil {
		return 0, errors.New("invalid-argument")
	}
	if order, ok := input["order_by"].(string); ok {
		if _, err := OrderBy(order, fieldKinds, "id"); err != nil {
			return 0, err
		}
	} else if input["order_by"] != nil {
		return 0, errors.New("invalid-argument")
	}
	return size, nil
}

func ListPage(value map[string]any) error {
	if len(value) != 2 {
		return errors.New("invalid-argument")
	}
	items, ok := value["items"].([]any)
	if !ok {
		return errors.New("invalid-argument")
	}
	for _, item := range items {
		if _, ok := item.(map[string]any); !ok {
			return errors.New("invalid-argument")
		}
	}
	token, ok := value["next_page_token"].(string)
	if !ok {
		return errors.New("invalid-argument")
	}
	return PageToken(token)
}

func stringValue(value any) string { v, _ := value.(string); return v }
func equalStrings(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func profileDigests(root string) (map[string]string, error) {
	repo, err := os.OpenRoot(root)
	if err != nil {
		return nil, err
	}
	defer repo.Close()
	profile, err := repo.OpenRoot("api-standard/v1")
	if err != nil {
		return nil, err
	}
	defer profile.Close()

	files := make(map[string]string)
	err = fs.WalkDir(profile.FS(), ".", func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			if entry.Name() == "node_modules" {
				return fs.SkipDir
			}
			return nil
		}
		if !entry.Type().IsRegular() {
			return errors.New("api-standard: expected a regular profile file")
		}
		switch entry.Name() {
		case "SHA256SUMS", "route-manifest.json", "route-manifest.sha256":
			return nil
		}
		data, err := profile.ReadFile(filepath.FromSlash(name))
		if err != nil {
			return err
		}
		digest := sha256.Sum256(data)
		files["api-standard/v1/"+name] = hex.EncodeToString(digest[:])
		return nil
	})
	return files, err
}

func WriteIntegrity(root string) (string, error) {
	profileRoot := filepath.Join(root, "api-standard/v1")
	files, err := profileDigests(root)
	if err != nil {
		return "", fmt.Errorf("api-standard: enumerate profile files: %w", err)
	}
	entries := make([]string, 0, len(files))
	for name, digest := range files {
		entries = append(entries, digest+"  "+name)
	}
	sort.Strings(entries)
	sums := []byte(strings.Join(entries, "\n") + "\n")
	if err := os.WriteFile(filepath.Join(profileRoot, "SHA256SUMS"), sums, 0o644); err != nil { // #nosec G306 -- a file of the published profile, everybody may read it
		return "", fmt.Errorf("api-standard: write integrity manifest: %w", err)
	}
	profileDigest := sha256.Sum256(sums)
	routePath := filepath.Join(profileRoot, "route-manifest.json")
	data, err := os.ReadFile(routePath) // #nosec G304 -- a file with a fixed name in the checkout that the caller names
	if err != nil {
		return "", fmt.Errorf("api-standard: read route manifest: %w", err)
	}
	var route map[string]any
	if json.Unmarshal(data, &route) != nil {
		return "", errors.New("api-standard: malformed route manifest")
	}
	route["profileDigest"] = hex.EncodeToString(profileDigest[:])
	routeBytes, err := json.MarshalIndent(route, "", "  ")
	if err != nil {
		return "", fmt.Errorf("api-standard: encode route manifest: %w", err)
	}
	routeBytes = append(routeBytes, '\n')
	if err := os.WriteFile(routePath, routeBytes, 0o644); err != nil { // #nosec G306 -- a file of the published profile, everybody may read it
		return "", fmt.Errorf("api-standard: write route manifest: %w", err)
	}
	routeDigest := sha256.Sum256(routeBytes)
	routeHash := fmt.Sprintf("%s  api-standard/v1/route-manifest.json\n", hex.EncodeToString(routeDigest[:]))
	if err := os.WriteFile(filepath.Join(profileRoot, "route-manifest.sha256"), []byte(routeHash), 0o644); err != nil { // #nosec G306 -- a file of the published profile, everybody may read it
		return "", fmt.Errorf("api-standard: write route manifest digest: %w", err)
	}
	return hex.EncodeToString(profileDigest[:]), nil
}
