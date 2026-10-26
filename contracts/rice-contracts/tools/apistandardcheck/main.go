package main

import (
	"flag"
	"fmt"
	"os"

	"github.com/moabualruz/rice-contracts/tools/apistandard"
)

func main() {
	root := flag.String("root", ".", "contracts repository root")
	writeProblems := flag.Bool("write-problem-docs", false, "render problem documentation from the canonical registry")
	writeIntegrity := flag.Bool("write-integrity", false, "write the profile checksum manifest and route binding")
	flag.Parse()
	if flag.NArg() != 0 || (*writeProblems && *writeIntegrity) {
		fmt.Fprintln(os.Stderr, "usage: apistandardcheck [--root DIR] [--write-problem-docs|--write-integrity]")
		os.Exit(2)
	}
	if *writeProblems {
		count, err := apistandard.WriteProblemDocs(*root)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		fmt.Printf("api-standard problems: %d documents written\n", count)
		return
	}
	if *writeIntegrity {
		digest, err := apistandard.WriteIntegrity(*root)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		fmt.Printf("api-standard integrity: %s\n", digest)
		return
	}
	if err := apistandard.Check(*root); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Println("api-standard/v1: profile, integrity, list vectors, problem types, route inventory and Spectral proofs verified")
}
