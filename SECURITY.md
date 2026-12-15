# Security Policy

## Reporting a Vulnerability

Do **not** open a public issue, pull request, or discussion for suspected security vulnerabilities.

Instead, report vulnerabilities privately through the repository's private security advisory channel or designated security contact:

1. Describe the affected component, version or commit, and potential impact.
2. Provide minimal reproduction steps or a proof of concept.
3. Avoid including real production credentials or third-party personal data.

## Response Expectations

- **Acknowledgement**: Within 3 business days of receipt.
- **Triage and Remediation**: Maintainers will assess severity, coordinate a fix privately, and publish an advisory after a patch is available.
- **Coordinated Disclosure**: Please allow maintainers reasonable time to release a fix before public disclosure.

## Hygiene Expectations for Contributors

- Never commit `.env` files, API tokens, private keys, or session cookies.
- Report accidental secret exposure immediately so credentials can be rotated and revoked.
