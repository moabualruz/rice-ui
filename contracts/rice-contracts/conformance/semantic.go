package conformance

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math/big"
	"reflect"
	"sort"
	"strings"
	"time"

	"golang.org/x/mod/semver"
)

// Semantic checks cover rules JSON Schema cannot express (computing a maximum, comparing two
// fields). A fixture opts in through the "semantic" field of its index entry; a product runs the
// same function on its real output. A semantic check only runs on a document that already passed
// its schema, and reports violations in the same shape as schema failures with keyword "semantic".

// SemanticNames lists the registered semantic checks.
func SemanticNames() []string {
	names := make([]string, 0, len(semantics))
	for n := range semantics {
		names = append(names, n)
	}
	sort.Strings(names)
	return names
}

type semanticFunc func(doc []byte) ([]Violation, error)

var semantics = map[string]semanticFunc{
	"config-resolution":        checkResolution,
	"secret-ref-normalization": checkSecretRefNormalization,
	"plugin-manifest":          checkPluginManifest,
	"scope-epoch":              checkScopeEpoch,
	"freshness":                checkFreshness,
	"feed-sequence":            checkFeedSequence,
	"receipt-page":             checkReceiptPage,
	"compat-selection":         checkCompatSelection,
	"operation-outcome":        checkOperationOutcome,
	"operation-profile":        checkOperationProfile,
	"references-result":        checkReferencesResult,
	"recall-trace":             checkRecallTrace,
	"explanation-record":       checkExplanationRecord,
	"explanation-display":      checkExplanationDisplay,
	"relevance-label":          checkRelevanceLabel,
	"relevance-dataset":        checkRelevanceDataset,
	"relevance-evaluation":     checkRelevanceEvaluation,
	"install-receipt-fixture":  checkInstallReceiptFixture,
}

// CheckSemantic runs the named semantic check. It returns the violations (empty when the document
// satisfies the rule) or an error when the check itself cannot run.
func CheckSemantic(name string, doc []byte) ([]Violation, error) {
	f, ok := semantics[name]
	if !ok {
		return nil, fmt.Errorf("unknown semantic check %q (known: %s)", name, strings.Join(SemanticNames(), ", "))
	}
	return f(doc)
}

// JSON Schema integers include decimal and exponent spellings and have no machine-size bound.
type semanticInteger struct{ big.Int }

func (n *semanticInteger) UnmarshalJSON(raw []byte) error {
	var number json.Number
	if err := json.Unmarshal(raw, &number); err != nil {
		return err
	}
	value, ok := new(big.Rat).SetString(number.String())
	if !ok || !value.IsInt() {
		return fmt.Errorf("schema number is not an integer")
	}
	n.Set(value.Num())
	return nil
}

func (n *semanticInteger) equalsCount(count int) bool {
	return n.IsInt64() && n.Int64() == int64(count)
}

func decode(doc []byte, v any) error {
	dec := json.NewDecoder(bytes.NewReader(doc))
	dec.UseNumber()
	return dec.Decode(v)
}

var layerRank = map[string]int{
	"built-in-defaults":      1,
	"system-or-server-file":  2,
	"user-file":              3,
	"committed-project-file": 4,
	"environment":            5,
	"cli-flags":              6,
	"request-parameters":     7,
}

// checkResolution verifies a config/v1 layer resolution record: layers are unique, the winner is
// one of the candidates and carries that candidate's value, and the winner comes from the highest
// layer unless the key is locked, in which case it comes from the lock layer.
func checkResolution(doc []byte) ([]Violation, error) {
	var r struct {
		Candidates []struct {
			Layer string `json:"layer"`
			Value any    `json:"value"`
		} `json:"candidates"`
		Winner struct {
			Layer string `json:"layer"`
			Value any    `json:"value"`
		} `json:"winner"`
		Locked *struct {
			By string `json:"by"`
		} `json:"locked"`
	}
	if err := decode(doc, &r); err != nil {
		return nil, err
	}
	var out []Violation
	seen := map[string]bool{}
	best := ""
	var bestValue any
	var winnerValue any
	haveWinner := false
	for i, c := range r.Candidates {
		if seen[c.Layer] {
			out = append(out, Violation{Location: fmt.Sprintf("/candidates/%d/layer", i), Keyword: "semantic"})
		}
		seen[c.Layer] = true
		if layerRank[c.Layer] > layerRank[best] {
			best, bestValue = c.Layer, c.Value
		}
		if c.Layer == r.Winner.Layer {
			haveWinner, winnerValue = true, c.Value
		}
	}
	if !haveWinner {
		return append(out, Violation{Location: "/winner/layer", Keyword: "semantic"}), nil
	}
	want := best
	if r.Locked != nil {
		want = r.Locked.By
	}
	if r.Winner.Layer != want {
		out = append(out, Violation{Location: "/winner/layer", Keyword: "semantic"})
	}
	expect := winnerValue
	if r.Locked == nil {
		expect = bestValue
	}
	if !reflect.DeepEqual(r.Winner.Value, expect) {
		out = append(out, Violation{Location: "/winner/value", Keyword: "semantic"})
	}
	return out, nil
}

// checkSecretRefNormalization verifies a config/v1 secret reference normalizer record: the scheme
// matches the input, an alias scheme is replaced by openbao with mount, path and field kept, and
// every other form is unchanged.
func checkSecretRefNormalization(doc []byte) ([]Violation, error) {
	var r struct {
		Input     any    `json:"input"`
		Scheme    string `json:"scheme"`
		Canonical string `json:"canonical"`
	}
	if err := decode(doc, &r); err != nil {
		return nil, err
	}
	in, ok := r.Input.(string)
	if !ok {
		if obj, isObj := r.Input.(map[string]any); isObj {
			in, _ = obj["ref"].(string)
		}
	}
	var out []Violation
	if !strings.HasPrefix(in, r.Scheme+":") {
		out = append(out, Violation{Location: "/scheme", Keyword: "semantic"})
	}
	want := in
	if r.Scheme == "bao" || r.Scheme == "sops" {
		want = "openbao://" + strings.TrimPrefix(in, r.Scheme+"://")
	}
	if r.Canonical != want {
		out = append(out, Violation{Location: "/canonical", Keyword: "semantic"})
	}
	return out, nil
}

type versionRange = VersionRange

// rangeOrdered reports whether min <= max under Semantic Versioning precedence.
func rangeOrdered(r versionRange) bool {
	return semver.Compare("v"+r.Min, "v"+r.Max) <= 0
}

// checkPluginManifest verifies the plugin/v1 rules a schema cannot express: every version range
// is ordered (min is not above max), and every requested scope names a project that the manifest
// declares in projectScope (a scope can never be wider than the declared project scope).
func checkPluginManifest(doc []byte) ([]Violation, error) {
	var m struct {
		Host struct {
			Range versionRange `json:"range"`
		} `json:"host"`
		APIRange     versionRange `json:"apiRange"`
		ReceiptRange versionRange `json:"receiptRange"`
		ProjectScope struct {
			Projects  []string `json:"projects"`
			Selection string   `json:"selection"`
		} `json:"projectScope"`
		ReadScopes []struct {
			Project *string `json:"project"`
		} `json:"readScopes"`
		WriteScopes []struct {
			Project *string `json:"project"`
		} `json:"writeScopes"`
		Dependencies []struct {
			Range versionRange `json:"range"`
		} `json:"dependencies"`
	}
	if err := decode(doc, &m); err != nil {
		return nil, err
	}
	var out []Violation
	bad := func(loc string) { out = append(out, Violation{Location: loc, Keyword: "semantic"}) }
	if !rangeOrdered(m.Host.Range) {
		bad("/host/range")
	}
	if !rangeOrdered(m.APIRange) {
		bad("/apiRange")
	}
	if !rangeOrdered(m.ReceiptRange) {
		bad("/receiptRange")
	}
	for i, d := range m.Dependencies {
		if !rangeOrdered(d.Range) {
			bad(fmt.Sprintf("/dependencies/%d/range", i))
		}
	}
	declared := map[string]bool{}
	for _, p := range m.ProjectScope.Projects {
		declared[p] = true
	}
	if m.ProjectScope.Selection == "install-target" {
		if len(m.ProjectScope.Projects) != 0 {
			bad("/projectScope")
		}
		for i, s := range m.ReadScopes {
			if s.Project != nil {
				bad(fmt.Sprintf("/readScopes/%d/project", i))
			}
		}
		for i, s := range m.WriteScopes {
			if s.Project != nil {
				bad(fmt.Sprintf("/writeScopes/%d/project", i))
			}
		}
	} else {
		if len(m.ProjectScope.Projects) == 0 {
			bad("/projectScope")
		}
		for i, s := range m.ReadScopes {
			if s.Project == nil || !declared[*s.Project] {
				bad(fmt.Sprintf("/readScopes/%d/project", i))
			}
		}
		for i, s := range m.WriteScopes {
			if s.Project == nil || !declared[*s.Project] {
				bad(fmt.Sprintf("/writeScopes/%d/project", i))
			}
		}
	}
	return out, nil
}

// checkScopeEpoch verifies that a federation/v1 scope record's ACL epoch has not moved backward.
func checkScopeEpoch(doc []byte) ([]Violation, error) {
	var s struct {
		AclEpoch         int64  `json:"aclEpoch"`
		PreviousAclEpoch *int64 `json:"previousAclEpoch"`
	}
	if err := decode(doc, &s); err != nil {
		return nil, err
	}
	if s.PreviousAclEpoch != nil && s.AclEpoch < *s.PreviousAclEpoch {
		return []Violation{{Location: "/aclEpoch", Keyword: "semantic"}}, nil
	}
	return nil, nil
}

// checkFreshness verifies the clock arithmetic of a federation/v1 freshness record: observation
// precedes fetch precedes evaluation, and the state is stale exactly when evaluation is more than
// budgetSeconds after the fetch.
func checkFreshness(doc []byte) ([]Violation, error) {
	var f struct {
		State         string          `json:"state"`
		ObservedAt    *string         `json:"observedAt"`
		FetchedAt     string          `json:"fetchedAt"`
		EvaluatedAt   string          `json:"evaluatedAt"`
		BudgetSeconds semanticInteger `json:"budgetSeconds"`
	}
	if err := decode(doc, &f); err != nil {
		return nil, err
	}
	fetched, err := time.Parse(time.RFC3339Nano, f.FetchedAt)
	if err != nil {
		return nil, err
	}
	evaluated, err := time.Parse(time.RFC3339Nano, f.EvaluatedAt)
	if err != nil {
		return nil, err
	}
	var out []Violation
	bad := func(loc string) { out = append(out, Violation{Location: loc, Keyword: "semantic"}) }
	if evaluated.Before(fetched) {
		bad("/evaluatedAt")
	}
	if f.ObservedAt != nil {
		observed, err := time.Parse(time.RFC3339Nano, *f.ObservedAt)
		if err != nil {
			return nil, err
		}
		if fetched.Before(observed) {
			bad("/fetchedAt")
		}
	}
	if f.State == "observed" || f.State == "partial" || f.State == "stale" {
		elapsed := new(big.Int).Sub(big.NewInt(evaluated.Unix()), big.NewInt(fetched.Unix()))
		elapsed.Mul(elapsed, big.NewInt(int64(time.Second)))
		elapsed.Add(elapsed, big.NewInt(int64(evaluated.Nanosecond()-fetched.Nanosecond())))
		budget := new(big.Int).Mul(&f.BudgetSeconds.Int, big.NewInt(int64(time.Second)))
		stale := elapsed.Cmp(budget) > 0
		if stale != (f.State == "stale") {
			bad("/state")
		}
	}
	return out, nil
}

// checkFeedSequence verifies a federation/v1 feed page: sequences are strictly increasing and above
// afterSequence, and every receipt comes from the feed's source instance.
func checkFeedSequence(doc []byte) ([]Violation, error) {
	var p struct {
		Source struct {
			Instance string `json:"instance"`
		} `json:"source"`
		AfterSequence int64 `json:"afterSequence"`
		Items         []struct {
			OriginInstance string `json:"originInstance"`
			Sequence       int64  `json:"sequence"`
		} `json:"items"`
	}
	if err := decode(doc, &p); err != nil {
		return nil, err
	}
	var out []Violation
	prev := p.AfterSequence
	for i, it := range p.Items {
		if it.Sequence <= prev {
			out = append(out, Violation{Location: fmt.Sprintf("/items/%d/sequence", i), Keyword: "semantic"})
		}
		if it.Sequence > prev {
			prev = it.Sequence
		}
		if it.OriginInstance != p.Source.Instance {
			out = append(out, Violation{Location: fmt.Sprintf("/items/%d/originInstance", i), Keyword: "semantic"})
		}
	}
	return out, nil
}

// checkReceiptPage checks a federation/v2/feed page in its default order: sequences strictly increase and every
// receipt comes from one instance. The page does not name its source, so the reader compares that instance with
// the source it asked.
func checkReceiptPage(doc []byte) ([]Violation, error) {
	var p struct {
		Items []struct {
			OriginInstance string `json:"originInstance"`
			Sequence       int64  `json:"sequence"`
		} `json:"items"`
	}
	if err := decode(doc, &p); err != nil {
		return nil, err
	}
	var out []Violation
	for i := 1; i < len(p.Items); i++ {
		if p.Items[i].Sequence <= p.Items[i-1].Sequence {
			out = append(out, Violation{Location: fmt.Sprintf("/items/%d/sequence", i), Keyword: "semantic"})
		}
		if p.Items[i].OriginInstance != p.Items[0].OriginInstance {
			out = append(out, Violation{Location: fmt.Sprintf("/items/%d/originInstance", i), Keyword: "semantic"})
		}
	}
	return out, nil
}

// checkCompatSelection recomputes a federation/v1 compatibility result from its own ranges and
// features and reports every field that differs from the recomputation.
func checkCompatSelection(doc []byte) ([]Violation, error) {
	var got Compatibility
	if err := json.Unmarshal(doc, &got); err != nil {
		return nil, err
	}
	var out []Violation
	bad := func(loc string) { out = append(out, Violation{Location: loc, Keyword: "semantic"}) }
	for name, r := range map[string]ContractResult{"api": got.Contracts.API, "receipt": got.Contracts.Receipt, "config": got.Contracts.Config, "plugin": got.Contracts.Plugin} {
		want := negotiateContract(r.LocalRange, r.PeerRange)
		if want.State != r.State {
			bad("/contracts/" + name + "/state")
			continue
		}
		if (want.Selected == nil) != (r.Selected == nil) || (want.Selected != nil && *want.Selected != *r.Selected) {
			bad("/contracts/" + name + "/selected")
		}
		if want.BelowLocalMax != r.BelowLocalMax {
			bad("/contracts/" + name + "/belowLocalMax")
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Location < out[j].Location })
	return out, nil
}
