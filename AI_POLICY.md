# AI Policy

This repository welcomes responsible use of AI-assisted development tools when contributors remain fully accountable for every line submitted.

## Disclosure Standard

- Every pull request must complete the AI disclosure checkboxes in `.github/PULL_REQUEST_TEMPLATE.md`.
- State whether AI tools were used for research, drafting, code generation, or test authoring.
- Do not add automated `Co-authored-by:` tool trailers to commit messages.

## Human Review and Accountability

- **Ownership**: The human contributor who opens the PR is responsible for correctness, licensing compliance, security, and maintainability.
- **Verification**: Every AI-assisted change must be reviewed line by line and verified with local tests before submission.
- **No Unverified Submissions**: Never submit unexecuted or unreviewed generated code, fabricated benchmarks, or invented citations.
- **High-Risk Paths**: Changes touching authentication, permissions, cryptography, CI/CD, or deployment configuration (`red` tier in `.github/pr-policy.json`) require explicit human design review and test evidence.
