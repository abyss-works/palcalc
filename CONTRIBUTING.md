# Contributing

Thank you for contributing to this repository.

## Contribution Scope

- Keep each pull request focused on a single bug fix, feature, or documentation improvement.
- Discuss breaking API or architectural changes in an issue before implementing large rewrites.
- Follow the path risk tiers and diff size budgets defined in `.github/pr-policy.json`.

## Pull Request Size Limits

| Tier | Guidance |
|---|---|
| Small (preferred) | Up to 300 changed lines across a small set of related files |
| Medium | Up to 800 changed lines with clear rationale and tests |
| Large | Split into smaller stacked or sequential PRs unless explicitly approved |

## Local Verification Checklist

1. Enable repository Git hooks: `git config core.hooksPath .githooks`.
2. Run unit, integration, and structural guard tests locally.
3. Run the linter and build checks with zero warnings or errors.
4. Confirm no secrets, host-specific paths, or unrelated files are staged.
5. Use Conventional Commit messages without automated `Co-authored-by:` signatures.
6. Fill out `.github/PULL_REQUEST_TEMPLATE.md` including the AI disclosure checkboxes (`AI_POLICY.md`).
