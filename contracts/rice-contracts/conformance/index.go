package conformance

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"path"
	"reflect"
	"sort"
	"strings"
	"text/tabwriter"
)

// IndexPath is the fixture index, relative to the contracts root.
const IndexPath = "fixtures/index.json"

// Minimum fixtures required for every schema file.
const (
	MinValid   = 3
	MinInvalid = 5
)

// Entry is one golden fixture and its expected verdict.
type Entry struct {
	File     string `json:"file"`               // path below fixtures/
	Schema   string `json:"schema"`             // schema path below schemas/, optional #fragment
	Valid    bool   `json:"valid"`              // expected verdict
	ErrorAt  string `json:"errorAt,omitempty"`  // invalid only: JSON Pointer of a failing leaf
	Keyword  string `json:"keyword,omitempty"`  // invalid only: optional failing keyword at ErrorAt
	Note     string `json:"note"`               // what the fixture proves
	Semantic string `json:"semantic,omitempty"` // optional semantic check (see SemanticNames) run after the schema passes
}

// Pair links a receipt fixture to an acknowledgement fixture; the two verdicts are independent
// and the acknowledgement must carry the digest of the receipt it acknowledges.
type Pair struct {
	Name    string `json:"name"`
	Receipt string `json:"receipt"` // file below fixtures/
	Ack     string `json:"ack"`     // file below fixtures/
	Note    string `json:"note"`
}

// Negotiation links two discovery manifests to the compatibility result negotiating them must give.
type Negotiation struct {
	Name     string `json:"name"`
	Local    string `json:"local"`    // discovery manifest fixture, file below fixtures/
	Peer     string `json:"peer"`     // discovery manifest fixture
	Expected string `json:"expected"` // compatibility fixture
	Note     string `json:"note"`
}

// Index is the machine-readable list of every fixture.
type Index struct {
	Version      int           `json:"version"`
	Entries      []Entry       `json:"entries"`
	Pairs        []Pair        `json:"pairs,omitempty"`
	Negotiations []Negotiation `json:"negotiations,omitempty"`
}

// Row is one line of the verdict table.
type Row struct {
	File     string
	Schema   string
	Expected string // valid | invalid
	Actual   string // valid | invalid | error
	OK       bool
	Detail   string
}

// Report is the outcome of RunFixtures.
type Report struct {
	Rows     []Row
	Problems []string // structural problems (coverage, orphan files, malformed index)
}

// OK reports whether every row passed and no structural problem was found.
func (r Report) OK() bool {
	if len(r.Problems) > 0 {
		return false
	}
	for _, row := range r.Rows {
		if !row.OK {
			return false
		}
	}
	return true
}

// Table renders the verdict table.
func (r Report) Table(w io.Writer) {
	tw := tabwriter.NewWriter(w, 0, 4, 2, ' ', 0)
	fmt.Fprintln(tw, "RESULT\tEXPECTED\tACTUAL\tFIXTURE\tSCHEMA\tDETAIL")
	for _, row := range r.Rows {
		res := "ok"
		if !row.OK {
			res = "FAIL"
		}
		fmt.Fprintf(tw, "%s\t%s\t%s\t%s\t%s\t%s\n", res, row.Expected, row.Actual, row.File, row.Schema, row.Detail)
	}
	_ = tw.Flush()
	for _, p := range r.Problems {
		fmt.Fprintln(w, "PROBLEM:", p)
	}
}

// RunFixtures validates every fixture in the index against its schema, checks the index against
// the files on disk and enforces the per-schema coverage minimum (MinValid valid, MinInvalid
// invalid fixtures for every schema file).
func RunFixtures(c *Contracts) (Report, error) {
	var rep Report
	raw, err := fs.ReadFile(c.root, IndexPath)
	if err != nil {
		return rep, fmt.Errorf("read %s: %w", IndexPath, err)
	}
	var idx Index
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&idx); err != nil {
		return rep, fmt.Errorf("parse %s: %w", IndexPath, err)
	}
	if idx.Version != 1 {
		rep.Problems = append(rep.Problems, fmt.Sprintf("index version %d, want 1", idx.Version))
	}

	listed := map[string]bool{}
	docs := map[string][]byte{}
	validBy := map[string]int{}
	invalidBy := map[string]int{}

	for _, e := range idx.Entries {
		row := Row{File: e.File, Schema: e.Schema, Expected: verdict(e.Valid)}
		if listed[e.File] {
			rep.Problems = append(rep.Problems, "fixture listed twice: "+e.File)
		}
		listed[e.File] = true

		dir := path.Base(path.Dir(e.File))
		if (e.Valid && dir != "valid") || (!e.Valid && dir != "invalid") {
			rep.Problems = append(rep.Problems, fmt.Sprintf("%s: directory %q does not match expected verdict %s", e.File, dir, row.Expected))
		}
		if e.Valid && (e.ErrorAt != "" || e.Keyword != "") {
			rep.Problems = append(rep.Problems, e.File+": valid fixture must not set errorAt or keyword")
		}
		if !e.Valid && e.ErrorAt == "" && e.Keyword == "" {
			rep.Problems = append(rep.Problems, e.File+": invalid fixture must say where it fails (errorAt)")
		}
		if e.Note == "" {
			rep.Problems = append(rep.Problems, e.File+": fixture has no note")
		}
		if e.Valid {
			validBy[fileOf(e.Schema)]++
		} else {
			invalidBy[fileOf(e.Schema)]++
		}

		doc, err := fs.ReadFile(c.root, path.Join("fixtures", e.File))
		if err != nil {
			row.Actual, row.Detail = "error", err.Error()
			rep.Rows = append(rep.Rows, row)
			continue
		}
		docs[e.File] = doc
		verr := c.Validate(e.Schema, doc)
		if verr == nil && e.Semantic != "" {
			vs, serr := CheckSemantic(e.Semantic, doc)
			switch {
			case serr != nil:
				verr = serr
			case len(vs) > 0:
				verr = &ValidationFailure{Schema: e.Schema + " (semantic " + e.Semantic + ")", Violations: vs}
			}
		}
		switch f := verr.(type) {
		case nil:
			row.Actual = "valid"
			row.OK = e.Valid
			if !row.OK {
				row.Detail = "accepted but expected to fail at " + e.ErrorAt
			}
		case *ValidationFailure:
			row.Actual = "invalid"
			if e.Valid {
				row.Detail = f.Error()
			} else {
				row.OK, row.Detail = matchViolation(e, f)
			}
		default:
			row.Actual, row.Detail = "error", verr.Error()
		}
		rep.Rows = append(rep.Rows, row)
	}

	// Every fixture file on disk must be listed.
	_ = fs.WalkDir(c.root, "fixtures", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return nil
		}
		rel := strings.TrimPrefix(p, "fixtures/")
		if rel == "index.json" {
			return nil
		}
		if strings.HasSuffix(rel, ".json") && !listed[rel] {
			rep.Problems = append(rep.Problems, "fixture file not listed in the index: "+rel)
		}
		return nil
	})

	// Coverage per schema file.
	files, err := c.SchemaFiles()
	if err != nil {
		return rep, err
	}
	for _, sf := range files {
		if validBy[sf] < MinValid || invalidBy[sf] < MinInvalid {
			rep.Problems = append(rep.Problems, fmt.Sprintf("schema %s has %d valid and %d invalid fixtures; need at least %d and %d", sf, validBy[sf], invalidBy[sf], MinValid, MinInvalid))
		}
	}
	for sf := range validBy {
		if !contains(files, sf) {
			rep.Problems = append(rep.Problems, "index names a schema file that does not exist: "+sf)
		}
	}

	for _, p := range idx.Pairs {
		rep.Rows = append(rep.Rows, checkPair(p, docs))
	}
	for _, n := range idx.Negotiations {
		rep.Rows = append(rep.Rows, checkNegotiation(n, docs))
	}

	sort.Strings(rep.Problems)
	return rep, nil
}

func checkPair(p Pair, docs map[string][]byte) Row {
	row := Row{File: p.Name + " (" + p.Receipt + " + " + p.Ack + ")", Schema: "receipt+ack", Expected: "linked"}
	rdoc, ok1 := docs[p.Receipt]
	adoc, ok2 := docs[p.Ack]
	if !ok1 || !ok2 {
		row.Actual, row.Detail = "error", "pair names a fixture that is not in the index"
		return row
	}
	want, err := Digest(rdoc)
	if err != nil {
		row.Actual, row.Detail = "error", err.Error()
		return row
	}
	var ack struct {
		Receipt struct {
			Digest string `json:"digest"`
		} `json:"receipt"`
	}
	if err := json.Unmarshal(adoc, &ack); err != nil {
		row.Actual, row.Detail = "error", err.Error()
		return row
	}
	if ack.Receipt.Digest != want {
		row.Actual, row.Detail = "unlinked", fmt.Sprintf("ack digest %s, receipt digest %s", ack.Receipt.Digest, want)
		return row
	}
	row.Actual, row.OK = "linked", true
	return row
}

func matchViolation(e Entry, f *ValidationFailure) (bool, string) {
	for _, v := range f.Violations {
		if (e.ErrorAt == "" || v.Location == e.ErrorAt) && (e.Keyword == "" || v.Keyword == e.Keyword) {
			return true, v.String()
		}
	}
	return false, "failed, but not at " + e.ErrorAt + " " + e.Keyword + "; got: " + f.Error()
}

func verdict(valid bool) string {
	if valid {
		return "valid"
	}
	return "invalid"
}

func contains(list []string, s string) bool {
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}

func checkNegotiation(n Negotiation, docs map[string][]byte) Row {
	row := Row{File: n.Name + " (" + n.Local + " x " + n.Peer + ")", Schema: "negotiate", Expected: "as recorded"}
	l, ok1 := docs[n.Local]
	p, ok2 := docs[n.Peer]
	e, ok3 := docs[n.Expected]
	if !ok1 || !ok2 || !ok3 {
		row.Actual, row.Detail = "error", "negotiation names a fixture that is not in the index"
		return row
	}
	got, err := NegotiateJSON(l, p)
	if err != nil {
		row.Actual, row.Detail = "error", err.Error()
		return row
	}
	var a, b any
	if json.Unmarshal(got, &a) != nil || json.Unmarshal(e, &b) != nil {
		row.Actual, row.Detail = "error", "cannot decode negotiation result"
		return row
	}
	if !reflect.DeepEqual(a, b) {
		row.Actual, row.Detail = "different", "Negotiate result differs from "+n.Expected
		return row
	}
	row.Actual, row.OK = "as recorded", true
	return row
}
