# Security Policy

## Local execution

This extension talks to your local Ollama server (default `http://127.0.0.1:11434`). On a fresh machine, 1-click setup may download official Ollama from GitHub releases and the chosen model through that local server. Downloads are limited to official HTTPS hosts and checked against the published SHA-256 list. It does not send your code, hardware details, or chat prompts to any remote server.

## Model deletion protection

The extension records models it installs in VS Code `globalState` and refuses to call Ollama's delete endpoint for any model not in that list.

## Safety with abliterated models

Abliterated models have fewer built-in refusals. Always inspect code, shell commands, and tool edits before running them.

## Reporting a vulnerability

Open a private security advisory on GitHub or contact the maintainer directly. Do not post exploit details in a public issue before a fix is ready.
