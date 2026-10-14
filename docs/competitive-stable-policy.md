# Competitive stable policy

The competitive carrier manifest is a compatibility boundary between product owners and rice-ui. A change must preserve the row identity and make the carrier decision reviewable.

## Stable fields

The following fields are stable contract keys:

- `id` is one of `CB-01` through `CB-27`; IDs are never reused for a different capability.
- `cmpRows` identifies the comparison rows covered by that capability; removing or reassigning a comparison row is a breaking contract change.
- `priority` and `owner` identify review urgency and decision ownership.
- `ui.status` distinguishes an implemented shared carrier from an intentional no-UI decision.

The component package and name are also contract references. Renaming or removing a referenced component requires an atomic manifest and component-manifest change, plus a migration note for each affected product.

## Allowed changes

Adding a carrier for an existing row is compatible when the existing carriers remain valid and the new component is exported, documented and covered by the component manifest. Correcting a carrier to another existing component is a breaking change unless the owning product has accepted the migration. A no-UI row may gain a carrier only after its owner changes the decision and supplies the component contract.

Do not add a placeholder carrier to make the validator pass. `CB-07` and `CB-08` must retain their explicit reasons while those capabilities remain owned outside rice-ui.

## Review and release rules

1. Edit the manifest and its schema or validator in the same change when the contract shape changes.
2. Run `npm run check:competitive` and the full CI phase of the canonical gate.
3. Review every changed `id`, `cmpRows`, owner, status, carrier package and component name.
4. Treat a row identity, comparison-row, owner or carrier removal as a release-note-worthy breaking change.
5. Keep the manifest ordered by ID and keep no-UI reasons concrete enough to explain ownership and the missing UI seam.

The generated component manifest remains the source of truth for whether a carrier exists. The competitive manifest does not copy component metadata, so component details can evolve without silently changing the capability rows.
