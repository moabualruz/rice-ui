package apistandard

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
)

func checkProfileIntegrity(root string) error {
	profileRoot := filepath.Join(root, "api-standard/v1")
	files := make(map[string]string)
	err := filepath.Walk(profileRoot, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		if info.IsDir() {
			if info.Name() == "node_modules" {
				return filepath.SkipDir
			}
			return nil
		}
		switch info.Name() {
		case "SHA256SUMS", "route-manifest.json", "route-manifest.sha256":
			return nil
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		digest := sha256.Sum256(data)
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		files[filepath.ToSlash(rel)] = hex.EncodeToString(digest[:])
		return nil
	})
	if err != nil {
		return errors.New("api-standard: cannot enumerate profile files")
	}
	sumsPath := filepath.Join(profileRoot, "SHA256SUMS")
	sums, err := os.ReadFile(sumsPath)
	if err != nil {
		return errors.New("api-standard: integrity manifest is unavailable")
	}
	for _, line := range strings.Split(strings.TrimSuffix(string(sums), "\n"), "\n") {
		if len(line) < 67 || line[64:66] != "  " {
			return errors.New("api-standard: malformed integrity manifest")
		}
		want, path := line[:64], line[66:]
		got, ok := files[path]
		if !ok || got != want {
			return fmt.Errorf("api-standard: integrity mismatch: %s", filepath.Base(path))
		}
		delete(files, path)
	}
	if len(files) != 0 {
		return errors.New("api-standard: integrity manifest does not cover every profile file")
	}
	profileDigest := sha256.Sum256(sums)
	manifestPath := filepath.Join(profileRoot, "route-manifest.json")
	manifest, err := readJSON(manifestPath)
	if err != nil {
		return err
	}
	var route struct {
		ProfileDigest string `json:"profileDigest"`
	}
	if err := json.Unmarshal(manifest, &route); err != nil || route.ProfileDigest != hex.EncodeToString(profileDigest[:]) {
		return errors.New("api-standard: route manifest profile digest differs")
	}
	routeDigest := sha256.Sum256(manifest)
	wantRouteDigest := fmt.Sprintf("%s  api-standard/v1/route-manifest.json\n", hex.EncodeToString(routeDigest[:]))
	routeDigestPath := filepath.Join(profileRoot, "route-manifest.sha256")
	routeDigestContents, err := os.ReadFile(routeDigestPath)
	if err != nil || string(routeDigestContents) != wantRouteDigest {
		return errors.New("api-standard: route manifest checksum differs")
	}
	return nil
}

func expectedSpectralRule(path string) string {
	switch filepath.ToSlash(path) {
	case "api-standard/v1/fixtures/invalid/missing-operation-profile.openapi.json":
		return "rice-operation-contract"
	case "api-standard/v1/fixtures/invalid/nonplural-resource-path.openapi.json":
		return "rice-resource-path"
	case "api-standard/v1/fixtures/invalid/missing-pagination.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/missing-problem-media.openapi.json":
		return "rice-problem-response"
	case "api-standard/v1/fixtures/invalid/incomplete-problem-schema.openapi.json":
		return "rice-problem-response"
	case "api-standard/v1/fixtures/invalid/response-range-problem.openapi.json":
		return "rice-problem-response"
	case "api-standard/v1/fixtures/invalid/missing-error-headers.openapi.json":
		return "rice-401-challenge"
	case "api-standard/v1/fixtures/invalid/missing-retry-after-503.openapi.json":
		return "rice-429-retry-after"
	case "api-standard/v1/fixtures/invalid/missing-cache-control.openapi.json":
		return "rice-success-cache-control"
	case "api-standard/v1/fixtures/invalid/wrong-cache-class-policy.openapi.json":
		return "rice-cache-policy"
	case "api-standard/v1/fixtures/invalid/error-cacheable.openapi.json":
		return "rice-cache-policy"
	case "api-standard/v1/fixtures/invalid/extra-list-page-property.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/non-object-list-items.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/required-list-input.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/constrained-page-size.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/pattern-list-page-property.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/prefix-list-item-schema.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/extra-list-page-required.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/nonempty-list-page-items.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/nonempty-next-page-token.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/composed-list-page-empty-restrictions.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/enum-list-page-values.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/const-list-page-value.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/dependent-required-list-page.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/property-names-list-page.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/dynamic-ref-list-page.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/constant-page-token.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/enumerated-filter.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/enumerated-order-by.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/formatted-page-token.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/dynamic-ref-list-page-items.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/dynamic-ref-list-page-token.openapi.json":
		return "rice-collection-list-envelope"
	case "api-standard/v1/fixtures/invalid/minimum-filter-length.openapi.json":
		return "rice-collection-list-inputs"
	case "api-standard/v1/fixtures/invalid/minimum-order-by-length.openapi.json":
		return "rice-collection-list-inputs"
	default:
		return ""
	}
}

func checkOpenAPIFixtures(root string) error {
	list := exec.Command("rg", "--files", "--null", "-g", "*.openapi.json")
	list.Dir = root
	output, err := list.Output()
	if err != nil {
		return errors.New("api-standard: cannot inventory OpenAPI artifacts")
	}
	var positive, negative []string
	for _, raw := range bytes.Split(output, []byte{0}) {
		if len(raw) == 0 {
			continue
		}
		path := filepath.ToSlash(string(raw))
		if strings.HasPrefix(path, "api-standard/v1/fixtures/invalid/") {
			if expectedSpectralRule(path) == "" {
				return fmt.Errorf("api-standard: unclassified negative OpenAPI fixture: %s", filepath.Base(path))
			}
			negative = append(negative, path)
		} else {
			positive = append(positive, path)
		}
	}
	if len(positive) == 0 || len(negative) == 0 {
		return errors.New("api-standard: OpenAPI artifact inventory is empty")
	}
	sort.Strings(positive)
	sort.Strings(negative)
	spectral := filepath.Join(root, "api-standard/v1/node_modules/.bin/spectral")
	ruleset := "api-standard/v1/spectral.yaml"
	lint := func(paths ...string) ([]byte, error) {
		args := []string{"lint", "--ruleset", ruleset, "--fail-severity", "error", "--fail-on-unmatched-globs"}
		args = append(args, paths...)
		cmd := exec.Command(spectral, args...)
		cmd.Dir = root
		return cmd.CombinedOutput()
	}
	if _, err := lint(positive...); err != nil {
		return errors.New("api-standard: Spectral rejected a positive OpenAPI artifact")
	}
	for _, path := range negative {
		output, err := lint(path)
		if err == nil {
			return fmt.Errorf("api-standard: invalid OpenAPI fixture passed: %s", filepath.Base(path))
		}
		if !bytes.Contains(output, []byte(expectedSpectralRule(path))) {
			return fmt.Errorf("api-standard: invalid OpenAPI fixture missed its expected rule: %s", filepath.Base(path))
		}
	}
	return nil
}
