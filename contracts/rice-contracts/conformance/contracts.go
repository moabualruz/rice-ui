// Package conformance validates documents against the rice-contracts JSON Schema 2020-12 files.
//
// It is test-only infrastructure. A product vendors it with the schemas and fixtures, imports it
// only from _test.go files and never from code that is part of a product binary. The package reads
// only the vendored directory: every schema reference resolves under the contracts base URL to a
// file below the root, and any other URL is refused, so validation never touches the network.
package conformance

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"

	"github.com/gowebpki/jcs"
	"github.com/santhosh-tekuri/jsonschema/v6"
)

// BaseURL is the identifier prefix of every schema. The .invalid TLD guarantees it never resolves;
// the loader maps it to files under the root and never dials out.
const BaseURL = "https://contracts.rice.invalid/"

// Contracts is a compiled view of one contracts root (a directory holding schemas/ and fixtures/).
type Contracts struct {
	root fs.FS
	mu   sync.Mutex
	comp *jsonschema.Compiler
	memo map[string]*jsonschema.Schema
}

type dirLoader struct{ root fs.FS }

// Load serves only URLs below BaseURL, as files below root. Any other URL is an error.
func (l dirLoader) Load(u string) (any, error) {
	if !strings.HasPrefix(u, BaseURL) {
		return nil, fmt.Errorf("refusing to load %q: only %s is served, from the vendored directory", u, BaseURL)
	}
	rel := strings.TrimPrefix(u, BaseURL)
	if i := strings.IndexByte(rel, '#'); i >= 0 {
		rel = rel[:i]
	}
	if !fs.ValidPath(rel) {
		return nil, fmt.Errorf("invalid schema path %q", rel)
	}
	f, err := l.root.Open(rel)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return jsonschema.UnmarshalJSON(f)
}

// Open builds a Contracts view over root. root must contain schemas/.
func Open(root fs.FS) (*Contracts, error) {
	if _, err := fs.Stat(root, "schemas"); err != nil {
		return nil, fmt.Errorf("contracts root has no schemas/ directory: %w", err)
	}
	c := jsonschema.NewCompiler()
	c.DefaultDraft(jsonschema.Draft2020)
	c.AssertFormat()
	c.UseLoader(dirLoader{root: root})
	return &Contracts{root: root, comp: c, memo: map[string]*jsonschema.Schema{}}, nil
}

// OpenDir is Open over a directory on disk.
func OpenDir(dir string) (*Contracts, error) { return Open(os.DirFS(dir)) }

// FindRoot walks up from start until it finds a directory holding schemas/ and returns it.
// In this repository that is the repository root; in a product it is contracts/family.
func FindRoot(start string) (string, error) {
	dir, err := filepath.Abs(start)
	if err != nil {
		return "", err
	}
	for {
		if st, err := os.Stat(filepath.Join(dir, "schemas")); err == nil && st.IsDir() {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", errors.New("no schemas/ directory found above " + start)
		}
		dir = parent
	}
}

// Root returns the file system the Contracts reads.
func (c *Contracts) Root() fs.FS { return c.root }

// Schema compiles the schema at rel (for example "receipt/v1/receipt.schema.json" or
// "common/v1/common.schema.json#/$defs/sha256Digest"), relative to schemas/.
func (c *Contracts) Schema(rel string) (*jsonschema.Schema, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if s, ok := c.memo[rel]; ok {
		return s, nil
	}
	s, err := c.comp.Compile(BaseURL + path.Join("schemas", fileOf(rel)) + fragmentOf(rel))
	if err != nil {
		return nil, err
	}
	c.memo[rel] = s
	return s, nil
}

func fileOf(rel string) string {
	if i := strings.IndexByte(rel, '#'); i >= 0 {
		return rel[:i]
	}
	return rel
}

func fragmentOf(rel string) string {
	if i := strings.IndexByte(rel, '#'); i >= 0 {
		return rel[i:]
	}
	return ""
}

// Violation is one leaf failure: where in the instance and which keyword failed.
type Violation struct {
	Location string // JSON Pointer into the instance ("" is the document root)
	Keyword  string // failing keyword, for example "pattern", "required", "enum"
}

func (v Violation) String() string {
	loc := v.Location
	if loc == "" {
		loc = "(root)"
	}
	return loc + " " + v.Keyword
}

// Validate checks doc (JSON text) against the schema at rel. A nil error means valid. A non-nil
// *ValidationFailure carries the leaf violations; any other error is a setup problem (unreadable
// schema, malformed JSON).
func (c *Contracts) Validate(rel string, doc []byte) error {
	s, err := c.Schema(rel)
	if err != nil {
		return fmt.Errorf("compile %s: %w", rel, err)
	}
	inst, err := jsonschema.UnmarshalJSON(bytes.NewReader(doc))
	if err != nil {
		return fmt.Errorf("parse document: %w", err)
	}
	verr := s.Validate(inst)
	if verr == nil {
		return nil
	}
	var ve *jsonschema.ValidationError
	if !errors.As(verr, &ve) {
		return verr
	}
	return &ValidationFailure{Schema: rel, Violations: leaves(ve), detail: verr.Error()}
}

// ValidationFailure is the error returned for an invalid document.
type ValidationFailure struct {
	Schema     string
	Violations []Violation
	detail     string
}

func (f *ValidationFailure) Error() string {
	parts := make([]string, len(f.Violations))
	for i, v := range f.Violations {
		parts[i] = v.String()
	}
	return fmt.Sprintf("document does not satisfy %s: %s", f.Schema, strings.Join(parts, "; "))
}

// Detail returns the validator's full error text, for diagnostics.
func (f *ValidationFailure) Detail() string { return f.detail }

func leaves(e *jsonschema.ValidationError) []Violation {
	var out []Violation
	seen := map[Violation]bool{}
	var walk func(*jsonschema.ValidationError)
	walk = func(n *jsonschema.ValidationError) {
		if len(n.Causes) == 0 {
			kw := keywordOf(n.ErrorKind)
			v := Violation{Location: pointer(n.InstanceLocation), Keyword: kw}
			if !seen[v] {
				seen[v] = true
				out = append(out, v)
			}
			return
		}
		for _, c := range n.Causes {
			walk(c)
		}
	}
	walk(e)
	sort.Slice(out, func(i, j int) bool {
		if out[i].Location != out[j].Location {
			return out[i].Location < out[j].Location
		}
		return out[i].Keyword < out[j].Keyword
	})
	return out
}

func pointer(loc []string) string {
	if len(loc) == 0 {
		return ""
	}
	var b strings.Builder
	for _, p := range loc {
		b.WriteByte('/')
		p = strings.ReplaceAll(p, "~", "~0")
		p = strings.ReplaceAll(p, "/", "~1")
		b.WriteString(p)
	}
	return b.String()
}

// Digest returns "sha256:" plus the lowercase hex SHA-256 of the RFC 8785 (JCS) canonical form of
// the JSON document. It is the receipt digest used by delivery acknowledgements and replay.
func Digest(doc []byte) (string, error) {
	canon, err := jcs.Transform(doc)
	if err != nil {
		return "", fmt.Errorf("canonicalize: %w", err)
	}
	return sha256Hex(canon), nil
}

// SchemaFiles lists every *.json schema file below schemas/, as paths relative to schemas/.
func (c *Contracts) SchemaFiles() ([]string, error) {
	var out []string
	err := fs.WalkDir(c.root, "schemas", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !d.IsDir() && strings.HasSuffix(p, ".json") {
			out = append(out, strings.TrimPrefix(p, "schemas/"))
		}
		return nil
	})
	sort.Strings(out)
	return out, err
}

// keywordOf names the failing keyword. Some kinds (for example "not") have an empty keyword path,
// so the kind's type name is the fallback.
func keywordOf(k jsonschema.ErrorKind) string {
	if kp := k.KeywordPath(); len(kp) > 0 {
		return kp[len(kp)-1]
	}
	name := fmt.Sprintf("%T", k)
	if i := strings.LastIndexByte(name, '.'); i >= 0 {
		name = name[i+1:]
	}
	if name == "" {
		return ""
	}
	return strings.ToLower(name[:1]) + name[1:]
}
