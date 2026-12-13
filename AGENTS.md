# Omarchy utilities

This public repository is the maintained source for the components listed in
README.md. It is separate from Codex Ops, VoxType, and Deck Builder Lite.

When asked to change a component, implement it here, run its relevant checks
and tests, and review the diff before committing. Do not add an automatic
updater, deployment daemon, deployment playbook, status service, or additional
skill unless explicitly requested.

Read the installed Omarchy skill for desktop changes. Never edit packaged
`/usr/share/omarchy` files. Files beneath `files/` map to paths beneath a user's
home directory and files beneath `system/` map to paths beneath `/`;
machine-specific monitor/touchpad settings, credentials, and runtime data remain
local. Files under `examples/` are reference snippets only, not a
home-directory overlay.

The repository contains no credentials, real backup destination or recovery
item identifiers, device pairings, account authentication, logs, or backup and
screensaver history. Keep those local. Use the installed Codex Secrets skill for
1Password work. Preserve attribution and component licenses.

When installing or verifying changes on a live desktop, prefer updating only the
affected component. Plugin changes require a full `omarchy restart shell`;
Hyprland changes require `hyprctl reload` plus `hyprctl configerrors`. Avoid
closing user windows or interrupting transfers while checking behavior.
