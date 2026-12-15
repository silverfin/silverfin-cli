# Changelog

All notable changes to this project will be documented in this file.

## [1.65.0] (15/12/2026)
Check every id given on the command line before the command runs, so a typo or an unset variable is named and stopped instead of reaching the platform and coming back as a confusing authorization or not-found error.
- The firm, partner, company, period, export file, sampler and template (`--id`) ids are all covered. An id has to be a positive whole number, so a zero-padded id such as `007` is rejected and answered with the id it names: the CLI stores credentials under the exact id it is given, so a firm authorized as `7` was never reachable as `007`.
- An empty id, as an unset variable gives, is now an error instead of being ignored: `silverfin config --set-firm ""` and the other `config` id options used to exit successfully having done nothing.
- `silverfin authorize` refuses an invalid firm id at the prompt, before opening the browser.
- `silverfin config --set-firm` checks the id before storing it, rather than saving a bad one for every later command in that directory to trip over.
- `silverfin company-data-copier` no longer accepts a zero-padded company or period id, which it previously converted for you.

## [1.64.0] (03/12/2026)
Clearer error messages when a template command fails, and a command that fails now always reports it as failed, so a script or CI step stops instead of carrying on as if everything worked.

Commands that now report a failure (exit code `1`, where `0` means success):
- A single update (`--handle`, `--name`, `--id`) whose template ID is missing or whose template is skipped. It used to report success.
- A single update the API answers with `404` or `400`, for example a stale ID in `config.json` for a template deleted on the firm. It used to report success.
- An `--all` update where a template is skipped (invalid folder name or `config.json`).
- An update the API rejects (`422`). The CLI no longer stops there: it lists the field errors (e.g. `name_nl: can't be blank`), updates the remaining templates, then reports the failure.
- Lookups, imports and creates on a firm or partner with Dutch disabled. They stop with a message to enable Dutch. Updates still run, with a warning.

Also improved:
- A server error (`5xx`), rate limit (`429`) or network failure is no longer reported as a CLI bug. The CLI shows the status or error code and a hint to retry.
- With Dutch disabled, an update that was saved no longer reports `update failed`, a create no longer makes a duplicate, and `import-reconciliation` no longer lets the next update overwrite the Dutch name with the handle.
- "ID is missing" names the right `config.json` field for each template type, and for account templates and export files the `get-…-id` command that fixes it.
- A `403` names the firm or partner, and an `--all` summary lists the templates it skipped.

## [1.63.1] (06/11/2026)
Fix `create-account-template -p <partner-id>` dropping the partner's `mapping_list_ranges`. The create payload was always filtered down to `firm` ranges, so a template created on a partner arrived with no mapping list association at all — only its base `account_range`. The follow-up `update-account-template` then had to *add* the range instead of updating it, which the API rejects with `422 Not allowed to add range for mapping list <id>`.

Also hardened the same create path: it no longer throws a `TypeError` when a template's `config.json` has no `mapping_list_ranges` key, and a create that fails with a 400/404 is now reported and exits with code `1` instead of crashing on an undefined response (`sfApi` returns nothing for a 400/404, but the success message read `response.data` before checking the status). A 422 or 403 still stops the process inside the API layer. The new template ID is now stored in the local folder the template was read from, rather than the folder named after the `name_nl` the API returns. `create-export-file` gets the same two fixes.

## [1.63.0] (06/11/2026)
`silverfin run-sampler` now waits up to 2 hours (was 1) for a live run and rides out up to two failed status polls in a row, and its `--compact` diff also covers the `results` register, adds output-vanished, scope and visual-only tiers, and shortens long values and oversized diffs to fit a PR comment.
New flag `--from-zip` (no `--partner` needed) rebuilds the diff from a downloaded `results.zip`, `--add-diffs-folder` (rewrites that zip in place) and `--extract-flagged-only <dir>` save the flagged entries' before/after `view.html`, and `--keep-extracted` and `--json` save the extracted files or diff data from that or a live `--compact` run, exiting 1 when a requested output can't be written.
The sampler also sends `auto_hide_formula`, `reconciliation_type`, `handle` and `name_*`, and dependencies are updated.

## [1.62.2] (05/11/2026)
`silverfin stats` no longer fails on newer git versions, which refuse to run the deprecated `git whatchanged` command. The YAML file changes are now read with `git log`, with the same results.

## [1.62.1] (05/11/2026)
`config --list-all` no longer lists the configured host as if it were an authorized firm. Dependencies updated.

## [1.62.0] (02/11/2026)
Added a `--solid` option to `silverfin authorize`. It requests only the `solid:publish` scope, for a token that can only publish Solid templates, and stores that token as `solidAccessToken` and `solidRefreshToken` next to the firm's current token. Your API application must have `solid:publish` in its scopes. `config --refresh-token` renews both tokens, and fails if one of them fails.

## [1.61.0] (29/10/2026)
Honour a per-firm `autoRenew` flag in the stored credentials and report authentication failures cleanly.
- A firm with `autoRenew: false` no longer renews its token automatically on a `401`; any other value keeps the current behaviour. `config --refresh-token` still renews on request.
- Authentication failures now end with a message naming the firm instead of a stack trace, and exit with code `2` instead of `1`.
- Dependencies updated.

## [1.60.3] (16/10/2026)
Fix the default `config.json` created by `create-reconciliation` and `get-reconciliation-id`: it used `allow_duplicate_reconciliation` instead of `allow_duplicate_reconciliations`. Existing config files with the old key can have it renamed.

## [1.60.2] (13/10/2026)
`company-data-copier` now explains a 422 response:
After the API error it warns that the source company and the destination firm (`-f`) are usually on different stacks, the most common cause of `source_company_id <id> does not exist`.

## [1.60.1] (12/10/2026)
Add a test asserting that unknown per-firm credential fields survive a store -> save -> load cycle, so fields written by other tools are not silently dropped. No behaviour change. Dependencies updated.

## [1.60.0] (10/09/2026)
Added `update-text-properties` command. It uploads custom text properties from a Liquid Test YAML file to a company file at company, period, reconciliation and account levels for the entries referenced in the test scenario. Usage: `silverfin update-text-properties -u <url> -t <test-name>`. The YAML file read is the one referenced by the template's `config.json` `test` key (same as `run-test`); pass `--file <exact-file-name>` to read another file, e.g. a year variant like `*_TY25_liquid_test.yml`. When the test name exists in several templates the command lists them and asks for `--handle` instead of guessing. Also supports `--dry-run` to preview the payload and `--yes` to skip the confirmation prompt.

## [1.59.0] (19/08/2026)
Add a workflow filter to the stats command: use `--workflow <handle>` for one workflow or `--workflow` on its own to report on every workflow in the workflows folder.
- Workflow statistics cover the templates the workflow file lists which are stored in this repository, excluding shared parts. A listed template you have not imported is left out of the totals and named in a warning, instead of being counted and having a template folder created for it.
- The YAML columns now count templates rather than test files: a template holding several liquid test files is counted once, its unit tests are added up, and the coverage percentages can no longer exceed 100%. The affected column headings were renamed, so the YAML columns of rows written before this release are not comparable with the ones written from now on.
- A CSV file which cannot be written (open in another program, no permission) is now reported with its path, and the statistics are still shown in the terminal. Previously the command ended in a stack trace.

## [1.58.0] (31/07/2026)
Added the `company-data-copier` command, which triggers the platform Data Copier to copy a source company's data (account values incl. adjustments, text properties, people/company drop and configuration) into a brand-new company in a destination development firm. Intended for BSO developers to reproduce a client's situation in a dev firm without touching the production firm. Only *data* is copied, not template *code* — templates must already exist in the destination firm to be populated.

## [1.57.2] (30/07/2026)
Cap the liquid-test polling interval at 5 seconds. The delay between result polls grew 5% per poll without a limit, so long test runs (~10 minutes) were only checked every 30-60 seconds and a finished run could sit unnoticed for up to a minute.

## [1.57.1] (15/07/2026)
Improve `silverfin run-sampler` by adding a compact output mode.

## [1.57.0] (14/07/2026)
Added a new `silverfin run-sampler` command to run the Liquid Sampler for partner templates. Specify a partner with `-p` and one or more reconciliation text handles (`-h`), account detail template names (`-at`), and/or shared part names (`-s`), optionally scoping the run to specific firms with `--firm-ids`. Pass `--id <sampler-id>` to fetch and display the results of an existing sampler run instead.

## [1.56.3] (03/07/2026)
Improve `run-test --status` output for CI: surface the underlying error message when a run ends in `test_error`/`internal_error` (previously reported as a bare `FAILED` with no reason), and suppress the progress spinner when stdout is not a TTY (it flooded CI logs with hundreds of "Running tests.." frames).

## [1.56.2] (25/06/2026)
Send the staging HTTP Basic Auth header on firm OAuth token requests only when the staging gateway actually requires it (detected via a one-time `WWW-Authenticate: Basic` probe). Fixes `silverfin authorize` and token refresh failing with "unknown client" on stagings that have HTTP basic auth disabled.

## [1.56.1] (08/06/2026)
Increase the waiting time for the test runs to avoid timeout errors.

## [1.56.0] (04/06/2026)
Allow subfolders in template directories.

## [1.55.2] (04/06/2026)
Update dependencies to fix security vulnerabilities.

## [1.55.1] (03/06/2026)
Increase test coverage.

## [1.55.0] (27/05/2026)
Added an error summary at the end of the `update-reconciliation --all`, `update-shared-part --all`, `update-export-file --all`, and `update-account-template --all` commands.

## [1.54.2] (13/05/2026)
Fix error reporting in `silverfin authorize`, `refresh-token`, and the partner-key refresh: previously some failures (notably network-layer errors with no HTTP response) crashed with `Cannot read properties of undefined (reading 'status')` or exited silently — they now print the underlying error so the cause is visible.

## [1.54.1] (14/04/2026)
Increase the waiting time for the test runs to avoid timeout errors.

## [1.54.0] (17/02/2026)
Added `create-test` command support for account templates (fetches template data, period data, and custom data).

## [1.53.0] (11/02/2026)
We have introduced a new command `silverfin check-dependencies -h reconciliation_handle`.
Currently, it only works for reconciliation templates and detects which templates reference the given handle in their Liquid Test data.

## [1.52.2] (11/02/2026)
Update description of the `silverfin update-all-templates` command

## [1.52.1] (21/01/2026)
In this update we solved a bug related to the `silverfin run-test -p "string pattern" -h template_handle` command. Previously, when we run tests and define a pattern, those tests can include an alias, but the anchor was defined in a different section that gets filtered out when running the tests. This has now been resolved.

## [1.52.0] (12/01/2026)
This update improves test execution performance when running tests with status checks across multiple template handles. 
Tests are now run in parallel for multiple handles when using the `--status` flag, significantly reducing the overall execution time. Previously, tests with status checks for multiple handles would run sequentially, but now they leverage parallel processing for better efficiency. This change only affects the `silverfin run-test` command when both multiple handles and the status flag are used together.

## [1.51.0] (08/01/2026)

This update should have no user impact whatsoever.
Replace Windows-specific dependencies with built-in functionality to improve cross-platform compatibility and reduce security risks related to npm dependencies.
Unify how files are downloaded, stored and opened across different commands.

## [1.50.0] (07/01/2026)

We introduce a new command `silverfin generate-export-file` which enables the creation of export files (XBRLs, iXBRLs, CSV, etc.) with the CLI. This could be used as part of your development process, for example, after updating an export file template to quickly generate a new export without the need to go to Silverfin's website. It should display any validation errors in the terminal and open the generated file in the default application (browser, text editor, etc.). See more details on how to use it by running `silverfin generate-export-file --help`.

## [1.49.0] (07/01/2026)
In this version we are introducing Liquid batch/pattern testing. An extra option was added to the `silverfin run-test`command to run all tests which conatin a common string.
To enable it run `silverfin run-test -p "string pattern" -h template_handle`

## [1.48.0] (25/09/2025)
In this version we are introducing TAB autocompletion for the CLI commands. It should autocomplete command names, flags, and template handles and names.
To enable it, run `silverfin config --set-autocompletion` and follow the instructions.

## [1.47.1] (13/11/2025)
- Fix: Update authorize command to use user-inputted firm ID when calling `getFirmName` function rather than default firm ID

## [1.47.0] (23/09/2025)
- Added `create-all-templates` and `update-all-templates` commands, which will create or update all templates for a given firm at once

## [1.46.0] (23/09/2025)
- Added `description_en`, `description_nl`, `description_fr` to the `accountTemplate` class
- Added `description_en`, `description_nl`, `description_fr` to the `exportFile` class
- Added `description_en`, `description_nl`, `description_fr` to the `reconciliationText` class

## [1.45.3] (16/09/2025)
- Fix: when creating a yaml file from an existing template, and a CustomDrop collection contains more than 10 items, we were wrongly sorting them alphabetically instead of by key id.

## [1.45.2] (12/09/2025)
- Fix: make sure template supports all 7 locales but not all locales get populated automatically.

## [1.45.1] (29/08/2025)
- Fix: when fetching the Period CustomDrop, we were limited to 200 results. Implemented pagination to fetch all results.

## [1.45.0] (28/08/2025)
- A new config file attribute `test_firm_id` was added for account templates and reconciliations texts.
Adding it with a specific firm will make sure that this firm is used for the Github actions.

## [1.44.0] (11/08/2025)
- `create-account-template` command will now create an empty .yml file

## [1.43.0] (11/08/2025)
- It is now possible to use the `create-test` command on files that are relying directly on partners code.
- period.custom data is now picked up when using the `create-test` command

## [1.42.0] (07/08/2025)
Now it is possible to call update commands using the `--id` option, which allows to update a specific template by its ID.
For example: `silverfin update-reconciliation --id 12345`

## [1.41.0] (28/07/2025)
- Add tests for the accountTemplate class

## [1.40.0] (08/07/2025)
- `stats` command now displays the amount of yaml files that have at least two unit tests defined

## [1.39.0] (07/07/2025)
- Add tests for the exportFile class

## [1.38.0] (04/07/2025)
- Added a changelog.md file and logic to display the changes when updating to latest version