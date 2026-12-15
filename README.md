# Silverfin CLI

![tests-workflow](https://github.com/silverfin/silverfin-cli/actions/workflows/tests.yml/badge.svg)

A command-line tool for Silverfin template development.

## Why a CLI ?

This CLI was conceived to enable the development of Silverfin templates externally, offering extra flexibility in our development flow and the option to leverage existing tools like repositories and custom pipelines. It is designed to work seamlessly with git, allowing you to store templates in repositories and interact with Silverfin using the CLI.

Built on top of the [Silverfin Public API](https://developer.silverfin.com/reference/get-started-1), it has evolved beyond a standalone application to become part of the [Silverfin VS Code Extension](https://github.com/silverfin/silverfin-vscode). Additionally, it can be implemented in GitHub Actions for managing template updates ([example](https://github.com/silverfin/example_liquid_repository)).

## What can be used for ?

- Create, read, update your templates from the command-line while storing them in git repositories.
- Run your Liquid Tests from the command-line.
- Generate Liquid Tests from existing company files.

## Setup & Basic Usage

### Requirements

#### API credentials

To use this CLI tool you first need to register an API application within Silverfin. You will get a `client_id` and `secret`.

You will need (at least) the following scopes: `administration:read administration:write financials:read financials:write workflows:read`

#### Node

To make use of this CLI, you will need to have Node.js installed.
You can check if you already have it by running `node --version`.
If not you can download it from the [official website](https://nodejs.org/).

#### Git

As mentioned before, it is recommended to be used together with git. [Official website](https://git-scm.com/downloads)

### CLI Installation

It is recommended to install the CLI globally by doing:

```bash
npm install -g https://github.com/silverfin/silverfin-cli.git
```

If you prefer, you could opt to add the CLI as a dependency to each of your projects containing a Liquid repository. Keep in mind that by doing so, the CLI may not work as expected (for example, the `update` command assumes that extension is installed globally).

### Set your API credentials

You will need to set up your API credentials as environmental variables. Add them to an existing file in your system (e.g. `~/.bash-profile`, `~/.bashrc` or `~/.zshrc`).

```bash
export SF_API_CLIENT_ID=...
export SF_API_SECRET=...
```

### Host

In case you need to use a different host, you can set it up by using the command `silverfin config --set-host [url]`. By default it would be `https://live.getsilverfin.com`.

It is also possible to set it up as an environmental variable, but this has been deprecated and will be removed in future versions.

```bash
export SF_HOST=...
```

### Staging environment

If you need to use the CLI with a staging environment, you can set it up by using the command `silverfin config --set-host [url]` and setting the proper host.

Staging environments implement Basic Authentitation on top of the existing OAuth2.0 authentication, so to make use of it you will need to set up the following environmental variables:

```bash
export SF_BASIC_AUTH=...
```

## Important considerations and assumptions that we adder to

## Advanced Settings

Enable the "Dutch" locale in the firm's or partner's 'Advanced' settings. The CLI requires it: account template and export file folders are named after `name_nl`, and the API rejects a template with a blank `name_nl`. With Dutch disabled, the API leaves `name_nl` out of its responses, so lookups, imports and creates stop with a message to enable Dutch, and updates warn that it is disabled.

## Project structure conventions

The CLI will stick to some conventions regarding the structure and organization of your templates. We recommend that you organize your templates following the same principles.

### Repository

[Here](https://github.com/silverfin/example_liquid_repository) is an example of the directory structure that you can clone to use as a starting point of a new project, but basically files and directories are organized as follows:

```bash
/project
    /reconciliation_texts
        /[handle]
            main.liquid
            config.json
            /text_parts
                part_1.liquid
                part_2.liquid
            /tests
                README.md
                [handle]_liquid_test.yml
    /shared_parts
        /[name]
            [name].liquid
            config.json
    /export_files
        /[name]
            main.liquid
            config.json
            /text_parts
                part_1.liquid
                part_2.liquid
    /account_templates
        /[name_nl]
            main.liquid
            config.json
            /text_parts
                part_1.liquid
                part_2.liquid
            /tests
                README.md
                [name_nl]_liquid_test.yml
    /workflows
        [workflow_handle].json
```

### Workflows

The optional `/workflows` directory groups templates so statistics can be reported per workflow (see [Statistics](#statistics)). Each workflow is a single JSON file, and the file name (without the `.json` extension) is the workflow handle used with `--workflow`.

```json
{
  "name": "Workflow 1",
  "templates": {
    "reconciliations": ["reconciliation_text_1", "reconciliation_text_2"],
    "accounts": ["account_1"],
    "exports": ["export_1"]
  }
}
```

- `name` is the label shown in the terminal output and stored in the CSV.
- `templates.reconciliations`, `templates.accounts` and `templates.exports` are all required, and each must be an array. Use an empty array when the workflow contains no template of that type.
- The values are the identifiers described in [Naming conventions](#naming-conventions): the `handle` for Reconciliation Texts and the `name_nl` for Account Templates and Export Files. They must match the directory names in your repository.
- Shared Parts are not part of a workflow, so they are excluded from workflow statistics.

### Naming conventions

- As you can see in the previous diagram, we use `handle` for Reconciliation Texts, `name` for Shared Parts and `name_nl` for Account Templates and Export Files as their identifiers. We _strongly recommend to keep them unique_ since they will be used to name the directories, liquid files and yaml files and also to identify templates while running each of the commands. The only case where duplicate handles are supported in a single firm, are templates that are added from a marketplace package (so you could have one custom reconciliation text and one from the marketplace using the same handle, the CLI will skip the one from the marketplace and try to identify the custom one).
- The principal file of a Reconciliation Text, Export File or Account Template is always named `main.liquid` while every part is stored inside `/text_parts`.
- For shared parts, since there is only one liquid file, we use the `name` property to give the name to the liquid file.
- All templates always have a `config.json` file, where all the details of the template are stored.
- Reconciliation Texts and Shared Parts must be named using only alphanumeric characters and underscores. Meanwhile, Account Templates and Export Files should exclude backslashes and forward slashes from their name, to avoid any potential conflicts with the directory structure.

### Test files

- Reconciliation Texts and Account Templates can stored Liquid Tests inside `/test`. You could store here multiple YAML files if needed, but only one will be used by the CLI to run the tests, and it's the one that follows the naming convetion shown in the previous diagram (`[handle]_liquid_test.yml` for Reconciliation Texts ot `[name_nl]_liquid_test.yml for Account Templates`). Note as well that we stick to using `.yml` instead of `.yaml`

## How to use it ?

By installing the CLI globally, you will be able to run it simply with the command `silverfin`

### Help

The only command that you really need to know, since it will provide you with a list of all the available commands.

```bash
silverfin --help
```

You can also run `--help` for each command to get more information about it. For example:

```bash
silverfin import-reconciliation --help
```

### Authorize the CLI

The first time your are going to work with the CLI, you will need to authorize it's access. This can be done using the following command:

```bash
silverfin authorize
```

This will open a new tab in your browser, where you would need to login in to Silverfin. Once you have authorized the use of the API, you will need to provide the authorization code you get to the CLI.

To publish Solid templates, you can authorize with a token that can only publish Solid templates:

```bash
silverfin authorize --solid
```

This requests only the `solid:publish` scope. First add `solid:publish` to the scopes of your API application in Silverfin, or the authorization fails with `invalid_scope`. The CLI stores this token next to the firm's current token, so Liquid commands keep using the current token. `silverfin config --refresh-token` renews both tokens. A firm can have only the `--solid` token, if you never run `silverfin authorize` without `--solid` for it.

### Set up a default firm

If you are going to work with a single firm, you can set it up as the default firm for the CLI. This will save you from having to provide the firm id every time you run a command.

```bash
silverfin config --set-firm <firm_id>
```

### Import a reconciliation

Most likely, you have worked already on the Silverfin platform and you already have an existing set of templates. You can import them to your local repository using the following command:

```bash
silverfin import-reconciliation --handle <handle>
```

The previous command also supports the flag `--all` to import all the reconciliations of a firm at once.

```bash
silverfin import-reconciliation --all
```

> Note that the CLI will overwrite any existing template with the same handle.

### Update a reconciliation

Once you have made updates to your reconciliation, you can update it using the following command:

```bash
silverfin update-reconciliation --handle <handle>
```

The previous command also supports the flag `--all` to update all the reconciliations of a firm at once.

```bash
silverfin update-reconciliation --all
```

> Note that the entire code of the template in Silverfin will be replaced with the one in your local repository.

### Shared Parts

You can import and update Shared Parts using similar commands as for Reconciliations.

```bash
silverfin import-shared-part --shared-part <handle>
silverfin update-shared-part --shared-part <handle>
```

### Adding a shared part to a template

When you `include` a shared part in one of your templates, for example a reconciliation text, you need to add it to create their link. You can add a shared part to a reconciliation text using the following command:

```bash
silverfin add-shared-part --handle <handle> --shared-part <handle>
```

You can also remove it using the following command if it's no longer needed:

```bash
silverfin remove-shared-part --handle <handle> --shared-part <handle>
```

It is important to not interact directly with `config.json` to do so, and only add or remove shared parts using the CLI. The CLI won't be able to identify those changes manually done to config files, so the relationship between them won't be updated in the Platform as desired.

### Run Liquid Tests

You can run the Liquid Tests of a reconciliation using the following command:

```bash
silverfin run-test --handle <handle>
```

### Updating the CLI

Whenever a new version of the CLI is available, you should see a message in your terminal informing it, so you can keep it always up to date. To update the CLI to the latest version, you can run the following command:

```bash
silverfin update
```

### Development mode

The `development-mode` will watch for changes in your local repository and automatically update the template in Silverfin. This is very useful when you are working on a template and you want to see the changes in Silverfin without having to run the `run-test` or `update` command every time.

**It is important to know that you need to manually terminate this process (ctrl + c) when you no longer need it.**

There are two different ways to use the `development-mode`:

- Using the `--handle` flag to specify the reconciliation you want to work on. This will run a new liquid test every time you save a related file of this reconciliation (liquid or yaml), including shared parts used by this reconciliation. (equivalent to use: `silverfin run-test --handle <handle>`)

```bash
silverfin development-mode --handle <handle>
```

- Using the `--update-templates` flag. This will listen for changes in liquid files. Every time a change is saved to a liquid file of a reconciliation or shared part, it will be updated in Silverfin. **Note that this will not run any liquid test, and it will replace the liquid code of your template in Silverfin.** (equivalent to use: `silverfin update-reconciliation --handle <handle>` or `silverfin update-shared-part --shared-part <name>`)

```bash
silverfin development-mode --update-templates
```

### Copy company data (Data Copier)

The `company-data-copier` command triggers the platform's Data Copier to copy a source company's data into a brand-new company in a destination (development) firm. This lets you reproduce a client's situation in a dev firm to debug templates against realistic data, without ever touching the production firm.

It copies **data only** — account values (including adjustments), text properties, people/company drop and configuration. It does **not** copy template code: a template is only populated if it already exists in the destination firm.

```bash
silverfin company-data-copier --source-company-id <company_id> --source-ledger-ids <period_id_1> <period_id_2> --firm <destination_firm_id>
```

- `--source-company-id` / `-c`: the company id to copy data from (in the source firm).
- `--source-ledger-ids` / `-l`: one or more period ids to copy, space-separated. You can find each id in the source company URL between `ledgers/` and `/workflows`.
- `--firm` / `-f`: the destination firm whose token authenticates the request and where the copied company will be created (defaults to your configured default firm).

**This is fire-and-forget.** The command only *requests* the copy: the platform returns `202 enqueued` immediately and the copy then runs asynchronously in a background job. The command does **not** wait for it, and there is **no way to poll the status**. After a few minutes, check the destination firm:

- A new company named like `Company_<source-id>_<hex>` (e.g. `Company_42_a3f1b9d4`) means the copy succeeded.
- A company whose name ends in `_FAILED` (e.g. `Company_42_a3f1b9d4_FAILED`) means the background copy failed. The job does not retry — delete the `_FAILED` company and run the command again.

#### Prerequisites and gotchas

The backend rejects or silently skips several situations. To avoid confusion:

- **The destination firm must be a demo firm.** Trial, customer, junk and churn firms are rejected (`422`).
- **The source firm must differ from the destination firm** (`422`).
- **All `--source-ledger-ids` must belong to `--source-company-id`** (`422`).
- **Templates must already exist in the destination firm.** Reconciliation texts are matched by `handle` and account detail templates by their Dutch name (`name_nl`). If a template's handle / ADT Dutch name does not already exist in the destination firm, its data is **silently skipped** — no error. So the template you want to debug must already be present in the destination firm before you run the copier.
- **You must have the right to run it:** either a Silverfin support user, or a firm admin in the source firm.
- **One copy per destination firm at a time.** The backend holds a mutex (5-minute TTL) per destination firm. If you fire the command again at the same destination firm while a copy is still in flight, the second request **silently does nothing** (no new company, no `_FAILED`). Don't run it repeatedly — wait and check the destination firm.

> **Note:** the Data Copier is deployed to specific environments. Point the CLI at the right host first with `silverfin config --set-host <url>` (or the `SF_HOST` env var).

### Statistics

The `stats` command generates an overview of the templates and Liquid Tests in your repository, prints it to the terminal and appends a row to a CSV file inside `/stats`. The `--since` flag is mandatory and must use the `YYYY-MM-DD` format; it determines the period used to count created and updated YAML files (based on your git history).

```bash
silverfin stats --since 2024-01-01
```

This writes to `./stats/overview.csv` and covers every template in the repository, Shared Parts included.

A template counts once towards the YAML columns no matter how many Liquid Test files sit in its `tests` folder: `templates with yaml tests` counts the templates holding at least one non-empty test file, `unit tests` adds up every unit test found, and `templates with at least two tests` uses each template's combined total across its test files.

To report per workflow instead, use `--workflow`. See [Workflows](#workflows) for the expected file format.

```bash
# A single workflow, from ./workflows/<handle>.json
silverfin stats --since 2024-01-01 --workflow <handle>

# Every workflow stored in ./workflows
silverfin stats --since 2024-01-01 --workflow
```

Each workflow gets its own file, `./stats/<handle>_stats.csv`. When a handle is passed explicitly and it cannot be found or read, the command reports the problem and stops. When every workflow is included, a faulty workflow file is skipped with a warning and the remaining ones are still processed, followed by a summary of what was skipped.

Workflow totals and repository totals count different things, so do not compare them directly:

- The repository overview counts every non-empty template it finds, Shared Parts included.
- A workflow overview counts the templates its workflow file lists, excluding Shared Parts. A listed template which is not stored in the repository is left out of the totals and named in a warning, so the numbers only ever describe templates you actually have.

## Exit codes

Scripts and CI can judge a run by its exit code:

- `0`: the command succeeded.
- `1`: the command failed, or at least one template in an `--all` run failed or was skipped. The output, and the summary at the end of an `--all` run, names each one. A server or network error (`5xx`, `429`, no response) also exits `1`, with a hint to retry.
- `2`: the firm's stored credential was rejected and could not be renewed. Run `silverfin authorize` for that firm; retrying will not help.

## Contributing

If you find any bug or you have any suggestion, please feel free to open an issue in this repository.

See [`tests/TESTS.md`](tests/TESTS.md) for the full test catalogue, fixture guide, and instructions on how to run the test suite.
