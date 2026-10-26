// Package apikit checks independently captured HTTP registrations against OpenAPI.
// It is test-only tooling, not a product runtime dependency.
package apikit

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"sort"
	"strings"
)

type Route struct {
	Method string `json:"method"`
	Path   string `json:"path"`
}

// Check compares both directions. Inventory must be captured at the router, not
// derived from the spec. Prefix limits the comparison to the product API surface.
func Check(spec, inventory []byte, prefix string) error {
	if prefix == "" || !strings.HasPrefix(prefix, "/") {
		return fmt.Errorf("invalid-prefix: expected an absolute API prefix")
	}
	if err := uniqueJSON(spec); err != nil {
		return fmt.Errorf("invalid-openapi: %w", err)
	}
	if err := uniqueJSON(inventory); err != nil {
		return fmt.Errorf("invalid-inventory: %w", err)
	}
	var doc struct {
		OpenAPI string                                `json:"openapi"`
		Paths   map[string]map[string]json.RawMessage `json:"paths"`
	}
	if err := json.Unmarshal(spec, &doc); err != nil {
		return fmt.Errorf("invalid-openapi: %w", err)
	}
	if !strings.HasPrefix(doc.OpenAPI, "3.1.") || doc.Paths == nil {
		return fmt.Errorf("invalid-openapi: OpenAPI 3.1 paths required")
	}
	var routes []Route
	if err := json.Unmarshal(inventory, &routes); err != nil {
		return fmt.Errorf("invalid-inventory: %w", err)
	}
	served, described := map[string]bool{}, map[string]bool{}
	inside := func(p string) bool { return p == prefix || strings.HasPrefix(p, strings.TrimSuffix(prefix, "/")+"/") }
	methods := map[string]bool{"get": true, "put": true, "post": true, "delete": true, "options": true, "head": true, "patch": true, "trace": true}
	for _, route := range routes {
		if route.Method == "" || !strings.HasPrefix(route.Path, "/") || !methods[strings.ToLower(route.Method)] {
			return fmt.Errorf("invalid-inventory: explicit HTTP method and absolute path required")
		}
		if overlapsPrefix(route.Path, prefix) && (strings.HasSuffix(route.Path, "/") || strings.Contains(route.Path, "...}") || !inside(route.Path)) {
			return fmt.Errorf("route-drift: overlapping wildcard or subtree %s %s", strings.ToUpper(route.Method), route.Path)
		}
		if inside(route.Path) {
			key := strings.ToUpper(route.Method) + " " + route.Path
			if served[key] {
				return fmt.Errorf("invalid-inventory: duplicate %s", key)
			}
			served[key] = true
		}
	}
	for p, item := range doc.Paths {
		if !inside(p) {
			continue
		}
		for method, operation := range item {
			if methods[method] && string(operation) != "null" {
				described[strings.ToUpper(method)+" "+p] = true
			}
		}
	}
	if len(served) == 0 || len(described) == 0 {
		return fmt.Errorf("route-drift: empty API inventory or specification")
	}
	var drift []string
	for key := range served {
		if !described[key] {
			drift = append(drift, "undocumented "+key)
		}
	}
	for key := range described {
		if !served[key] {
			drift = append(drift, "unserved "+key)
		}
	}
	sort.Strings(drift)
	if len(drift) > 0 {
		return fmt.Errorf("route-drift: %s", strings.Join(drift, "; "))
	}
	return nil
}

func overlapsPrefix(pattern, prefix string) bool {
	if pattern == "/" {
		return strings.HasPrefix(prefix, "/")
	}
	parts := strings.Split(strings.Trim(pattern, "/"), "/")
	wanted := strings.Split(strings.Trim(prefix, "/"), "/")
	for i, part := range parts {
		if i >= len(wanted) {
			return true
		}
		if strings.HasPrefix(part, "{") && strings.HasSuffix(part, "...}") {
			return true
		}
		if part == "{$}" || (part != wanted[i] && !(strings.HasPrefix(part, "{") && strings.HasSuffix(part, "}"))) {
			return false
		}
	}
	return len(parts) >= len(wanted) || strings.HasSuffix(pattern, "/")
}

func uniqueJSON(data []byte) error {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()
	var value func() error
	value = func() error {
		token, err := decoder.Token()
		if err != nil {
			return err
		}
		delimiter, nested := token.(json.Delim)
		if !nested {
			return nil
		}
		switch delimiter {
		case '{':
			keys := map[string]bool{}
			for decoder.More() {
				token, err := decoder.Token()
				if err != nil {
					return err
				}
				key, ok := token.(string)
				if !ok {
					return fmt.Errorf("expected JSON member name")
				}
				if keys[key] {
					return fmt.Errorf("duplicate JSON member %q", key)
				}
				keys[key] = true
				if err := value(); err != nil {
					return err
				}
			}
		case '[':
			for decoder.More() {
				if err := value(); err != nil {
					return err
				}
			}
		default:
			return fmt.Errorf("unexpected JSON delimiter %q", delimiter)
		}
		_, err = decoder.Token()
		return err
	}
	if err := value(); err != nil {
		return err
	}
	if _, err := decoder.Token(); err != io.EOF {
		return fmt.Errorf("trailing JSON data")
	}
	return nil
}
