#!/usr/bin/env node

const toolkit = require("../index");
const liquidTestGenerator = require("../lib/liquidTestGenerator");
const liquidTestRunner = require("../lib/liquidTestRunner");
const { ExportFileInstanceGenerator } = require("../lib/exportFileInstanceGenerator");
const { LiquidSamplerRunner } = require("../lib/liquidSamplerRunner");
const stats = require("../lib/cli/stats");
const { Command, Option } = require("commander");
const pkg = require("../package.json");
const { CliUpdater } = require("../lib/cli/cliUpdater");
const cliUtils = require("../lib/cli/utils");
const program = new Command();
const devMode = require("../lib/cli/devMode");
const { firmCredentials } = require("../lib/api/firmCredentials");
const SF = require("../lib/api/sfApi");
const path = require("path");
const { consola } = require("consola");
const { runCommandChecks } = require("../lib/cli/utils");
const { CwdValidator } = require("../lib/cli/cwdValidator");
const { AutoCompletions } = require("../lib/cli/autoCompletions");
const fsUtils = require("../lib/utils/fsUtils");
const textPropertyUtils = require("../lib/utils/textPropertyUtils");
const liquidTestUtils = require("../lib/utils/liquidTestUtils");

const firmIdDefault = cliUtils.loadDefaultFirmId();
cliUtils.handleUncaughtErrors();

// Name & Version
program.name("silverfin");
pkg.version ? program.version(pkg.version) : undefined;
// Verbose Option
program.option("-v, --verbose", "Verbose output");
program.on("option:verbose", () => {
  consola.level = "debug"; // default: "info"
});

// READ reconciliations
program
  .command("import-reconciliation")
  .description("Import reconciliation templates")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-h, --handle <handle>", "Import a specific firm reconciliation by handle")
  .option("-i, --id <id>", "Import a specific reconciliation by id")
  .option("-a, --all", "Import all reconciliations")
  .option("-e, --existing", "Import all reconciliations (already stored in the repository)")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action(async (options) => {
    const settings = runCommandChecks(["handle", "id", "all", "existing"], options, firmIdDefault);

    if (options.handle) {
      toolkit.fetchReconciliationByHandle(settings.type, settings.envId, options.handle);
    } else if (options.id) {
      toolkit.fetchReconciliationById(settings.type, settings.envId, options.id);
    } else if (options.all) {
      toolkit.fetchAllReconciliations(settings.type, settings.envId);
    } else if (options.existing) {
      toolkit.fetchExistingReconciliations(settings.type, settings.envId);
    }
  });

// UPDATE reconciliation
program
  .command("update-reconciliation")
  .description("Update an existing reconciliation template")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-h, --handle <handle>", "Specify the reconcilation to be used")
  .option("-i, --id <reconciliation-id>", "Specify the firm reconciliation ID to be used")
  .option("-a, --all", "Update all reconciliations")
  .option('-m, --message "<message>"', "Add a message to Silverfin's changelog (optional) | Make sure to always enclose the message in double quotes", undefined)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["handle", "id", "all"],
      options,
      firmIdDefault,
      true // Message required
    );

    if (options.handle) {
      toolkit.publishReconciliationByHandle(settings.type, settings.envId, options.handle, options.message);
    } else if (options.id) {
      toolkit.publishReconciliationById(settings.type, settings.envId, options.id, options.message);
    } else if (options.all) {
      toolkit.publishAllReconciliations(settings.type, settings.envId, options.message);
    }
  });

// CREATE reconciliation
program
  .command("create-reconciliation")
  .description("Create a new reconciliation text")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-h, --handle <handle>", "Specify the handle of the reconciliation text to be created")
  .option("-a, --all", "Try to create all the reconciliation texts stored in the repository")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["handle", "all"],
      options,
      firmIdDefault,
      false, // Message required
      true // Confirmation check skipped
    );

    if (options.handle) {
      toolkit.newReconciliation(settings.type, settings.envId, options.handle);
    } else if (options.all) {
      toolkit.newAllReconciliations(settings.type, settings.envId);
    }
  });

// READ export file
program
  .command("import-export-file")
  .description("Import export file templates")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Import a specific export file by name | Make sure to always enclose the name in double quotes")
  .option("-i, --id <id>", "Import a specific export file by id")
  .option("-a, --all", "Import all existing export files")
  .option("-e, --existing", "Import all export files (already stored in the repository)")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["name", "id", "all", "existing"], options, firmIdDefault);

    if (options.name) {
      toolkit.fetchExportFileByName(settings.type, settings.envId, options.name);
    } else if (options.id) {
      toolkit.fetchExportFileById(settings.type, settings.envId, options.id);
    } else if (options.all) {
      toolkit.fetchAllExportFiles(settings.type, settings.envId);
    } else if (options.existing) {
      toolkit.fetchExistingExportFiles(settings.type, settings.envId);
    }
  });

// UPDATE export file
program
  .command("update-export-file")
  .description("Update an existing export file template")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Specify the export file to be used | Make sure to always enclose the name in double quotes")
  .option("-i, --id <export-file-id>", "Specify the export file ID to be used")
  .option("-a, --all", "Update all export files")
  .option('-m, --message "<message>"', "Add a message to Silverfin's changelog (optional) | Make sure to always enclose the message in double quotes", undefined)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["name", "id", "all"],
      options,
      firmIdDefault,
      true // Message required
    );

    if (options.name) {
      toolkit.publishExportFileByName(settings.type, settings.envId, options.name, options.message);
    } else if (options.id) {
      toolkit.publishExportFileById(settings.type, settings.envId, options.id, options.message);
    } else if (options.all) {
      toolkit.publishAllExportFiles(settings.type, settings.envId, options.message);
    }
  });

// CREATE export file
program
  .command("create-export-file")
  .description("Create a new export file template")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Specify the name of the export file to be created | Make sure to always enclose the name in double quotes")
  .option("-a, --all", "Try to create all export files stored in the repository")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["name", "all"],
      options,
      firmIdDefault,
      false, // Message required
      true // Confirmation check skipped
    );
    if (options.name) {
      toolkit.newExportFile(settings.type, settings.envId, options.name);
    } else if (options.all) {
      toolkit.newAllExportFiles(settings.type, settings.envId);
    }
  });

// READ account template
program
  .command("import-account-template")
  .description("Import account templates")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Import a specific account template by name | Make sure to always enclose the name in double quotes")
  .option("-i, --id <id>", "Import a specific account template by id")
  .option("-a, --all", "Import all existing account templates")
  .option("-e, --existing", "Import all account templates (already stored in the repository)")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["name", "id", "all", "existing"], options, firmIdDefault);

    if (options.name) {
      toolkit.fetchAccountTemplateByName(settings.type, settings.envId, options.name);
    } else if (options.id) {
      toolkit.fetchAccountTemplateById(settings.type, settings.envId, options.id);
    } else if (options.all) {
      toolkit.fetchAllAccountTemplates(settings.type, settings.envId);
    } else if (options.existing) {
      toolkit.fetchExistingAccountTemplates(settings.type, settings.envId);
    }
  });

// UPDATE account template
program
  .command("update-account-template")
  .description("Update an existing account template")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Specify the account template to be used | Make sure to always enclose the name in double quotes")
  .option("-i, --id <account-template-id>", "Specify the account template ID to be used")
  .option("-a, --all", "Update all account templates")
  .option('-m, --message "<message>"', "Add a message to Silverfin's changelog (optional) | Make sure to always enclose the message in double quotes", undefined)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["name", "id", "all"],
      options,
      firmIdDefault,
      true // Message required
    );

    if (options.name) {
      toolkit.publishAccountTemplateByName(settings.type, settings.envId, options.name, options.message);
    } else if (options.id) {
      toolkit.publishAccountTemplateById(settings.type, settings.envId, options.id, options.message);
    } else if (options.all) {
      toolkit.publishAllAccountTemplates(settings.type, settings.envId, options.message);
    }
  });

// CREATE account template
program
  .command("create-account-template")
  .description("Create a new account template")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Specify the name of the account template to be created | Make sure to always enclose the name in double quotes")
  .option("-a, --all", "Try to create all account templates stored in the repository")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["name", "all"],
      options,
      firmIdDefault,
      false, // Message required
      true // Confirmation check skipped
    );

    if (options.name) {
      toolkit.newAccountTemplate(settings.type, settings.envId, options.name);
    } else if (options.all) {
      toolkit.newAllAccountTemplates(settings.type, settings.envId);
    }
  });

// READ shared part
program
  .command("import-shared-part")
  .description("Import an existing shared part")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-s, --shared-part <name>", "Import a specific shared part")
  .option("-i, --id <id>", "Import a specific shared part by id")
  .option("-a, --all", "Import all shared parts")
  .option("-e, --existing", "Import all shared parts (already stored in the repository)")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action(async (options) => {
    const settings = runCommandChecks(["sharedPart", "id", "all", "existing"], options, firmIdDefault);

    if (options.sharedPart) {
      await toolkit.fetchSharedPartByName(settings.type, settings.envId, options.sharedPart);
    } else if (options.id) {
      await toolkit.fetchSharedPartById(settings.type, settings.envId, options.id);
    } else if (options.all) {
      await toolkit.fetchAllSharedParts(settings.type, settings.envId);
    } else if (options.existing) {
      toolkit.fetchExistingSharedParts(settings.type, settings.envId);
    }
  });

// UPDATE shared part
program
  .command("update-shared-part")
  .description("Update an existing shared part")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-s, --shared-part <name>", "Specify the shared part to be used")
  .option("-i, --id <shared-part-id>", "Specify the shared part ID to be used")
  .option("-a, --all", "Update all shared parts")
  .option('-m, --message "<message>"', "Add a message to Silverfin's changelog (optional) | Make sure to always enclose the message in double quotes", undefined)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["sharedPart", "id", "all"],
      options,
      firmIdDefault,
      true // Message required
    );

    if (options.sharedPart) {
      toolkit.publishSharedPartByName(settings.type, settings.envId, options.sharedPart, options.message);
    } else if (options.id) {
      toolkit.publishSharedPartById(settings.type, settings.envId, options.id, options.message);
    } else if (options.all) {
      toolkit.publishAllSharedParts(settings.type, settings.envId, options.message);
    }
  });

// CREATE shared part
program
  .command("create-shared-part")
  .description("Create a new shared part")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-s, --shared-part <name>", "Specify the name of the shared part to be created")
  .option("-a, --all", "Try to create all the shared parts stored in the repository")
  .action((options) => {
    cliUtils.checkPartnerSupport(options);
    const settings = runCommandChecks(
      ["sharedPart", "all"],
      options,
      firmIdDefault,
      false, // Message required
      true // Confirmation check skipped
    );

    if (options.sharedPart) {
      toolkit.newSharedPart(settings.type, settings.envId, options.sharedPart);
    } else if (options.all) {
      toolkit.newAllSharedParts(settings.type, settings.envId);
    }
  });

// Add shared part to reconciliation
program
  .command("add-shared-part")
  .description("Add an existing shared part to an existing template")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-s, --shared-part <name>", `Specify the shared part to be added (used together with "--handle" or "--export-file")`)
  .option("-h, --handle <handle>", `Specify the reconciliation that needs to be updated (used together with "--shared-part")`)
  .option("-e, --export-file <name>", `Specify the export file that needs to be updated (used together with "--shared-part")`)
  .option("-at, --account-template <name>", `Specify the account template that needs to be updated (used together with "--shared-part")`)
  .option("-a, --all", "Add all shared parts to all templates (based on the config file of shared parts and the handles assigned there to each template)")
  .option("-f, --force", `Force adding shared parts to all templates, even if they already have it. It can only be used together with "--all" (optional)`, false)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["sharedPart", "all"], options, firmIdDefault);

    if (options.sharedPart) {
      cliUtils.checkUniqueOption(["handle", "exportFile", "accountTemplate"], options);
    } else {
      cliUtils.checkUniqueOption(["handle", "exportFile", "accountTemplate", "all"], options);
    }
    if (options.handle) {
      toolkit.addSharedPart(settings.type, settings.envId, options.sharedPart, options.handle, "reconciliationText");
    } else if (options.exportFile) {
      toolkit.addSharedPart(settings.type, settings.envId, options.sharedPart, options.exportFile, "exportFile");
    } else if (options.accountTemplate) {
      toolkit.addSharedPart(settings.type, settings.envId, options.sharedPart, options.accountTemplate, "accountTemplate");
    } else if (options.all) {
      toolkit.addAllSharedParts(settings.type, settings.envId, options.force);
    }
  });

// Remove shared part to reconciliation
program
  .command("remove-shared-part")
  .description("Remove an existing shared part from an existing template")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .requiredOption("-s, --shared-part <name>", `Specify the shared part to be removed (mandatory, used together with "--handle" or "--export-file")`)
  .option("-h, --handle <handle>", `Specify the reconciliation that needs to be updated (used together with "--shared-part")`)
  .option("-e, --export-file <name>", `Specify the export file that needs to be updated (used together with "--shared-part")`)
  .option("-at, --account-template <name>", `Specify the account template that needs to be updated (used together with "--shared-part")`)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["handle", "exportFile", "accountTemplate"], options, firmIdDefault);

    if (options.handle) {
      toolkit.removeSharedPart(settings.type, settings.envId, options.sharedPart, options.handle, "reconciliationText");
    } else if (options.exportFile) {
      toolkit.removeSharedPart(settings.type, settings.envId, options.sharedPart, options.exportFile, "exportFile");
    } else if (options.accountTemplate) {
      toolkit.removeSharedPart(settings.type, settings.envId, options.sharedPart, options.accountTemplate, "accountTemplate");
    }
  });

// CREATE all templates
program
  .command("create-all-templates")
  .description("Create all templates at once")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    cliUtils.checkNumericIdFormat(options.firm, "firm id");

    const settings = cliUtils.getCommandSettings(options);
    if (settings.type == "firm") {
      cliUtils.checkDefaultFirm(options.firm, firmIdDefault);
    }

    // Ask for a confirmation if the user has not confirmed with --yes
    if (!options.yes) {
      cliUtils.promptConfirmation();
    }

    toolkit.newAllReconciliations(settings.type, settings.envId);
    toolkit.newAllExportFiles(settings.type, settings.envId);
    toolkit.newAllAccountTemplates(settings.type, settings.envId);
    toolkit.newAllSharedParts(settings.type, settings.envId);
  });

// UPDATE all templates
program
  .command("update-all-templates")
  .description("Update all templates at once (reconciliations, export files, account templates and shared parts)")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option('-m, --message "<message>"', "Add a message to Silverfin's changelog (optional) | Make sure to always enclose the message in double quotes", undefined)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    cliUtils.checkNumericIdFormat(options.firm, "firm id");

    const settings = cliUtils.getCommandSettings(options);
    if (settings.type == "firm") {
      cliUtils.checkDefaultFirm(options.firm, firmIdDefault);
    }

    // Ask for a confirmation if the user has not confirmed with --yes
    if (!options.yes) {
      cliUtils.promptConfirmation();
    }

    toolkit.publishAllReconciliations(settings.type, settings.envId, options.message);
    toolkit.publishAllExportFiles(settings.type, settings.envId, options.message);
    toolkit.publishAllAccountTemplates(settings.type, settings.envId, options.message);
    toolkit.publishAllSharedParts(settings.type, settings.envId, options.message);
  });

// Run Liquid Test
program
  .command("run-test")
  .description("Run Liquid Tests for a reconciliation template from a YAML file")
  .requiredOption("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-h, --handle <handle...>", "Specify one or more reconciliations to be used (mandatory)")
  .option("-at, --account-template <name...>", "Specify one or more account templates to be used (mandatory)")
  .option("-t, --test <test-name>", "Specify the name of the test to be run (optional)", "")
  .option("--html-input", "Get a static html of the input-view of the template generated with the Liquid Test data (optional)", false)
  .option("--html-preview", "Get a static html of the export-view of the template generated with the Liquid Test data (optional)", false)
  .option("--preview-only", "Skip the checking of the results of the Liquid Test in case you only want to generate a preview template (optional)", false)
  .option("--status", "Only return the status of the test runs as PASSED/FAILED (optional)", false)
  .option("-p, --pattern <pattern>", "Run all tests that match this pattern (optional)", "")

  .action(async (options) => {
    cliUtils.checkNumericIdFormat(options.firm, "firm id");

    if (!options.handle && !options.accountTemplate) {
      consola.error("You need to specify either a reconciliation handle or an account template");
      process.exit(1);
    }

    if (options.test && options.pattern) {
      consola.error("You cannot use both --test and --pattern options at the same time");
      process.exit(1);
    }

    const templateType = options.handle ? "reconciliationText" : "accountTemplate";
    const templateName = options.handle ? options.handle : options.accountTemplate;

    if (!templateName || templateName.length === 0) {
      consola.error("You need to provide at least one handle or account template name");
      process.exit(1);
    }

    // Block multiple handles/templates without --status
    if (templateName.length > 1 && !options.status) {
      consola.error("Multiple handles/templates are only allowed when used with the --status flag");
      process.exit(1);
    }

    if (options.status) {
      // Status mode: allow multiple, pass array of template names
      await liquidTestRunner.runTestsStatusOnly(options.firm, templateType, templateName, options.test, options.pattern);
      return;
    }

    // Non-status mode: always run a single template, pass string handle/name
    const singleTemplateName = templateName[0];

    if (options.previewOnly && !options.htmlInput && !options.htmlPreview) {
      consola.info(`When using "--preview-only" you need to specify at least one of the following options: "--html-input", "--html-preview"`);
      process.exit(1);
    }

    await liquidTestRunner.runTestsWithOutput(
      options.firm,
      templateType,
      singleTemplateName,
      options.test,
      options.previewOnly,
      options.htmlInput,
      options.htmlPreview,
      options.pattern
    );
  });

// Run Liquid Sampler
program
  .command("run-sampler", { hidden: true})
  .description("Run Liquid Sampler for partner templates (reconciliation texts, account detail templates, and/or shared parts)")
  .option("-p, --partner <partner-id>", "Specify the partner to be used (required unless --from-zip is used)")
  .option("-h, --handle <handles...>", "Specify reconciliation text handle(s) - can specify multiple")
  .option("-at, --account-template <names...>", "Specify account detail template name(s) - can specify multiple")
  .option("-s, --shared-part <names...>", "Specify shared part name(s) - can specify multiple")
  .option("--firm-ids <firm-ids...>", "Specify firm ID(s) to run the sampler against - can specify multiple (optional)")
  .addOption(
    new Option("--id <sampler-id>", "Specify an existing sampler ID to fetch results for (optional)").conflicts([
      "handle",
      "accountTemplate",
      "sharedPart",
      "firmIds",
      "fromZip",
    ])
  )
  .addOption(
    new Option("--from-zip <path>", "Build the compact diff from an already-downloaded results.zip - no sampler run, no network call").conflicts([
      "handle",
      "accountTemplate",
      "sharedPart",
      "firmIds",
      "id",
    ])
  )
  .option("--no-open", "Do not download/open the report locally; only print its URL (default in CI)")
  .option("--compact", "Download the result and print a compact diff (named_results/results, dependencies, vanished renders, visual-only changes) grouped by template - review-friendly and safe in CI")
  .option(
    "--add-diffs-folder",
    "With --from-zip: add a diffs/ folder to the zip containing before/after pairs for the entries the compact diff flagged (data/scope/vanished-output/visual-only changes) whose renders actually differ, instead of every sampled entry"
  )
  .option(
    "--extract-flagged-only <dir>",
    "With --from-zip: write the flagged entries' before/after view.html into <dir> (which must not exist yet, or be empty) as loose files - the same selection --add-diffs-folder embeds in the zip, for a consumer that wants only those without unpacking a ~150 MB archive"
  )
  .option("--keep-extracted <dir>", "With --compact or --from-zip: keep the extracted results in <dir> (which must not exist yet, or be empty) instead of deleting them, so the file paths the diff cites can still be opened afterwards")
  .option("--json <path>", "With --compact or --from-zip: also write the compact diff's underlying data to <path> as JSON, so a tool can read it directly instead of parsing the rendered markdown")
  .action(async (options) => {
    cliUtils.checkNumericIdFormat(options.partner, "partner id");
    // --firm-ids is variadic, so each id is checked in turn rather than the list as a whole
    (options.firmIds || []).forEach((firmId) => cliUtils.checkNumericIdFormat(firmId, "firm id"));

    // Commander sets options.open = false when --no-open is passed.
    // In CI, never open regardless of the flag.
    const runnerOptions = {
      openReport: options.open && !process.env.CI,
      compact: options.compact || false,
      keepExtracted: options.keepExtracted,
      jsonOut: options.json,
    };

    cliUtils.checkSamplerOptions(options);

    // A local zip needs no partner API access at all - it's pure offline
    // re-analysis of a result someone already has on disk.
    if (options.fromZip) {
      const runner = new LiquidSamplerRunner(options.partner, runnerOptions);
      await runner.printCompactDiffFromZip(options.fromZip);
      // Stop after a failed step, as a hard exit used to (process.exit would cut off the diff's output)
      if (options.addDiffsFolder && runner.addDiffsFolderToZip(options.fromZip) === false) return;
      if (options.extractFlaggedOnly) {
        runner.extractFlaggedOnly(options.fromZip, options.extractFlaggedOnly);
      }
      return;
    }

    // Checked before the branch below, so that an empty --id is reported as the invalid id it is
    // rather than falling through to the "specify at least one template" message
    cliUtils.checkNumericIdFormat(options.id, "sampler id");

    // If an existing sampler ID is provided, fetch and display results
    if (options.id) {
      await new LiquidSamplerRunner(options.partner, runnerOptions).checkStatus(options.id);
      return;
    }

    // Validate: at least one template specified
    const handles = options.handle || [];
    const accountTemplates = options.accountTemplate || [];
    const sharedParts = options.sharedPart || [];

    if (handles.length === 0 && accountTemplates.length === 0 && sharedParts.length === 0) {
      consola.error("You need to specify at least one template using -h, -at, or -s");
      process.exit(1);
    }

    const templateHandles = {
      reconciliationTexts: handles,
      accountTemplates: accountTemplates,
      sharedParts: sharedParts,
    };

    const firmIds = options.firmIds || [];

    await new LiquidSamplerRunner(options.partner, runnerOptions).run(templateHandles, firmIds);
  });

// Create Liquid Test
program
  .command("create-test")
  .description("Create Liquid Test (YAML file) from an existing reconciliation in a company file")
  .requiredOption("-u, --url <url>", "Specify the url to be used (mandatory)")
  .option("--unreconciled", "By default, the reconciled status will be set as true. Add this option to set it as false (optional)")
  .option("-t, --test <test-name>", "Establish the name of the test. It should have no white-spaces (e.g. test_name)(optional)")
  .action((options) => {
    const reconciledStatus = options.unreconciled ? false : true;
    const testName = options.test ? options.test : "test_name";
    liquidTestGenerator.testGenerator(options.url, testName, reconciledStatus);
  });

// Update Text Properties from Liquid Test data
program
  .command("update-text-properties")
  .description(
    "Upload custom text properties from a Liquid Test YAML file to a company file. Pushes custom data at the company, period, reconciliation and account levels for every entry referenced in the test scenario (not only the reconciliation in the URL). The URL identifies the target firm/company."
  )
  .requiredOption("-u, --url <url>", "Specify the full Silverfin URL of the reconciliation in the company file (mandatory)")
  .requiredOption("-t, --test <test-name>", "Specify the name of the test to use as data source (mandatory)")
  .option("-h, --handle <handle>", "Specify the reconciliation handle to narrow down the YAML file search (optional)")
  .option("--file <file-name>", "Specify the exact YAML file name (inside the template's tests/ folder) to read the test from, instead of the test file referenced by the template's config.json (optional)")
  .option("--dry-run", "Only transform and display the properties without uploading (optional)", false)
  .option("-y, --yes", "Skip the confirmation prompt before uploading (optional)", false)
  .action(async (options) => {
    // Parse URL to extract IDs
    const urlData = liquidTestUtils.extractURL(options.url);
    const { firmId, companyId } = urlData;
    if (!firmId || !companyId) {
      consola.error("Could not determine the firm and company from the URL. Double-check the Silverfin URL and try again.");
      process.exitCode = 1;
      return;
    }

    // Find the test data in the YAML files
    const testData = textPropertyUtils.findTestData(options.test, options.handle, options.file);
    consola.info(`Found test "${options.test}" in ${testData.handle}/tests/${testData.file}`);

    // Collect all updates to perform
    const updates = [];

    // Company-level custom
    if (testData.company?.custom) {
      const properties = textPropertyUtils.transformCustomToProperties(testData.company.custom);
      updates.push({ level: "company", properties, apply: () => SF.updateCompanyCustom(firmId, companyId, properties) });
    }

    // Fetch all periods once (paginated) if needed for resolving period dates
    let periodsArray = null;

    for (const [periodKey, periodEntry] of Object.entries(testData.periods)) {
      // Resolve period date to period ID
      if (!periodsArray) {
        try {
          periodsArray = await SF.getAllPeriods(firmId, companyId);
        } catch (error) {
          consola.error(`Could not fetch periods: ${error.message}`);
          process.exitCode = 1;
          break;
        }
      }
      const { period, error: periodError } = textPropertyUtils.findPeriodByKey(periodsArray, periodKey);
      if (!period) {
        // Skipping still seeds the rest of the scenario, but the partial seed must
        // be detectable: flag it as a failure, consistent with the
        // reconciliation/account not-found paths.
        consola.error(`${periodError} — skipping (marked as failure)`);
        process.exitCode = 1;
        continue;
      }
      const targetPeriodId = period.id;

      // Period-level custom
      if (periodEntry.custom) {
        const properties = textPropertyUtils.transformCustomToProperties(periodEntry.custom);
        updates.push({ level: `period [${periodKey}]`, properties, apply: () => SF.updatePeriodCustom(firmId, companyId, targetPeriodId, properties) });
      }

      // Reconciliation-level custom
      for (const [reconHandle, customData] of Object.entries(periodEntry.reconciliations)) {
        const properties = textPropertyUtils.transformCustomToProperties(customData);
        updates.push({
          level: `reconciliation [${reconHandle}] in ${periodKey}`,
          properties,
          apply: async () => {
            const recon = await SF.findReconciliationInWorkflows(firmId, reconHandle, companyId, targetPeriodId);
            if (!recon) {
              consola.error(`Reconciliation "${reconHandle}" not found in any workflow for period ${periodKey}`);
              return null;
            }
            return SF.updateReconciliationCustom(firmId, companyId, targetPeriodId, recon.id, properties);
          },
        });
      }

      // Account-level custom
      for (const [accountNumber, customData] of Object.entries(periodEntry.accounts)) {
        const properties = textPropertyUtils.transformCustomToProperties(customData);
        updates.push({
          level: `account [${accountNumber}] in ${periodKey}`,
          properties,
          apply: async () => {
            const account = await SF.findAccountByNumber(firmId, companyId, targetPeriodId, accountNumber);
            const accountId = account?.account?.id;
            if (!accountId) {
              consola.error(`Account "${accountNumber}" could not be resolved for period ${periodKey}`);
              return null;
            }
            return SF.updateAccountCustom(firmId, companyId, targetPeriodId, accountId, properties);
          },
        });
      }
    }

    if (updates.length === 0) {
      consola.warn("No custom properties found in this test");
      return;
    }

    consola.info(`Found ${updates.length} custom update(s) to apply`);

    if (options.dryRun) {
      for (const update of updates) {
        consola.info(`[dry-run] ${update.level}: ${update.properties.length} properties`);
        consola.log(JSON.stringify(update.properties, null, 2));
      }
      return;
    }

    // Summarise what will be written and where, then confirm (unless --yes)
    const firmName = firmCredentials.getFirmName(firmId);
    consola.warn(`About to write custom data to company ${companyId} on firm ${firmName ? `${firmName} (${firmId})` : firmId}:`);
    for (const update of updates) {
      consola.warn(`  • ${update.level}: ${update.properties.length} properties`);
    }
    if (!options.yes) {
      cliUtils.promptConfirmation();
    }

    // Apply all updates
    let hadFailures = false;
    for (const update of updates) {
      consola.start(`Updating ${update.level} (${update.properties.length} properties)...`);
      // A throw (network error, unexpected lookup failure) must count as a
      // per-item failure, not abort the batch mid-way with no summary.
      let response;
      try {
        response = await update.apply();
      } catch (error) {
        hadFailures = true;
        consola.error(`${update.level}: failed (${error.message})`);
        continue;
      }
      if (!response) {
        hadFailures = true;
        continue;
      }
      // Handle both single response (reconciliation) and array of responses (company/period/account)
      const responses = Array.isArray(response) ? response : [response];
      const failed = responses.filter((r) => !r || r.status < 200 || r.status >= 300);
      if (failed.length === 0) {
        consola.success(`${update.level}: updated`);
      } else {
        hadFailures = true;
        consola.error(`${update.level}: ${failed.length}/${responses.length} failed`);
      }
    }
    if (hadFailures) {
      process.exitCode = 1;
    }
  });

// Check Liquid Test dependencies for a reconciliation template
program
  .command("check-dependencies")
  .description("List reconciliation templates whose Liquid Tests reference the given handle")
  .requiredOption("-h, --handle <handle>", "Specify the reconciliation handle to check dependencies for")
  .action((options) => {
    const dependentHandles = fsUtils.checkLiquidTestDependencies(options.handle);
    if (dependentHandles.length === 0) {
      consola.info(`No other reconciliation templates reference "${options.handle}" in their Liquid Test data.`);
    } else {
      consola.info(`Templates that reference "${options.handle}" in their Liquid Test data:`);
      dependentHandles.forEach((handle) => consola.log(`  - ${handle}`));
    }
  });

// Authorize APP
program
  .command("authorize")
  .description("Authorize the CLI by entering your Silverfin API credentials")
  .option("--solid", "Request only the solid:publish scope, to publish Solid templates", false)
  .action(async (options) => {
    // False means the firm id typed was refused before anything was stored, which is a failed run
    const authorized = await SF.authorizeFirm(firmIdDefault, { solid: options.solid });
    if (authorized === false) {
      process.exit(1);
    }
  });

// Authorize PARTNER
program
  .command("authorize-partner")
  .description("Authorize a Silverfin partner environment by entering the API key and partner information")
  .requiredOption("-i, --partner-id <partner-id>", "Specify the partner environment id to be added")
  .requiredOption("-k, --api-key <api-key>", "Specify the api key of the partner environment to be added")
  .option("-n, --partner-name <partner-name>", "Specify the partner environment name to be added")
  .action((options) => {
    cliUtils.checkNumericIdFormat(options.partnerId, "partner id");

    const stored = firmCredentials.storePartnerApiKey(options.partnerId, options.apiKey, options.partnerName);

    if (stored) {
      consola.success("Partner API key succesfully stored");
    }
  });

// Repositories Statistics
program
  .command("stats")
  .description("Generate an overview with some statistics")
  .requiredOption("-s, --since <date>", "Specify the date which is going to be used to filter the data from (format: YYYY-MM-DD) (mandatory)")
  .option(
    "-w, --workflow [handle]",
    "Filter the statistics by workflow. Pass a handle (--workflow <handle>) to report on a single workflow, or use --workflow on its own to report on every workflow stored in the workflows folder (optional)"
  )
  .action(async (options) => {
    // Check if the since date is in the correct format
    cliUtils.checkDateFormat(options.since);
    // Commander gives three distinct values: undefined when the workflow flag is absent,
    // true when it is used without a value, and the text when a handle is given
    if (options.workflow === undefined) {
      await stats.generateOverview(options.since);
      return;
    }
    // The workflow flag was used on its own, so no handle is passed on and the statistics
    // cover every workflow stored in the workflows folder
    let workflowHandle;
    if (options.workflow !== true) {
      // A handle was typed. Surrounding spaces are a quoting accident, and a blank handle must
      // never be read as "no handle given", so it is checked before it reaches the statistics
      workflowHandle = options.workflow.trim();
      // The same command without a handle reports on every workflow stored, which is the
      // quickest way for the user to see which handles exist
      cliUtils.checkHandleFormat(workflowHandle, "workflow handle", `silverfin stats --since ${options.since} --workflow`);
    }
    const reported = await stats.generateWorkflowOverview(options.since, workflowHandle);
    // Not a single workflow could be reported on. This is the end of the run, so it is
    // where the command stops
    if (!reported) {
      process.exit(1);
    }
  });

// Set/Get FIRM ID
program
  .command("config")
  .description("Configuration options")
  .option("-s, --set-firm <firmId>", "Store a firm id to use it as default (setting a firm id will overwrite any existing data)")
  .option("-g, --get-firm", "Check if there is any firm id already stored")
  .option("-l, --list-all", "List all the firm IDs stored")
  .addOption(new Option("-n, --update-name [firmId]", "Update the name of the firm (fetched from Silverfin)").preset(firmIdDefault))
  .addOption(new Option("-r, --refresh-token [firmId]", "Get a new pair of credentials using the stored refresh token").preset(firmIdDefault))
  .addOption(new Option("--refresh-partner-token <partnerId>", "Get a new partner api key using the stored api key"))
  .addOption(new Option("--set-host <host>", "Set a custom host for the Silverfin API (e.g. https://live.getsilverfin.com)"))
  .addOption(new Option("--get-host", "Get the current host for the Silverfin API"))
  .addOption(new Option("--set-autocompletion", "Set TAB autocompletion for the CLI"))
  .action(async (options) => {
    cliUtils.checkUniqueOption(["setFirm", "getFirm", "listAll", "updateName", "refreshToken", "refreshPartnerToken", "setHost", "getHost", "setAutocompletion"], options);
    // The id options below are guarded on !== undefined rather than on truthiness, so an empty value
    // (an unset variable) is reported as an invalid id instead of being skipped with exit code 0
    if (options.setFirm !== undefined) {
      // Checked before it is stored, so a bad id cannot be written into the credentials file and
      // then be rejected by every command which reads it back
      cliUtils.checkNumericIdFormat(options.setFirm, "firm id");
      firmCredentials.setDefaultFirmId(options.setFirm);
      const currentDirectory = path.basename(process.cwd());
      consola.success(`${currentDirectory}: firm id set to ${options.setFirm}`);
    }
    if (options.getFirm) {
      const storedFirmId = firmCredentials.getDefaultFirmId();
      if (storedFirmId) {
        consola.info(`Firm id previously stored: ${storedFirmId}`);
      } else {
        consola.info("There is no firm id previously stored");
      }
    }
    if (options.listAll) {
      const firms = firmCredentials.listAuthorizedFirms() || [];
      if (firms) {
        consola.info("List of authorized firms");
        firms.forEach((element) => consola.log(`- ${element[0]}${element[1] ? ` (${element[1]})` : ""}`));
      }

      const partners = firmCredentials.listAuthorizedPartners();
      if (partners.length > 0) {
        consola.log("\n");
        consola.info("List of authorized partners");
        partners.forEach((element) => consola.log(`- ${element.id}${element.name ? ` (${element.name})` : ""}`));
      }
    }
    if (options.updateName !== undefined) {
      cliUtils.checkFirmIdGiven(options.updateName, "--update-name");
      cliUtils.checkNumericIdFormat(options.updateName, "firm id");
      cliUtils.checkDefaultFirm(options.updateName, firmIdDefault);
      toolkit.updateFirmName(options.updateName);
    }
    if (options.refreshToken !== undefined) {
      cliUtils.checkFirmIdGiven(options.refreshToken, "--refresh-token");
      cliUtils.checkNumericIdFormat(options.refreshToken, "firm id");
      cliUtils.checkDefaultFirm(options.refreshToken, firmIdDefault);
      const refreshedTokens = await SF.refreshFirmTokens(options.refreshToken);

      if (refreshedTokens) {
        consola.success(`Tokens refreshed for firm ID: ${options.refreshToken}`);
      }
    }
    if (options.refreshPartnerToken !== undefined) {
      cliUtils.checkNumericIdFormat(options.refreshPartnerToken, "partner id");
      const refreshedTokens = await SF.refreshPartnerToken(options.refreshPartnerToken);

      if (refreshedTokens) {
        consola.success(`Partner API key refreshed for partner ID: ${options.refreshPartnerToken}`);
      }
    }
    if (options.setHost) {
      firmCredentials.setHost(options.setHost);
      consola.success(`Host set to: ${options.setHost}`);
    }
    if (options.getHost) {
      const host = firmCredentials.getHost();
      consola.info(`Current host: ${host}`);
    }
    if (options.setAutocompletion) {
      AutoCompletions.set();
    }
  });

program
  .command("get-reconciliation-id")
  .description("Fetch the ID of the reconciliation from Silverfin")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-h, --handle <handle>", "Fetch the reconciliation ID by handle")
  .option("-a, --all", "Fetch the ID for every reconciliation")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["handle", "all"], options, firmIdDefault);

    if (options.handle) {
      toolkit.getTemplateId(settings.type, settings.envId, "reconciliationText", options.handle);
    } else if (options.all) {
      toolkit.getAllTemplatesId(settings.type, settings.envId, "reconciliationText");
    }
  });

program
  .command("get-export-file-id")
  .description("Fetch the ID of an export file from Silverfin")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Fetch the export file ID by name | Make sure to always enclose the name in double quotes")
  .option("-a, --all", "Fetch the ID for every export file")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["name", "all"], options, firmIdDefault);

    if (options.name) {
      toolkit.getTemplateId(settings.type, settings.envId, "exportFile", options.name);
    } else if (options.all) {
      toolkit.getAllTemplatesId(settings.type, settings.envId, "exportFile");
    }
  });

program
  .command("get-account-template-id")
  .description("Fetch the ID of an account template from Silverfin")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option('-n, --name "<name>"', "Fetch the account template ID by name | Make sure to always enclose the name in double quotes")
  .option("-a, --all", "Fetch the ID for every account template")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["name", "all"], options, firmIdDefault);

    if (options.name) {
      toolkit.getTemplateId(settings.type, settings.envId, "accountTemplate", options.name);
    } else if (options.all) {
      toolkit.getAllTemplatesId(settings.type, settings.envId, "accountTemplate");
    }
  });

program
  .command("get-shared-part-id")
  .description("Fetch the ID of a shared part from Silverfin")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-p, --partner <partner-id>", "Specify the partner to be used")
  .option("-s, --shared-part <name>", "Fetch the shared part ID by name")
  .option("-a, --all", "Fetch the ID for every shared part")
  .option("--yes", "Skip the prompt confirmation (optional)")
  .action((options) => {
    const settings = runCommandChecks(["sharedPart", "all"], options, firmIdDefault);

    if (options.sharedPart) {
      toolkit.getTemplateId(settings.type, settings.envId, "sharedPart", options.sharedPart);
    } else if (options.all) {
      toolkit.getAllTemplatesId(settings.type, settings.envId, "sharedPart");
    }
  });

// Development mode
program
  .command("development-mode")
  .description("Development mode - Watch for changes in files")
  .requiredOption("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .option("-h, --handle <handle>", "Watch for changes in liquid and yaml files related to the reconcilation mentioned. Run a new Liquid Test on each save")
  .option("-at, --account-template <name>", "Watch for changes in liquid and yaml files related to the account template mentioned. Run a new Liquid Test on each save")
  .option("-u, --update-templates", "Watch for changes in any liquid file. Publish the new code of the template into the Platform on each save")
  .option("-t, --test <test-name>", `Specify the name of the test to be run (optional). It has to be used together with "--handle"`, "")
  .option("--html", `Get a html file of the template's input-view generated with the Liquid Test information (optional). It has to be used together with "--handle"`, false)
  .option("--yes", "Skip the prompt confirmation (optional)")
  .option("-p, --pattern <pattern>", `Run all tests that match this pattern (optional). It has to be used together with "--handle" or "--account-template"`, "")
  .action((options) => {
    cliUtils.checkNumericIdFormat(options.firm, "firm id");
    cliUtils.checkDefaultFirm(options.firm, firmIdDefault);
    cliUtils.checkUniqueOption(["handle", "updateTemplates", "accountTemplate"], options);

    if (options.test && options.pattern) {
      consola.error("You cannot use both --test and --pattern options at the same time");
      process.exit(1);
    }

    if (options.updateTemplates && !options.yes) {
      cliUtils.promptConfirmation();
    }

    if (options.accountTemplate) {
      devMode.watchLiquidTest(options.firm, options.accountTemplate, options.test, options.html, "accountTemplate", options.pattern);
    }

    if (options.handle) {
      devMode.watchLiquidTest(options.firm, options.handle, options.test, options.html, "reconciliationText", options.pattern);
    }
    if (options.updateTemplates) {
      devMode.watchLiquidFiles(options.firm);
    }
  });

// GENERATE export file
program
  .command("generate-export-file")
  .description("Create a new export file instance from an export file template (e.g. (i)XBRL)")
  .option("-f, --firm <firm-id>", "Specify the firm to be used", firmIdDefault)
  .requiredOption("-c, --company <company-id>", "Specify the company to be used")
  .requiredOption("-p, --period <period-id>", "Specify the period to be used")
  .requiredOption("-e, --export-file <export-file-id>", "Specify the export file template to be used")
  .action(async (options) => {
    // Without a default firm, --firm is undefined and would pass the format check below, so it is
    // reported as missing here instead of reaching the API as "undefined"
    cliUtils.checkRequiredFirmOrPartner(options, ["company", "period", "exportFile"], false);
    cliUtils.checkNumericIdFormat(options.firm, "firm id");
    cliUtils.checkNumericIdFormat(options.company, "company id");
    cliUtils.checkNumericIdFormat(options.period, "period id");
    cliUtils.checkNumericIdFormat(options.exportFile, "export file id");
    cliUtils.checkDefaultFirm(options.firm, firmIdDefault);
    const generator = new ExportFileInstanceGenerator(options.firm, options.company, options.period, options.exportFile);
    await generator.generateAndOpenFile();
  });

// COPY company data (Data Copier)
program
  .command("company-data-copier")
  .description("Copy a source company's data into a new company in a destination (development) firm. Copies data only (account values, text properties, people/company drop, configuration) — not template code.")
  .requiredOption("-c, --source-company-id <company-id>", "Company id to copy data from (source firm)")
  .requiredOption("-l, --source-ledger-ids <ledger-ids...>", "One or more period ids to copy, space-separated (the id in the source company URL between 'ledgers/' and '/workflows')")
  .requiredOption("-f, --firm <firm-id>", "Destination firm where the copied company will be created", firmIdDefault)
  .action(async (options) => {
    cliUtils.checkNumericIdFormat(options.firm, "firm id");
    cliUtils.checkDefaultFirm(options.firm, firmIdDefault);

    cliUtils.checkNumericIdFormat(options.sourceCompanyId, "company id");
    // Commander collects the variadic option into an array of strings (e.g. "-l 123 456"), so each
    // id is checked in turn and the one which is wrong is named rather than the whole list
    options.sourceLedgerIds.forEach((ledgerId) => cliUtils.checkNumericIdFormat(ledgerId, "period id"));

    // copyCompanyData takes numbers, and they are safe to convert now they have been checked
    const sourceCompanyId = Number(options.sourceCompanyId);
    const sourceLedgerIds = options.sourceLedgerIds.map((value) => Number(value));

    // copyCompanyData returns false on failure (e.g. a 404/400 that responseErrorHandler swallows
    // without exiting), so the exit code has to be set here or scripts/CI read a failed copy as success.
    const result = await toolkit.copyCompanyData(options.firm, sourceCompanyId, sourceLedgerIds);

    if (!result) {
      process.exit(1);
    }
  });

// Update the CLI
if (pkg.repository && pkg.repository.url) {
  program
    .command("update")
    .description("Update the CLI to the latest version")
    .action(() => {
      CliUpdater.performUpdate();
    });
}

// Initiate CLI
(async function () {
  await CliUpdater.checkVersions();
  CwdValidator.run();
  cliUtils.logCurrentHost();
  await program.parseAsync();
})();
