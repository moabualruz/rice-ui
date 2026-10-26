package conformance

import (
	"encoding/json"
	"sort"
	"strings"

	"golang.org/x/mod/semver"
)

// VersionRange is an inclusive range of semantic versions.
type VersionRange struct {
	Min string `json:"min"`
	Max string `json:"max"`
}

func validVersion(version string) bool {
	core, _, _ := strings.Cut(version, "+")
	core, _, _ = strings.Cut(core, "-")
	return strings.Count(core, ".") == 2 && semver.IsValid("v"+version)
}

// Valid applies common/v1's complete SemVer syntax and inclusive range ordering.
func (r VersionRange) Valid() bool {
	return validVersion(r.Min) && validVersion(r.Max) && rangeOrdered(r)
}

// Party names one side of a negotiation.
type Party struct {
	Product string `json:"product"`
	Version string `json:"version"`
}

// Feature is a feature entry of a discovery manifest.
type Feature struct {
	Name    string `json:"name"`
	Role    string `json:"role"`
	State   string `json:"state"`
	Absence *struct {
		Reason string `json:"reason"`
		Detail string `json:"detail,omitempty"`
	} `json:"absence,omitempty"`
}

// Discovery is the part of a federation/v1 discovery manifest that negotiation reads.
type Discovery struct {
	Product struct {
		Name    string `json:"name"`
		Version string `json:"version"`
	} `json:"product"`
	Contracts struct {
		API     VersionRange `json:"api"`
		Receipt VersionRange `json:"receipt"`
		Config  VersionRange `json:"config"`
		Plugin  VersionRange `json:"plugin"`
	} `json:"contracts"`
	Features []Feature `json:"features"`
}

// ContractResult is the outcome of negotiating one contract.
type ContractResult struct {
	LocalRange    VersionRange `json:"localRange"`
	PeerRange     VersionRange `json:"peerRange"`
	State         string       `json:"state"`
	Selected      *string      `json:"selected"`
	BelowLocalMax bool         `json:"belowLocalMax"`
}

// AbsentOptional is an optional feature that is not available in this pairing.
type AbsentOptional struct {
	Feature string `json:"feature"`
	Reason  string `json:"reason"`
}

// Compatibility is the federation/v1 compatibility result.
type Compatibility struct {
	Schema    string `json:"schema"`
	Local     Party  `json:"local"`
	Peer      Party  `json:"peer"`
	Contracts struct {
		API     ContractResult `json:"api"`
		Receipt ContractResult `json:"receipt"`
		Config  ContractResult `json:"config"`
		Plugin  ContractResult `json:"plugin"`
	} `json:"contracts"`
	Features struct {
		UnknownRequired []string         `json:"unknownRequired"`
		AbsentOptional  []AbsentOptional `json:"absentOptional"`
	} `json:"features"`
	Outcome struct {
		State   string `json:"state"`
		Message string `json:"message,omitempty"`
	} `json:"outcome"`
}

// negotiateContract selects the highest version both ranges contain, or reports a mismatch.
// It never selects outside either range, and it says when the selection is below the local maximum.
func negotiateContract(local, peer VersionRange) ContractResult {
	r := ContractResult{LocalRange: local, PeerRange: peer}
	lo := local.Min
	if semver.Compare("v"+peer.Min, "v"+lo) > 0 {
		lo = peer.Min
	}
	hi := local.Max
	if semver.Compare("v"+peer.Max, "v"+hi) < 0 {
		hi = peer.Max
	}
	if semver.Compare("v"+lo, "v"+hi) > 0 {
		r.State = "mismatch"
		return r
	}
	r.State = "compatible"
	r.Selected = &hi
	r.BelowLocalMax = semver.Compare("v"+hi, "v"+local.Max) < 0
	return r
}

// Negotiate compares two discovery manifests. For each contract it selects the highest shared
// version or reports a visible mismatch; it never silently downgrades (a selection below the local
// maximum sets belowLocalMax). A feature the peer requires and the local side does not provide is
// an unknown required feature and makes the outcome a mismatch. An optional feature that either
// side lacks is listed with a structured reason.
func Negotiate(local, peer Discovery) Compatibility {
	var c Compatibility
	c.Schema = "federation/v1/compatibility"
	c.Local = Party{Product: local.Product.Name, Version: local.Product.Version}
	c.Peer = Party{Product: peer.Product.Name, Version: peer.Product.Version}
	c.Contracts.API = negotiateContract(local.Contracts.API, peer.Contracts.API)
	c.Contracts.Receipt = negotiateContract(local.Contracts.Receipt, peer.Contracts.Receipt)
	c.Contracts.Config = negotiateContract(local.Contracts.Config, peer.Contracts.Config)
	c.Contracts.Plugin = negotiateContract(local.Contracts.Plugin, peer.Contracts.Plugin)

	present := func(fs []Feature) map[string]bool {
		m := map[string]bool{}
		for _, f := range fs {
			if f.State == "present" {
				m[f.Name] = true
			}
		}
		return m
	}
	have := present(local.Features)
	c.Features.UnknownRequired = []string{}
	c.Features.AbsentOptional = []AbsentOptional{}
	for _, f := range peer.Features {
		switch {
		case f.Role == "required" && f.State == "present" && !have[f.Name]:
			c.Features.UnknownRequired = append(c.Features.UnknownRequired, f.Name)
		case f.Role == "optional" && !have[f.Name]:
			reason := "not-offered-by-peer"
			if f.State == "absent" && f.Absence != nil {
				reason = f.Absence.Reason
			}
			c.Features.AbsentOptional = append(c.Features.AbsentOptional, AbsentOptional{Feature: f.Name, Reason: reason})
		}
	}
	sort.Strings(c.Features.UnknownRequired)
	sort.Slice(c.Features.AbsentOptional, func(i, j int) bool {
		return c.Features.AbsentOptional[i].Feature < c.Features.AbsentOptional[j].Feature
	})

	mismatch := len(c.Features.UnknownRequired) > 0
	for _, r := range []ContractResult{c.Contracts.API, c.Contracts.Receipt, c.Contracts.Config, c.Contracts.Plugin} {
		if r.State == "mismatch" {
			mismatch = true
		}
	}
	if mismatch {
		c.Outcome.State = "mismatch"
		c.Outcome.Message = "Version ranges do not overlap or a required feature is unknown; the pairing is refused, not downgraded."
	} else {
		c.Outcome.State = "compatible"
	}
	return c
}

// NegotiateJSON negotiates two discovery manifests given as JSON and returns the compatibility
// result as JSON.
func NegotiateJSON(local, peer []byte) ([]byte, error) {
	var l, p Discovery
	if err := json.Unmarshal(local, &l); err != nil {
		return nil, err
	}
	if err := json.Unmarshal(peer, &p); err != nil {
		return nil, err
	}
	return json.Marshal(Negotiate(l, p))
}
