package conformance

import (
	"encoding/json"
	"fmt"
)

type recallTraceCheck struct {
	Version     string            `json:"version"`
	ImageDigest string            `json:"imageDigest"`
	Reason      string            `json:"reason"`
	Provider    string            `json:"provider"`
	Filters     map[string]string `json:"filters"`
	Honcho      *struct {
		Workspace string `json:"workspace"`
		Session   string `json:"session"`
		Observed  string `json:"observed"`
	} `json:"honcho"`
	References []struct {
		ID        string `json:"id"`
		SourceRef string `json:"sourceRef"`
		Workspace string `json:"workspace"`
		Session   string `json:"session"`
		Peer      string `json:"peer"`
	} `json:"references"`
}

// checkRecallTrace verifies endpoint identity, provider scope, source identity and reference uniqueness.
func checkRecallTrace(doc []byte) ([]Violation, error) {
	var trace recallTraceCheck
	if err := json.Unmarshal(doc, &trace); err != nil {
		return nil, err
	}
	var out []Violation
	bad := func(location string) {
		out = append(out, Violation{Location: location, Keyword: "semantic"})
	}
	if trace.Version != "" || trace.ImageDigest != "" {
		switch trace.Reason {
		case "endpoint-not-configured", "endpoint-invalid":
			bad("/reason")
		}
	}
	seen := map[string]bool{}
	for i, reference := range trace.References {
		if seen[reference.ID] {
			bad(fmt.Sprintf("/references/%d/id", i))
		}
		seen[reference.ID] = true
		switch trace.Provider {
		case "mem0":
			if sourceRef, ok := trace.Filters["source_ref"]; ok && reference.SourceRef != sourceRef {
				bad(fmt.Sprintf("/references/%d/sourceRef", i))
			}
		case "honcho":
			if trace.Honcho != nil && (reference.Workspace != trace.Honcho.Workspace || reference.Session != trace.Honcho.Session || reference.Peer != trace.Honcho.Observed) {
				bad(fmt.Sprintf("/references/%d", i))
			}
		}
	}
	if trace.Provider == "mem0" && trace.Filters != nil && trace.Filters["user_id"] == "" && trace.Filters["agent_id"] == "" && trace.Filters["run_id"] == "" {
		bad("/filters")
	}
	return out, nil
}
