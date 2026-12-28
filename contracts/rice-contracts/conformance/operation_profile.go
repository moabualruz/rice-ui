package conformance

import (
	"encoding/json"
	"net/url"
	"strconv"
	"strings"
)

// SchemaReference identifies a schema within a producer's catalog namespace.
// Digest binds versionRange to the JCS bytes at Ref, not to an SDK or build version.
type SchemaReference struct {
	Ref          string        `json:"ref"`
	Digest       string        `json:"digest,omitempty"`
	VersionRange *VersionRange `json:"versionRange,omitempty"`
}

// ProfileOperation is an operation's required or advertised request and result contracts.
type ProfileOperation struct {
	Name    string          `json:"name"`
	Request SchemaReference `json:"request"`
	Result  SchemaReference `json:"result"`
}

// OperationProfile is a consumer's api/v1/operation-profile, not engine or SDK capabilities.
type OperationProfile struct {
	Schema     string             `json:"schema"`
	Product    string             `json:"product"`
	APIRange   VersionRange       `json:"apiRange"`
	Operations []ProfileOperation `json:"operations"`
}

// OperationCatalog is the projection of api/v1/operation-catalog used by comparison.
// Other catalog descriptor fields remain owned and validated by the existing catalog schema.
type OperationCatalog struct {
	Schema  string `json:"schema"`
	Product struct {
		Name    string `json:"name"`
		Version string `json:"version"`
	} `json:"product"`
	APIVersion string             `json:"apiVersion"`
	APIRange   *VersionRange      `json:"apiRange,omitempty"`
	Operations []ProfileOperation `json:"operations"`
}

// ProfileIssue is a fail-closed reason, scoped to the API or one operation side.
type ProfileIssue struct {
	Code      string `json:"code"`
	Operation string `json:"operation,omitempty"`
	Side      string `json:"side,omitempty"`
}

// OperationComparison records the same highest-shared selections as discovery negotiation.
type OperationComparison struct {
	Name    string          `json:"name"`
	Request *ContractResult `json:"request"`
	Result  *ContractResult `json:"result"`
}

// ProfileComparison is compatible only with no issues. Both unknown and incompatible refuse use.
type ProfileComparison struct {
	State      string                `json:"state"`
	API        *ContractResult       `json:"api"`
	Operations []OperationComparison `json:"operations"`
	Issues     []ProfileIssue        `json:"issues"`
}

// CompareOperationProfile compares decoded contract data without I/O or execution.
// Validate complete JSON inputs against their schemas before decoding these projections.
// documents is a caller-supplied, product-scoped map keyed by the exact document part of each
// ref ("" for a fragment-only ref). No missing document is fetched. Schema ranges must be explicit
// producer assertions bound to actual schema digests; absent metadata is unknown, never inferred
// from apiVersion, a v1 path, OpenAPI info.version, engine profiles or SDK capability baselines.
// This checks declared version compatibility and identity, not structural schema evolution.
func CompareOperationProfile(required OperationProfile, producer OperationCatalog, documents map[string]json.RawMessage) ProfileComparison {
	r := ProfileComparison{State: "compatible", Operations: []OperationComparison{}, Issues: []ProfileIssue{}}
	issue := func(state, code, operation, side string) {
		r.Issues = append(r.Issues, ProfileIssue{Code: code, Operation: operation, Side: side})
		if r.State != "unknown" || state == "unknown" {
			r.State = state
		}
	}
	if required.Schema != "api/v1/operation-profile" || producer.Schema != "api/v1/operation-catalog" || required.Product == "" || producer.Product.Name == "" || len(required.Operations) == 0 || len(producer.Operations) == 0 {
		issue("unknown", "invalid-profile", "", "")
		return r
	}
	if required.Product != producer.Product.Name {
		issue("incompatible", "product-mismatch", "", "")
		return r
	}
	api := VersionRange{Min: producer.APIVersion, Max: producer.APIVersion}
	if producer.APIRange != nil {
		api = *producer.APIRange
	}
	if !required.APIRange.Valid() || !api.Valid() || !validVersion(producer.APIVersion) {
		issue("unknown", "invalid-api-range", "", "")
	} else if point := negotiateContract(api, VersionRange{Min: producer.APIVersion, Max: producer.APIVersion}); point.State != "compatible" {
		issue("unknown", "api-point-outside-range", "", "")
	} else {
		selected := negotiateContract(required.APIRange, api)
		r.API = &selected
		if selected.State != "compatible" {
			issue("incompatible", "api-range-disjoint", "", "")
		}
	}
	operations := map[string]ProfileOperation{}
	for _, op := range producer.Operations {
		if _, duplicate := operations[op.Name]; duplicate || op.Name == "" {
			issue("unknown", "invalid-operation-name", op.Name, "")
		}
		operations[op.Name] = op
	}
	seen := map[string]bool{}
	schemas := newSuppliedSchemas(documents)
	for _, want := range required.Operations {
		if seen[want.Name] || want.Name == "" {
			issue("unknown", "invalid-required-operation", want.Name, "")
			continue
		}
		seen[want.Name] = true
		have, ok := operations[want.Name]
		if !ok {
			issue("incompatible", "missing-operation", want.Name, "")
			continue
		}
		row := OperationComparison{Name: want.Name}
		for _, side := range []struct {
			name       string
			want, have SchemaReference
			result     **ContractResult
		}{
			{"request", want.Request, have.Request, &row.Request},
			{"result", want.Result, have.Result, &row.Result},
		} {
			fail := func(state, code string) { issue(state, code, want.Name, side.name) }
			if side.want.Ref == "" || side.have.Ref == "" {
				fail("unknown", "schema-identity-unknown")
				continue
			}
			if side.want.Ref != side.have.Ref {
				fail("incompatible", "schema-identity-mismatch")
				continue
			}
			schema, ok := schemas.resolve(side.have.Ref)
			if !ok {
				fail("unknown", "schema-unresolved")
				continue
			}
			digest, err := Digest(schema)
			if err != nil {
				fail("unknown", "schema-invalid")
				continue
			}
			if side.have.VersionRange == nil || side.want.VersionRange == nil {
				fail("unknown", "schema-version-unknown")
				continue
			}
			if !side.have.VersionRange.Valid() || !side.want.VersionRange.Valid() {
				fail("unknown", "invalid-schema-range")
				continue
			}
			if side.have.Digest == "" {
				fail("unknown", "schema-digest-unknown")
				continue
			}
			if side.have.Digest != digest || (side.want.Digest != "" && side.want.Digest != digest) {
				fail("incompatible", "schema-digest-mismatch")
				continue
			}
			selected := negotiateContract(*side.want.VersionRange, *side.have.VersionRange)
			*side.result = &selected
			if selected.State != "compatible" {
				fail("incompatible", "schema-range-disjoint")
			}
		}
		r.Operations = append(r.Operations, row)
	}
	return r
}

func checkOperationProfile(doc []byte) ([]Violation, error) {
	var profile OperationProfile
	if err := json.Unmarshal(doc, &profile); err != nil {
		return nil, err
	}
	var out []Violation
	if !profile.APIRange.Valid() {
		out = append(out, Violation{Location: "/apiRange", Keyword: "semantic"})
	}
	seen := map[string]bool{}
	for i, op := range profile.Operations {
		base := "/operations/" + strconv.Itoa(i)
		if seen[op.Name] {
			out = append(out, Violation{Location: base + "/name", Keyword: "semantic"})
		}
		seen[op.Name] = true
		for _, side := range []struct {
			name string
			ref  SchemaReference
		}{{"request", op.Request}, {"result", op.Result}} {
			if side.ref.VersionRange == nil || !side.ref.VersionRange.Valid() {
				out = append(out, Violation{Location: base + "/" + side.name + "/versionRange", Keyword: "semantic"})
			}
		}
	}
	return out, nil
}

// suppliedSchemas resolves only explicit JSON Pointers into supplied JSON, never a URI loader. A catalog points
// into one document hundreds of times, so a document is checked once and an object on the way is parsed once.
type suppliedSchemas struct {
	documents map[string]json.RawMessage
	valid     map[string]bool
	objects   map[string]map[string]json.RawMessage // by document and pointer; nil for what is not an object
}

func newSuppliedSchemas(documents map[string]json.RawMessage) *suppliedSchemas {
	return &suppliedSchemas{documents: documents, valid: map[string]bool{}, objects: map[string]map[string]json.RawMessage{}}
}

func (s *suppliedSchemas) object(at string, raw json.RawMessage) map[string]json.RawMessage {
	object, parsed := s.objects[at]
	if !parsed {
		if json.Unmarshal(raw, &object) != nil {
			object = nil
		}
		s.objects[at] = object
	}
	return object
}

func (s *suppliedSchemas) resolve(ref string) (json.RawMessage, bool) {
	document, fragment, _ := strings.Cut(ref, "#")
	raw, ok := s.documents[document]
	if !ok {
		return nil, false
	}
	valid, checked := s.valid[document]
	if !checked {
		_, err := Digest(raw)
		valid = err == nil
		s.valid[document] = valid
	}
	if !valid {
		return nil, false
	}
	at := document + "#"
	fragment, err := url.PathUnescape(fragment)
	if err != nil || (fragment != "" && !strings.HasPrefix(fragment, "/")) {
		return nil, false
	}
	if fragment != "" {
		for _, token := range strings.Split(fragment[1:], "/") {
			for i := 0; i < len(token); i++ {
				if token[i] == '~' {
					if i+1 >= len(token) || (token[i+1] != '0' && token[i+1] != '1') {
						return nil, false
					}
					i++
				}
			}
			object := s.object(at, raw)
			at += "/" + token
			token = strings.ReplaceAll(strings.ReplaceAll(token, "~1", "/"), "~0", "~")
			if object != nil {
				raw, ok = object[token]
			} else {
				var array []json.RawMessage
				index, err := strconv.Atoi(token)
				if err != nil || strconv.Itoa(index) != token || index < 0 || json.Unmarshal(raw, &array) != nil || index >= len(array) {
					return nil, false
				}
				raw, ok = array[index], true
			}
			if !ok {
				return nil, false
			}
		}
	}
	var value any
	if json.Unmarshal(raw, &value) != nil {
		return nil, false
	}
	switch value.(type) {
	case map[string]any, bool:
		return raw, true
	}
	return nil, false
}
