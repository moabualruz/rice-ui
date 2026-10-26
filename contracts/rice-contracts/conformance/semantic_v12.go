package conformance

import (
	"encoding/json"
	"fmt"
)

// Semantic checks added in v1.2.0 for the operation outcome error and the references result.

// checkOperationOutcome verifies an api/v1 operation: a succeeded outcome carries no error, because
// the error object names a cause and a success has none. JSON Schema cannot say this additively
// inside v1 (adding a conditional to the published outcome node is a tightening), so it is a
// semantic rule that a product runs on its real output.
func checkOperationOutcome(doc []byte) ([]Violation, error) {
	var o struct {
		Outcome *struct {
			Class string          `json:"class"`
			Error json.RawMessage `json:"error"`
		} `json:"outcome"`
	}
	if err := decode(doc, &o); err != nil {
		return nil, err
	}
	if o.Outcome != nil && o.Outcome.Class == "succeeded" && len(o.Outcome.Error) > 0 {
		return []Violation{{Location: "/outcome/error", Keyword: "semantic"}}, nil
	}
	return nil, nil
}

// checkReferencesResult verifies a references/v1 result: every usage range is ordered, status
// unresolvedSites is at least the number of unresolved usages listed, and a result that was not
// truncated holds at most the requested limit.
func checkReferencesResult(doc []byte) ([]Violation, error) {
	var r struct {
		Query struct {
			Limit int `json:"limit"`
		} `json:"query"`
		Results []struct {
			StartLine  int    `json:"startLine"`
			EndLine    int    `json:"endLine"`
			Confidence string `json:"confidence"`
		} `json:"results"`
		Status struct {
			UnresolvedSites int `json:"unresolvedSites"`
		} `json:"status"`
	}
	if err := decode(doc, &r); err != nil {
		return nil, err
	}
	var out []Violation
	unresolved := 0
	for i, u := range r.Results {
		if u.EndLine < u.StartLine {
			out = append(out, Violation{Location: fmt.Sprintf("/results/%d/endLine", i), Keyword: "semantic"})
		}
		if u.Confidence == "unresolved" {
			unresolved++
		}
	}
	if r.Status.UnresolvedSites < unresolved {
		out = append(out, Violation{Location: "/status/unresolvedSites", Keyword: "semantic"})
	}
	if len(r.Results) > r.Query.Limit {
		out = append(out, Violation{Location: "/results", Keyword: "semantic"})
	}
	return out, nil
}
