package conformance

import (
	"encoding/json"
	"fmt"
	"path"
	"reflect"
	"strings"
	"time"
)

// These checks verify frozen representations, not oracle decisions, evidence authenticity,
// authorization or holdout custody. Like the other semantic checks, they require schema-valid input.
type relevanceObject map[string]any

func relevanceMap(v any) relevanceObject { m, _ := v.(map[string]any); return m }
func relevanceList(v any) []any          { a, _ := v.([]any); return a }
func relevanceString(v any) string       { s, _ := v.(string); return s }
func relevanceNumber(v any) float64 {
	n, _ := v.(json.Number)
	f, _ := n.Float64()
	return f
}
func relevanceBytes(v any) []byte { b, _ := json.Marshal(v); return b }
func relevanceKey(incident, test any) string {
	return relevanceString(incident) + "\x00" + relevanceString(test)
}
func relevanceTime(v any) time.Time {
	t, _ := time.Parse(time.RFC3339Nano, relevanceString(v))
	return t
}

type relevanceCheck struct{ out []Violation }

func (v *relevanceCheck) bad(p string) {
	v.out = append(v.out, Violation{Location: p, Keyword: "semantic"})
}
func (v *relevanceCheck) same(a, b any, p string) {
	if !reflect.DeepEqual(a, b) {
		v.bad(p)
	}
}
func (v *relevanceCheck) count(got any, want int, p string) {
	if got == nil || relevanceNumber(got) != float64(want) {
		v.bad(p)
	}
}
func (v *relevanceCheck) seal(m relevanceObject, p string) {
	body := make(relevanceObject, len(m))
	for k, value := range m {
		if k != "digest" {
			body[k] = value
		}
	}
	d, err := Digest(relevanceBytes(body))
	if err != nil || m["digest"] != d {
		v.bad(p + "/digest")
	}
}
func relevanceDecode(doc []byte) (relevanceObject, error) {
	var m map[string]any
	err := decode(doc, &m)
	return m, err
}

func checkRelevanceLabel(doc []byte) ([]Violation, error) {
	if _, err := Digest(doc); err != nil {
		return []Violation{{Location: "/digest", Keyword: "semantic"}}, nil
	}
	m, err := relevanceDecode(doc)
	if err != nil {
		return nil, err
	}
	v := relevanceCheck{}
	v.label(m, "")
	return v.out, nil
}

func (v *relevanceCheck) label(m relevanceObject, p string) {
	v.seal(m, p)
	r, candidate, e, d, provenance := relevanceMap(m["revisions"]), relevanceMap(m["candidate"]), relevanceMap(m["evidence"]), relevanceMap(m["decision"]), relevanceMap(m["provenance"])
	state, label, method := d["adjudicationState"], d["label"], d["method"]
	file := relevanceString(candidate["file"])
	if path.IsAbs(file) || path.Clean(file) != file || file == "." || strings.HasPrefix(file, "../") {
		v.bad(p + "/candidate/file")
	}
	binary := label == "relevant" || label == "irrelevant"
	if binary && (state != "resolved" || method == nil) {
		v.bad(p + "/decision/method")
	}
	if state == "unjudged" && (label != "unknown" || method != nil || len(relevanceList(e["trials"])) != 0) {
		v.bad(p + "/decision/adjudicationState")
	}
	if state == "edge-pending" && label != "unknown" {
		v.bad(p + "/decision/label")
	}
	if e["availability"] != "available" && binary {
		v.bad(p + "/evidence/availability")
	}
	if method == "ai" && d["ai"] == nil {
		v.bad(p + "/decision/ai")
	}
	if method == "joint-edge" && d["jointEdge"] == nil || method != "joint-edge" && d["jointEdge"] != nil {
		v.bad(p + "/decision/jointEdge")
	}
	if ai := relevanceMap(d["ai"]); ai != nil && binary && relevanceNumber(ai["confidence"]) < relevanceNumber(ai["threshold"]) {
		v.bad(p + "/decision/ai/confidence")
	}
	if d["supersedes"] == m["digest"] {
		v.bad(p + "/decision/supersedes")
	}
	if provenance["partition"] == "held-out" && (provenance["origin"] != "real" || provenance["independenceAttestation"] == nil) {
		v.bad(p + "/provenance/partition")
	}
	if relevanceTime(provenance["frozenAt"]).Before(relevanceTime(provenance["labelCreatedAt"])) || relevanceTime(provenance["labelCreatedAt"]).Before(relevanceTime(provenance["selectionCutoff"])) {
		v.bad(p + "/provenance/frozenAt")
	}
	if candidate["existedAtIncident"] == true && candidate["introductionRevision"] == r["fixCommit"] {
		v.bad(p + "/candidate/existedAtIncident")
	}
	if r["fixedTree"] == r["revertedTree"] || r["fixCommit"] == r["mainlineParent"] {
		v.bad(p + "/revisions/revertedTree")
	}
	source := relevanceMap(e["source"])
	v.same(source["revision"], r["incidentCommit"], p+"/evidence/source/revision")
	if source["kind"] == "ci" && (source["run"] == nil || source["job"] == nil || source["attempt"] == nil || relevanceNumber(source["attempt"]) < 1) {
		v.bad(p + "/evidence/source/attempt")
	}
	if source["kind"] == "runtime" && (source["run"] != nil || source["job"] != nil || source["attempt"] != nil) {
		v.bad(p + "/evidence/source")
	}
	refs := map[any]bool{}
	for _, ref := range relevanceList(e["references"]) {
		refs[ref] = true
	}
	if !refs[source["receiptDigest"]] {
		v.bad(p + "/evidence/source/receiptDigest")
	}
	for i, citation := range relevanceList(d["citations"]) {
		if !refs[citation] {
			v.bad(fmt.Sprintf("%s/decision/citations/%d", p, i))
		}
	}
	frames := map[any]bool{}
	coverage := relevanceMap(e["coverage"])
	for i, item := range relevanceList(e["frames"]) {
		frame := relevanceMap(item)
		fp := fmt.Sprintf("%s/evidence/frames/%d", p, i)
		if frames[frame["id"]] {
			v.bad(fp + "/id")
		}
		frames[frame["id"]] = true
		if coverage["mappingCompleteness"] == "complete" && frame["mapping"] != "complete" {
			v.bad(fp + "/mapping")
		}
		for _, key := range []string{"incidentCommit", "fixedTree", "revertedTree"} {
			v.same(frame[key], r[key], fp+"/"+key)
		}
		if !refs[frame["evidenceDigest"]] {
			v.bad(fp + "/evidenceDigest")
		}
	}
	for i, id := range relevanceList(coverage["frameIDs"]) {
		if !frames[id] {
			v.bad(fmt.Sprintf("%s/evidence/coverage/frameIDs/%d", p, i))
		}
	}
	seen, order := map[string]bool{}, map[float64]bool{}
	for i, item := range relevanceList(e["trials"]) {
		t := relevanceMap(item)
		tp := fmt.Sprintf("%s/evidence/trials/%d", p, i)
		key := fmt.Sprintf("%s/%g", t["state"], relevanceNumber(t["repeat"]))
		if seen[key] {
			v.bad(tp + "/repeat")
		}
		seen[key] = true
		n := relevanceNumber(t["order"])
		if order[n] {
			v.bad(tp + "/order")
		}
		order[n] = true
		v.same(t["testID"], candidate["id"], tp+"/testID")
		v.same(t["harnessDigest"], r["testHarness"], tp+"/harnessDigest")
		v.same(t["configDigest"], r["config"], tp+"/configDigest")
		tree := r["fixedTree"]
		if t["state"] == "reverted" {
			tree = r["revertedTree"]
		}
		v.same(t["treeDigest"], tree, tp+"/treeDigest")
		if !refs[t["evidenceDigest"]] {
			v.bad(tp + "/evidenceDigest")
		}
		if binary && method == "oracle" && (t["profileDigest"] == nil || t["testEventDigest"] == nil) {
			v.bad(tp + "/profileDigest")
		}
	}
	if binary && method == "oracle" {
		if len(seen) != 6 || len(order) != 6 {
			v.bad(p + "/evidence/trials")
		}
		if len(frames) == 0 || coverage["scope"] != "per-test" || coverage["mappingCompleteness"] != "complete" || coverage["attribution"] != "verified" || coverage["baselineDigest"] == nil || e["sandboxAttestation"] == nil {
			v.bad(p + "/evidence/coverage")
		}
	}
}

func checkRelevanceDataset(doc []byte) ([]Violation, error) {
	if _, err := Digest(doc); err != nil {
		return []Violation{{Location: "/digest", Keyword: "semantic"}}, nil
	}
	m, err := relevanceDecode(doc)
	if err != nil {
		return nil, err
	}
	v := relevanceCheck{}
	v.dataset(m, "")
	return v.out, nil
}

func (v *relevanceCheck) dataset(m relevanceObject, p string) {
	v.seal(m, p)
	incidents, candidates, rows := relevanceList(m["incidents"]), relevanceList(m["candidateUniverse"]), relevanceList(m["rows"])
	if m["availability"] != "available" {
		if len(incidents)+len(candidates)+len(rows)+len(relevanceList(m["strata"]))+len(relevanceList(m["supersededRecordDigests"])) != 0 || m["pairCounts"] != nil || m["incidentCounts"] != nil || m["methodCounts"] != nil || len(relevanceList(m["retainedEvidence"])) != 0 || len(relevanceList(relevanceMap(m["discovery"])["sourceCursors"])) != 0 {
			v.bad(p + "/availability")
		}
		return
	}
	for _, key := range []string{"pairCounts", "incidentCounts", "methodCounts"} {
		if m[key] == nil {
			v.bad(p + "/" + key)
		}
	}
	discovery := relevanceMap(m["discovery"])
	if relevanceTime(discovery["through"]).Before(relevanceTime(discovery["from"])) {
		v.bad(p + "/discovery/through")
	}
	if discovery["truncated"] != (len(relevanceList(discovery["truncationReasons"])) != 0) {
		v.bad(p + "/discovery/truncationReasons")
	}
	byIncident, inventory := map[any]relevanceObject{}, map[string]relevanceObject{}
	ic := map[string]int{"discovered": len(incidents)}
	familyPartitions := map[any]any{}
	for i, item := range incidents {
		in := relevanceMap(item)
		ip := fmt.Sprintf("%s/incidents/%d", p, i)
		if byIncident[in["id"]] != nil {
			v.bad(ip + "/id")
		}
		byIncident[in["id"]] = in
		if partition, ok := familyPartitions[in["groupKey"]]; ok && partition != in["partition"] {
			v.bad(ip + "/partition")
		}
		familyPartitions[in["groupKey"]] = in["partition"]
		v.same(in["scope"], m["authorizedScope"], ip+"/scope")
		if in["eligible"] == true {
			ic["eligible"]++
		}
		switch in["selection"] {
		case "selected":
			ic["selected"]++
			if in["eligible"] != true {
				v.bad(ip + "/eligible")
			}
		case "excluded":
			ic["excluded"]++
		case "missing-fix":
			ic["missingFix"]++
		}
		if in["processed"] == true {
			ic["processed"]++
			if in["selection"] != "selected" {
				v.bad(ip + "/processed")
			}
		}
	}
	if len(incidents) > 1000 || ic["selected"] > 100 {
		v.bad(p + "/discovery/bounds")
	}
	for _, key := range []string{"discovered", "eligible", "selected", "processed", "excluded", "missingFix"} {
		v.count(relevanceMap(m["incidentCounts"])[key], ic[key], p+"/incidentCounts/"+key)
	}
	candidateCount := map[any]int{}
	for i, item := range candidates {
		entry := relevanceMap(item)
		candidate := relevanceMap(entry["candidate"])
		key := relevanceKey(entry["incidentGroup"], candidate["id"])
		cp := fmt.Sprintf("%s/candidateUniverse/%d", p, i)
		incident := byIncident[entry["incidentGroup"]]
		if incident == nil || incident["selection"] != "selected" {
			v.bad(cp + "/incidentGroup")
		}
		if inventory[key] != nil {
			v.bad(cp + "/candidate/id")
		}
		inventory[key] = entry
		candidateCount[entry["incidentGroup"]]++
		if candidateCount[entry["incidentGroup"]] > 500 {
			v.bad(cp + "/incidentGroup")
		}
	}
	hitBound := len(incidents) >= 1000 || ic["selected"] >= 100
	for _, count := range candidateCount {
		hitBound = hitBound || count >= 500
	}
	if hitBound && discovery["truncated"] != true {
		v.bad(p + "/discovery/truncated")
	}
	pc, methods, seenRows, strata := map[string]int{"total": len(rows)}, map[string]int{}, map[string]bool{}, map[string]int{}
	retained := map[any]bool{}
	for _, d := range relevanceList(m["retainedEvidence"]) {
		retained[d] = true
	}
	superseded := map[any]bool{}
	for _, d := range relevanceList(m["supersededRecordDigests"]) {
		superseded[d] = true
	}
	for i, item := range rows {
		row := relevanceMap(item)
		rp := fmt.Sprintf("%s/rows/%d", p, i)
		v.label(row, rp)
		for _, key := range []string{"producer", "oracleVersion", "datasetID", "datasetRevision"} {
			v.same(row[key], m[key], rp+"/"+key)
		}
		in := byIncident[row["incidentGroup"]]
		if in == nil || in["selection"] != "selected" {
			v.bad(rp + "/incidentGroup")
		} else {
			for _, key := range []string{"scope", "occurrenceRef", "revisions"} {
				v.same(row[key], in[key], rp+"/"+key)
			}
		}
		candidate := relevanceMap(row["candidate"])
		key := relevanceKey(row["incidentGroup"], candidate["id"])
		entry := inventory[key]
		if entry == nil || seenRows[key] {
			v.bad(rp + "/candidate/id")
		} else {
			v.same(row["candidate"], entry["candidate"], rp+"/candidate")
		}
		seenRows[key] = true
		d, provenance := relevanceMap(row["decision"]), relevanceMap(row["provenance"])
		if entry != nil && entry["inAffectedSuite"] == false && d["adjudicationState"] != "unjudged" {
			v.bad(rp + "/decision/adjudicationState")
		}
		v.same(provenance["frozenAt"], m["frozenAt"], rp+"/provenance/frozenAt")
		if in != nil {
			for _, binding := range []string{"groupKey", "partition", "seedConfigDigest"} {
				v.same(provenance[binding], in[binding], rp+"/provenance/"+binding)
			}
		}
		if d["supersedes"] != nil && (m["parentDigest"] == nil || !superseded[d["supersedes"]]) {
			v.bad(rp + "/decision/supersedes")
		}
		state := "unknownProcessed"
		if d["adjudicationState"] == "unjudged" {
			state = "unjudged"
		} else if d["label"] == "relevant" {
			state = "relevantResolved"
		} else if d["label"] == "irrelevant" {
			state = "irrelevantResolved"
		}
		pc[state]++
		if d["adjudicationState"] == "edge-pending" {
			pc["edgePending"]++
		}
		method := relevanceString(d["method"])
		if method == "" {
			method = "none"
		}
		methods[method]++
		e := relevanceMap(row["evidence"])
		for j, ref := range relevanceList(e["references"]) {
			if !retained[ref] {
				v.bad(fmt.Sprintf("%s/evidence/references/%d", rp, j))
			}
		}
		sk := relevanceKey(relevanceMap(e["source"])["kind"], candidate["language"]) + "\x00" + relevanceString(relevanceMap(row["scope"])["repository"])
		strata[sk]++
	}
	if len(seenRows) != len(inventory) {
		v.bad(p + "/rows")
	}
	for _, key := range []string{"total", "relevantResolved", "irrelevantResolved", "unknownProcessed", "unjudged", "edgePending"} {
		v.count(relevanceMap(m["pairCounts"])[key], pc[key], p+"/pairCounts/"+key)
	}
	for _, key := range []string{"oracle", "ai", "joint-edge", "none"} {
		v.count(relevanceMap(m["methodCounts"])[key], methods[key], p+"/methodCounts/"+key)
	}
	seenStrata := map[string]bool{}
	for i, item := range relevanceList(m["strata"]) {
		s := relevanceMap(item)
		key := relevanceKey(s["source"], s["language"]) + "\x00" + relevanceString(s["repository"])
		sp := fmt.Sprintf("%s/strata/%d", p, i)
		if seenStrata[key] || strata[key] == 0 {
			v.bad(sp)
		}
		seenStrata[key] = true
		v.count(s["pairs"], strata[key], sp+"/pairs")
	}
	if len(seenStrata) != len(strata) {
		v.bad(p + "/strata")
	}
}

func checkRelevanceEvaluation(doc []byte) ([]Violation, error) {
	if _, err := Digest(doc); err != nil {
		return []Violation{{Location: "/digest", Keyword: "semantic"}}, nil
	}
	m, err := relevanceDecode(doc)
	if err != nil {
		return nil, err
	}
	v := relevanceCheck{}
	v.seal(m, "")
	authority := relevanceMap(m["authority"])
	v.same(authority["after"], authority["before"], "/authority/after")
	freshness := relevanceMap(m["freshness"])
	v.same(freshness["source"], m["producer"], "/freshness/source")
	fv, err := checkFreshness(relevanceBytes(freshness))
	if err != nil {
		return nil, err
	}
	for _, f := range fv {
		v.bad("/freshness" + f.Location)
	}
	if m["state"] == "unknown" {
		if m["unknownReason"] == nil || m["dataset"] != nil || m["advice"] != nil || m["strata"] != nil || m["adviceUnknown"] != nil || m["missingTestAdvice"] != nil || m["candidateUniverseScope"] != "unavailable" || freshness["count"] != "unknown" || relevanceMap(freshness["denominator"])["count"] != "unknown" {
			v.bad("/state")
		}
		return v.out, nil
	}
	if m["unknownReason"] != nil || m["dataset"] == nil || m["advice"] == nil || m["strata"] == nil || m["candidateUniverseScope"] == "unavailable" || freshness["state"] != "observed" {
		v.bad("/state")
		return v.out, nil
	}
	dataset, advice := relevanceMap(m["dataset"]), relevanceMap(m["advice"])
	v.dataset(dataset, "/dataset")
	v.seal(advice, "/advice")
	if dataset["availability"] != "available" {
		v.bad("/dataset/availability")
	}
	v.same(m["producer"], dataset["producer"], "/producer")
	v.same(freshness["source"], dataset["producer"], "/freshness/source")
	v.same(advice["datasetDigest"], dataset["digest"], "/advice/datasetDigest")
	v.same(advice["sourceDigest"], dataset["sourceDigest"], "/advice/sourceDigest")
	v.same(advice["configDigest"], dataset["configDigest"], "/advice/configDigest")
	v.same(advice["manifestCommitment"], dataset["partitionCommitment"], "/advice/manifestCommitment")
	if relevanceTime(advice["committedAt"]).After(relevanceTime(dataset["frozenAt"])) {
		v.bad("/advice/committedAt")
	}
	rows, incidents, recommended := map[string]relevanceObject{}, map[any]bool{}, map[string]bool{}
	for _, item := range relevanceList(dataset["incidents"]) {
		incident := relevanceMap(item)
		if incident["selection"] == "selected" {
			incidents[incident["id"]] = true
			v.same(advice["candidateRevision"], relevanceMap(incident["revisions"])["adviceCandidateRevision"], "/advice/candidateRevision")
		}
	}
	for _, item := range relevanceList(dataset["rows"]) {
		row := relevanceMap(item)
		candidate := relevanceMap(row["candidate"])
		rows[relevanceKey(row["incidentGroup"], candidate["id"])] = row
		v.same(advice["candidateRevision"], relevanceMap(row["revisions"])["adviceCandidateRevision"], "/advice/candidateRevision")
	}
	for i, item := range relevanceList(advice["recommendations"]) {
		recommendation := relevanceMap(item)
		key := relevanceKey(recommendation["incidentGroup"], recommendation["testID"])
		if rows[key] == nil {
			v.bad(fmt.Sprintf("/advice/recommendations/%d/testID", i))
		}
		recommended[key] = true
	}
	for i, id := range relevanceList(advice["adviceUnknownIncidents"]) {
		if !incidents[id] {
			v.bad(fmt.Sprintf("/advice/adviceUnknownIncidents/%d", i))
		}
	}
	for i, item := range relevanceList(advice["absentTests"]) {
		if !incidents[relevanceMap(item)["incidentGroup"]] {
			v.bad(fmt.Sprintf("/advice/absentTests/%d/incidentGroup", i))
		}
	}
	v.count(m["adviceUnknown"], len(relevanceList(advice["adviceUnknownIncidents"])), "/adviceUnknown")
	v.count(m["missingTestAdvice"], len(relevanceList(advice["absentTests"])), "/missingTestAdvice")
	v.count(freshness["count"], len(rows), "/freshness/count")
	v.count(relevanceMap(freshness["denominator"])["count"], len(rows), "/freshness/denominator/count")
	v.same(relevanceMap(freshness["denominator"])["unit"], "pair", "/freshness/denominator/unit")
	for _, stratum := range []string{"oracle", "ai", "joint-edge", "combinedSupplementary"} {
		counts := map[string]int{"pairTotal": len(rows)}
		for key, row := range rows {
			d := relevanceMap(row["decision"])
			if stratum != "combinedSupplementary" && d["method"] != stratum {
				continue
			}
			if d["adjudicationState"] == "unjudged" {
				if recommended[key] {
					counts["unjudgedRecommendations"]++
				}
			} else if d["label"] == "unknown" {
				if recommended[key] {
					counts["groundTruthUnknownRecommendations"]++
				}
			} else {
				counts["resolvedPairs"]++
				switch {
				case recommended[key] && d["label"] == "relevant":
					counts["tp"]++
				case recommended[key]:
					counts["fp"]++
				case d["label"] == "relevant":
					counts["fn"]++
				default:
					counts["tn"]++
				}
			}
		}
		metric := relevanceMap(relevanceMap(m["strata"])[stratum])
		mp := "/strata/" + stratum
		for _, key := range []string{"tp", "fp", "fn", "tn", "groundTruthUnknownRecommendations", "unjudgedRecommendations", "resolvedPairs", "pairTotal"} {
			v.count(metric[key], counts[key], mp+"/"+key)
		}
		for _, ratio := range []struct {
			key  string
			n, d int
		}{{"precision", counts["tp"], counts["tp"] + counts["fp"]}, {"recall", counts["tp"], counts["tp"] + counts["fn"]}, {"resolvedPairCoverage", counts["resolvedPairs"], len(rows)}} {
			got := metric[ratio.key]
			if ratio.d == 0 && got != nil || ratio.d != 0 && (got == nil || relevanceNumber(got) != float64(ratio.n)/float64(ratio.d)) {
				v.bad(mp + "/" + ratio.key)
			}
		}
	}
	return v.out, nil
}
