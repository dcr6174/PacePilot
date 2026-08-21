# Security Policy

## Supported versions

Security fixes are applied to the latest PacePilot release.

## Reporting a vulnerability

Do not publish an exploitable security issue in a public GitHub issue. Use the repository's private vulnerability reporting feature under **Security → Advisories → Report a vulnerability**.

Include the affected version, impact, reproduction steps, and any suggested mitigation. Do not include private browsing data, account credentials, or copyrighted media.

## Security design

PacePilot uses Manifest V3, contains no remotely hosted code, sends no analytics, and stores preferences through Chrome's extension storage. Contributors should avoid adding dependencies or permissions unless they are necessary and reviewed.
