package conformance

import (
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"time"

	"github.com/gowebpki/jcs"
)

// The install-receipt fixture trust anchors: the PUBLIC halves of the non-secret fixture keys in
// tools/installreceipt/fixturekeys (tools/installreceipt TestConformanceAnchorsMatchTheFixtureKeys proves they agree). This file imports nothing from
// the repository because products vendor conformance/*.go into their own module.
type installReceiptAnchor struct {
	publicKey     string // raw standard base64, no padding
	product, inst string
}

var installReceiptAnchors = []installReceiptAnchor{
	{"IWvVQSbg39r2QEltrP4fucG3tyzO+Z5jYkWK5NE9BcM", "catalog", "catalog-fixture-1"},
	{"bMjBuHn3oLDytTd83haPW9LMZjUxDZH14tFivq7/LiU", "catalog", "catalog-fixture-1"},
	{"auZ06AWvrhijzvjAP8gnagCnmp1eB06B4gbRhlSHeIg", "review", "review-fixture-1"},
}

const installReceiptSigningContext = "rice-contracts/install-receipt/v1\n"

func installReceiptAnchorFor(keyID string) (ed25519.PublicKey, string, string, bool) {
	for _, a := range installReceiptAnchors {
		raw, err := base64.RawStdEncoding.DecodeString(a.publicKey)
		if err != nil || len(raw) != ed25519.PublicKeySize {
			continue
		}
		sum := sha256.Sum256(raw)
		if "sha256:"+hex.EncodeToString(sum[:]) == keyID {
			return ed25519.PublicKey(raw), a.product, a.inst, true
		}
	}
	return nil, "", "", false
}

// checkInstallReceiptFixture verifies an install-receipt/v1 golden fixture: canonical scope order
// and issuedAt (a real calendar time), a key in the fixture trust anchor set, the issuer that key is
// bound to, and the Ed25519 signature over the signing input (docs/install-receipt-profile.md). A
// product does not use this check on its own receipts: it uses tools/installreceipt with its own
// key resolver.
func checkInstallReceiptFixture(doc []byte) ([]Violation, error) {
	var r struct {
		Claims struct {
			Issuer struct {
				Product  string `json:"product"`
				Instance string `json:"instance"`
			} `json:"issuer"`
			IssuedAt string   `json:"issuedAt"`
			Scopes   []string `json:"scopes"`
		} `json:"claims"`
		Signature struct {
			KeyID string `json:"keyId"`
			Value string `json:"value"`
		} `json:"signature"`
	}
	if err := json.Unmarshal(doc, &r); err != nil {
		return nil, err
	}
	var out []Violation
	bad := func(location string) { out = append(out, Violation{Location: location, Keyword: "semantic"}) }
	if installReceiptHasDuplicateKey(doc) {
		bad("")
		return out, nil
	}
	scopes := r.Claims.Scopes
	for i := 1; i < len(scopes); i++ {
		if scopes[i] <= scopes[i-1] {
			bad("/claims/scopes")
			break
		}
	}
	if _, err := time.Parse("2006-01-02T15:04:05Z", r.Claims.IssuedAt); err != nil || len(r.Claims.IssuedAt) != len("2006-01-02T15:04:05Z") {
		bad("/claims/issuedAt")
	}
	pub, product, instance, ok := installReceiptAnchorFor(r.Signature.KeyID)
	if !ok {
		bad("/signature/keyId")
		return out, nil
	}
	if product != r.Claims.Issuer.Product || instance != r.Claims.Issuer.Instance {
		bad("/claims/issuer")
	}
	sig, err := base64.RawURLEncoding.Strict().DecodeString(r.Signature.Value)
	input, inErr := installReceiptSigningInput(doc)
	if err != nil || len(sig) != ed25519.SignatureSize || inErr != nil || !ed25519.Verify(pub, input, sig) {
		bad("/signature/value")
	}
	return out, nil
}

// installReceiptSigningInput is SigningContext plus the RFC 8785 form of the document without
// signature.value. The document already passed its schema, so it is a closed, number-free object.
func installReceiptSigningInput(doc []byte) ([]byte, error) {
	var top map[string]json.RawMessage
	if err := json.Unmarshal(doc, &top); err != nil {
		return nil, err
	}
	var sig map[string]json.RawMessage
	if err := json.Unmarshal(top["signature"], &sig); err != nil {
		return nil, err
	}
	delete(sig, "value")
	rawSig, err := json.Marshal(sig)
	if err != nil {
		return nil, err
	}
	top["signature"] = rawSig
	body, err := json.Marshal(top)
	if err != nil {
		return nil, err
	}
	canonical, err := jcs.Transform(body)
	if err != nil {
		return nil, err
	}
	return append(bytes.Clone([]byte(installReceiptSigningContext)), canonical...), nil
}

// installReceiptHasDuplicateKey reports an object that repeats a key at any depth, comparing keys
// after JSON unescaping. Verifiers must refuse such a document before computing a signing input.
func installReceiptHasDuplicateKey(doc []byte) bool {
	dec := json.NewDecoder(bytes.NewReader(doc))
	var walk func() bool
	walk = func() bool {
		tok, err := dec.Token()
		if err != nil {
			return true
		}
		delim, ok := tok.(json.Delim)
		if !ok {
			return false
		}
		if delim == '{' {
			seen := map[string]bool{}
			for dec.More() {
				k, err := dec.Token()
				key, isString := k.(string)
				if err != nil || !isString || seen[key] {
					return true
				}
				seen[key] = true
				if walk() {
					return true
				}
			}
		} else {
			for dec.More() {
				if walk() {
					return true
				}
			}
		}
		_, err = dec.Token()
		return err != nil
	}
	return walk()
}
