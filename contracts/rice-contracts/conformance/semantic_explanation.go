package conformance

import (
	"encoding/json"
	"fmt"
	"math/big"
)

// Semantic checks for explanation/v1 and explanation/v1/display. JSON Schema cannot compare two
// fields of a document, so the owner boundary, the claim counts, the examined-receipt closure and
// the byte identity of a displayed record are semantic rules that a product runs on its real output.

type explanationParty struct {
	Product  string `json:"product"`
	Instance string `json:"instance"`
}

type explanationRecord struct {
	Kind      string           `json:"kind"`
	Owner     explanationParty `json:"owner"`
	Authority struct {
		Before string `json:"before"`
		After  string `json:"after"`
	} `json:"authority"`
	SourceReceipts []string        `json:"sourceReceipts"`
	Evidence       json.RawMessage `json:"evidence"`
	Claims         []struct {
		ID       string   `json:"id"`
		State    string   `json:"state"`
		Receipts []string `json:"receipts"`
		Effect   *struct {
			Type   string `json:"type"`
			Action string `json:"action"`
		} `json:"effect"`
		UnknownEffect *string `json:"unknownEffect"`
		Cause         *struct {
			ComputedBy explanationParty `json:"computedBy"`
		} `json:"cause"`
		Test *struct {
			Rank semanticInteger `json:"rank"`
			Path []struct {
				Receipt string `json:"receipt"`
			} `json:"path"`
		} `json:"test"`
	} `json:"claims"`
	Counts struct {
		Planned  semanticInteger `json:"planned"`
		Observed semanticInteger `json:"observed"`
		Unknown  semanticInteger `json:"unknown"`
	} `json:"counts"`
	Relevance *struct {
		Evaluation *struct {
			Incidents  semanticInteger `json:"incidents"`
			Relevant   semanticInteger `json:"relevant"`
			Irrelevant semanticInteger `json:"irrelevant"`
			Unknown    semanticInteger `json:"unknown"`
		} `json:"evaluation"`
	} `json:"relevance"`
}

// recordViolations applies the explanation-record rules; prefix is the JSON Pointer of the record
// inside the checked document ("" for a record on its own).
func recordViolations(r explanationRecord, prefix string) []Violation {
	var out []Violation
	bad := func(format string, a ...any) {
		out = append(out, Violation{Location: prefix + fmt.Sprintf(format, a...), Keyword: "semantic"})
	}
	if r.Authority.Before != r.Authority.After {
		bad("/authority/after")
	}
	// A record without a source receipt says so, and only such a record does. It cannot hold a claim: every claim cites
	// an examined receipt, which the closure below refuses here.
	if (len(r.SourceReceipts) == 0) != (len(r.Evidence) != 0) {
		bad("/evidence")
	}
	examined := map[string]bool{}
	for _, d := range r.SourceReceipts {
		examined[d] = true
	}
	ids := map[string]bool{}
	tally := map[string]int{}
	var lastRank big.Int
	for i, c := range r.Claims {
		if ids[c.ID] {
			bad("/claims/%d/id", i)
		}
		ids[c.ID] = true
		tally[c.State]++
		for j, d := range c.Receipts {
			if !examined[d] {
				bad("/claims/%d/receipts/%d", i, j)
			}
		}
		if c.Cause != nil && c.Cause.ComputedBy != r.Owner {
			bad("/claims/%d/cause/computedBy", i)
		}
		if c.Effect != nil && (c.Effect.Action == "disable") != (c.Effect.Type == "downstream-processing") {
			bad("/claims/%d/effect/action", i)
		}
		if c.UnknownEffect != nil && (c.State != "unknown" || r.Kind != "retention-deletion") {
			bad("/claims/%d/unknownEffect", i)
		}
		if c.Test != nil {
			if c.Test.Rank.Cmp(&lastRank) <= 0 {
				bad("/claims/%d/test/rank", i)
			}
			lastRank.Set(&c.Test.Rank.Int)
			cited := map[string]bool{}
			for _, d := range c.Receipts {
				cited[d] = true
			}
			for j, p := range c.Test.Path {
				if !cited[p.Receipt] {
					bad("/claims/%d/test/path/%d/receipt", i, j)
				}
			}
		}
	}
	for state, want := range map[string]*semanticInteger{"planned": &r.Counts.Planned, "observed": &r.Counts.Observed, "unknown": &r.Counts.Unknown} {
		if !want.equalsCount(tally[state]) {
			bad("/counts/%s", state)
		}
	}
	if r.Relevance != nil && r.Relevance.Evaluation != nil {
		e := r.Relevance.Evaluation
		total := new(big.Int).Add(&e.Relevant.Int, &e.Irrelevant.Int)
		total.Add(total, &e.Unknown.Int)
		if total.Cmp(&e.Incidents.Int) != 0 {
			bad("/relevance/evaluation/incidents")
		}
	}
	return out
}

// checkExplanationRecord verifies an explanation/v1 record: every cause was computed by the record
// owner (a product never computes another product's cause), claim ids are unique, counts equal the
// claims in each state, every cited receipt was examined, the authoritative state digest is
// unchanged by the call, a record without a source receipt says so and claims nothing, disabling downstream
// processing is neither a deletion nor a retention, relevance ranks strictly ascend with their path receipts cited, and held-out
// denominators sum to the incident count.
func checkExplanationRecord(doc []byte) ([]Violation, error) {
	var r explanationRecord
	if err := decode(doc, &r); err != nil {
		return nil, err
	}
	return recordViolations(r, ""), nil
}

// checkExplanationDisplay verifies an explanation/v1/display document: the embedded record satisfies
// every explanation-record rule (so a cause computed by the displaying product is refused), is
// byte-identical to the owner's record in RFC 8785 canonical form (recordDigest), names the wrapper
// owner, is displayed by another product, and the freshness describes the owner as a source whose
// claim count matches the record. The freshness arithmetic is the federation freshness check.
func checkExplanationDisplay(doc []byte) ([]Violation, error) {
	var d struct {
		DisplayedBy  explanationParty `json:"displayedBy"`
		Owner        explanationParty `json:"owner"`
		OwnerState   string           `json:"ownerState"`
		Freshness    json.RawMessage  `json:"freshness"`
		Record       json.RawMessage  `json:"record"`
		RecordDigest *string          `json:"recordDigest"`
	}
	if err := decode(doc, &d); err != nil {
		return nil, err
	}
	var out []Violation
	bad := func(loc string) { out = append(out, Violation{Location: loc, Keyword: "semantic"}) }
	if d.DisplayedBy.Product == d.Owner.Product {
		bad("/displayedBy")
	}
	var f struct {
		Source explanationParty `json:"source"`
		Count  any              `json:"count"`
	}
	if err := decode(d.Freshness, &f); err != nil {
		return nil, err
	}
	if f.Source != d.Owner {
		bad("/freshness/source")
	}
	fv, err := checkFreshness(d.Freshness)
	if err != nil {
		return nil, err
	}
	for _, v := range fv {
		out = append(out, Violation{Location: "/freshness" + v.Location, Keyword: v.Keyword})
	}
	if len(d.Record) == 0 || string(d.Record) == "null" {
		return out, nil
	}
	var r explanationRecord
	if err := decode(d.Record, &r); err != nil {
		return nil, err
	}
	out = append(out, recordViolations(r, "/record")...)
	if r.Owner != d.Owner {
		bad("/record/owner")
	}
	want, err := Digest(d.Record)
	if err != nil {
		return nil, err
	}
	if d.RecordDigest == nil || *d.RecordDigest != want {
		bad("/recordDigest")
	}
	n, numeric := f.Count.(json.Number)
	var count semanticInteger
	if !numeric || count.UnmarshalJSON([]byte(n.String())) != nil || !count.equalsCount(len(r.Claims)) {
		bad("/freshness/count")
	}
	if d.OwnerState == "partial" && r.Counts.Unknown.Sign() == 0 {
		bad("/record/counts/unknown")
	}
	return out, nil
}
