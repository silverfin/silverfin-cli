const fs = require("fs");
const os = require("os");
const path = require("path");
const exec = require("child_process");

jest.mock("consola");

const { consola } = require("consola");
const stats = require("../../../lib/cli/stats");

const VALID_WORKFLOW = {
  name: "Workflow 1",
  templates: {
    reconciliations: ["reconciliation_text_1"],
    accounts: ["account_1"],
    exports: ["export_1"],
  },
};

describe("cli/stats", () => {
  let tempDir;
  let originalCwd;
  let mockExit;
  let execSyncSpy;

  const writeWorkflow = (handle, content) => {
    const workflowsPath = path.join(tempDir, "workflows");
    fs.mkdirSync(workflowsPath, { recursive: true });
    fs.writeFileSync(path.join(workflowsPath, `${handle}.json`), typeof content === "string" ? content : JSON.stringify(content));
  };

  // Create a template folder with a non-empty main.liquid, a config and a liquid test
  const writeTemplate = (folder, handle, { unitTests = 0, externallyManaged = false } = {}) => {
    const templatePath = path.join(tempDir, folder, handle);
    fs.mkdirSync(path.join(templatePath, "tests"), { recursive: true });
    fs.writeFileSync(path.join(templatePath, "main.liquid"), "{% comment %}\nsome liquid\n{% endcomment %}");
    fs.writeFileSync(path.join(templatePath, "config.json"), JSON.stringify({ handle, externally_managed: externallyManaged }));
    if (unitTests > 0) {
      const testContent = Array.from({ length: unitTests }, (_, index) => `unit_test_${index + 1}:\n  context:\n    period: 2024-12-31\n`).join("");
      fs.writeFileSync(path.join(templatePath, "tests", `${handle}_liquid_test.yml`), testContent);
    }
  };

  beforeEach(() => {
    jest.clearAllMocks();
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "sf-cli-stats-test-"));
    process.chdir(tempDir);
    mockExit = jest.spyOn(process, "exit").mockImplementation(() => {});
    // The stats module shells out to git; no repository exists in the temp dir
    execSyncSpy = jest.spyOn(exec, "execSync").mockReturnValue("");
  });

  afterEach(() => {
    process.chdir(originalCwd);
    mockExit.mockRestore();
    execSyncSpy.mockRestore();
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  // ─── generateWorkflowOverview: workflow discovery ──────────────────────────

  describe("generateWorkflowOverview without a handle", () => {
    it("should inform the user and stop when the workflows folder is missing", async () => {
      const reported = await stats.generateWorkflowOverview("2024-01-01");

      expect(reported).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("No workflows were found"));
      expect(mockExit).not.toHaveBeenCalled();
      expect(fs.existsSync(path.join(tempDir, "stats"))).toBe(false);
    });

    it("should inform the user and stop when the workflows folder is empty", async () => {
      fs.mkdirSync(path.join(tempDir, "workflows"), { recursive: true });

      const reported = await stats.generateWorkflowOverview("2024-01-01");

      expect(reported).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("No workflows were found"));
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should ignore non-JSON files when discovering workflows", async () => {
      fs.mkdirSync(path.join(tempDir, "workflows"), { recursive: true });
      fs.writeFileSync(path.join(tempDir, "workflows", "README.md"), "# not a workflow");

      const reported = await stats.generateWorkflowOverview("2024-01-01");

      expect(reported).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("No workflows were found"));
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should skip a faulty workflow and still process the valid ones", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 2 });
      writeTemplate("account_templates", "account_1");
      writeTemplate("export_files", "export_1");
      writeWorkflow("workflow_valid", VALID_WORKFLOW);
      writeWorkflow("workflow_broken", "{ not json");

      await stats.generateWorkflowOverview("2024-01-01");

      // The valid workflow produced its CSV
      expect(fs.existsSync(path.join(tempDir, "stats", "workflow_valid_stats.csv"))).toBe(true);
      // The broken one did not
      expect(fs.existsSync(path.join(tempDir, "stats", "workflow_broken_stats.csv"))).toBe(false);
      expect(mockExit).not.toHaveBeenCalled();
      expect(consola.warn).toHaveBeenCalledWith(expect.stringContaining('Skipping workflow "workflow_broken"'));
    });

    it("should report a tally so a partial run is not mistaken for a complete one", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
      writeTemplate("account_templates", "account_1");
      writeTemplate("export_files", "export_1");
      writeWorkflow("workflow_valid", VALID_WORKFLOW);
      writeWorkflow("workflow_broken", "{ not json");
      writeWorkflow("workflow_missing_accounts", { name: "Missing", templates: { reconciliations: [], exports: [] } });

      const reported = await stats.generateWorkflowOverview("2024-01-01");

      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("2 of 3 workflows were skipped"));
      // One workflow still produced its statistics, so the run was not a failure
      expect(reported).toBe(true);
    });

    it("should report a failure when every workflow was skipped", async () => {
      writeWorkflow("workflow_broken", "{ not json");
      writeWorkflow("workflow_missing_accounts", { name: "Missing", templates: { reconciliations: [], exports: [] } });

      const reported = await stats.generateWorkflowOverview("2024-01-01");

      expect(reported).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("2 of 2 workflows were skipped"));
    });

    it("should not report a tally when every workflow is valid", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
      writeTemplate("account_templates", "account_1");
      writeTemplate("export_files", "export_1");
      writeWorkflow("workflow_valid", VALID_WORKFLOW);

      await stats.generateWorkflowOverview("2024-01-01");

      expect(consola.error).not.toHaveBeenCalledWith(expect.stringContaining("were skipped"));
    });
  });

  // ─── generateWorkflowOverview: explicit handle ─────────────────────────────

  describe("generateWorkflowOverview with an explicit handle", () => {
    it("should report a failure when the requested workflow does not exist", async () => {
      writeWorkflow("workflow_valid", VALID_WORKFLOW);

      const reported = await stats.generateWorkflowOverview("2024-01-01", "no_such_workflow");

      expect(reported).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("no_such_workflow"));
      // Stopping the run is the caller's decision, not this function's
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should report a failure when the requested workflow is malformed", async () => {
      writeWorkflow("workflow_broken", { name: "Broken", templates: { reconciliations: [] } });

      const reported = await stats.generateWorkflowOverview("2024-01-01", "workflow_broken");

      expect(reported).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("templates.accounts"));
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should report a failure on a handle which points outside the workflows folder", async () => {
      writeWorkflow("workflow_valid", VALID_WORKFLOW);
      const escapedPath = path.join(tempDir, "..", "escape_stats.csv");

      const reported = await stats.generateWorkflowOverview("2024-01-01", "../escape");

      expect(reported).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("is not valid"));
      expect(fs.existsSync(escapedPath)).toBe(false);
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should not skip the workflow it was asked for", async () => {
      writeWorkflow("workflow_valid", VALID_WORKFLOW);

      await stats.generateWorkflowOverview("2024-01-01", "no_such_workflow");

      // The batch wording belongs to the every-workflow run, where carrying on makes sense
      expect(consola.warn).not.toHaveBeenCalledWith(expect.stringContaining("Skipping workflow"));
      expect(consola.error).not.toHaveBeenCalledWith(expect.stringContaining("were skipped"));
    });

    it("should produce a CSV named after the workflow handle", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 2 });
      writeTemplate("account_templates", "account_1");
      writeTemplate("export_files", "export_1");
      writeWorkflow("workflow_valid", VALID_WORKFLOW);

      await stats.generateWorkflowOverview("2024-01-01", "workflow_valid");

      const csvPath = path.join(tempDir, "stats", "workflow_valid_stats.csv");
      expect(fs.existsSync(csvPath)).toBe(true);
      const csv = fs.readFileSync(csvPath, "utf-8");
      expect(csv).toContain("Workflow Name");
      expect(csv).toContain("Workflow 1");
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should count only the templates belonging to the workflow", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 2 });
      // This template has tests but is NOT part of the workflow
      writeTemplate("reconciliation_texts", "reconciliation_text_outside", { unitTests: 3 });
      writeTemplate("account_templates", "account_1");
      writeTemplate("export_files", "export_1");
      writeWorkflow("workflow_valid", VALID_WORKFLOW);

      await stats.generateWorkflowOverview("2024-01-01", "workflow_valid");

      const csv = fs.readFileSync(path.join(tempDir, "stats", "workflow_valid_stats.csv"), "utf-8");
      const values = csv.trim().split("\r\n")[1].split(";");
      // "Reconciliations - templates" and "Reconciliations - unit tests"
      expect(values[9]).toBe("1");
      expect(values[12]).toBe("2");
    });

    it("should count added and modified liquid test files from git log", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 2 });
      writeTemplate("account_templates", "account_1");
      writeTemplate("export_files", "export_1");
      writeWorkflow("workflow_valid", VALID_WORKFLOW);
      const file = "reconciliation_texts/reconciliation_text_1/tests/reconciliation_text_1_liquid_test.yml";
      // Two commits, as git prints them with -z: status and path NUL ended, an extra NUL between commits
      execSyncSpy.mockReturnValue(Buffer.from(`M\0${file}\0\0A\0${file}\0`));

      await stats.generateWorkflowOverview("2024-01-01", "workflow_valid");

      expect(execSyncSpy).toHaveBeenCalledWith(expect.stringMatching(/^git log .*--no-merges --no-renames --name-status -z/));
      const values = fs.readFileSync(path.join(tempDir, "stats", "workflow_valid_stats.csv"), "utf-8").trim().split("\r\n")[1].split(";");
      expect(values[3]).toBe("1"); // created
      expect(values[4]).toBe("1"); // updated
    });
  });

  // ─── empty template lists ──────────────────────────────────────────────────

  describe("workflow without templates", () => {
    it("should report zero without silently matching every template", async () => {
      // These templates exist in the repo but belong to no workflow
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 5 });
      writeTemplate("account_templates", "account_1", { unitTests: 4 });
      writeWorkflow("workflow_empty", { name: "Empty Workflow", templates: { reconciliations: [], accounts: [], exports: [] } });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_empty");

      const csv = fs.readFileSync(path.join(tempDir, "stats", "workflow_empty_stats.csv"), "utf-8");
      const values = csv.trim().split("\r\n")[1].split(";");
      // All - templates, All - yaml files, All - unit tests
      expect(values[5]).toBe("0");
      expect(values[7]).toBe("0");
      expect(values[8]).toBe("0");
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should explain that no YAML changes can be counted", async () => {
      writeWorkflow("workflow_empty", { name: "Empty Workflow", templates: { reconciliations: [], accounts: [], exports: [] } });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_empty");

      expect(consola.info).toHaveBeenCalledWith(expect.stringContaining("no reconciliations or account templates"));
    });

    it("should not run the git scan when there is nothing to match", async () => {
      writeWorkflow("workflow_empty", { name: "Empty Workflow", templates: { reconciliations: [], accounts: [], exports: [] } });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_empty");

      expect(execSyncSpy).not.toHaveBeenCalled();
    });
  });

  // ─── regex safety ──────────────────────────────────────────────────────────

  describe("template names containing regular expression characters", () => {
    it("should treat a quantifier in a name literally", async () => {
      // Unescaped, "account_1+2" means "account_" then one or more "1", so it would
      // match "account_1112" and miss the template actually named "account_1+2"
      writeTemplate("account_templates", "account_1+2", { unitTests: 2 });
      writeTemplate("account_templates", "account_1112", { unitTests: 7 });
      writeWorkflow("workflow_plus", { name: "Plus", templates: { reconciliations: [], accounts: ["account_1+2"], exports: [] } });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_plus");

      const csv = fs.readFileSync(path.join(tempDir, "stats", "workflow_plus_stats.csv"), "utf-8");
      const values = csv.trim().split("\r\n")[1].split(";");
      // "Account Templates - unit tests" must be the 2 from account_1+2, never the 7 from account_1112
      expect(values[16]).toBe("2");
    });

    it("should not build an invalid regular expression from a name with brackets", async () => {
      writeTemplate("account_templates", "account_(1)", { unitTests: 1 });
      writeWorkflow("workflow_brackets", { name: "Brackets", templates: { reconciliations: [], accounts: ["account_(1)"], exports: [] } });

      await expect(stats.generateWorkflowOverview("2024-01-01", "workflow_brackets")).resolves.not.toThrow();
      expect(mockExit).not.toHaveBeenCalled();
    });
  });

  // ─── templates listed in a workflow but not stored ─────────────────────────

  describe("a workflow listing a template which is not in the repository", () => {
    it("should leave the missing template out of the counts", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1, externallyManaged: true });
      writeWorkflow("workflow_1", {
        name: "Workflow 1",
        templates: { reconciliations: ["reconciliation_text_1", "reconciliation_text_typo"], accounts: [], exports: [] },
      });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_1");

      const values = fs.readFileSync(path.join(tempDir, "stats", "workflow_1_stats.csv"), "utf-8").trim().split("\r\n")[1].split(";");
      // Reconciliations - templates, - externally managed
      expect(values[9]).toBe("1");
      expect(values[10]).toBe("1");
    });

    it("should name the missing templates", async () => {
      writeTemplate("account_templates", "account_1", { unitTests: 1 });
      writeWorkflow("workflow_1", {
        name: "Workflow 1",
        templates: { reconciliations: [], accounts: ["account_1", "account_typo"], exports: ["export_typo"] },
      });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_1");

      expect(consola.warn).toHaveBeenCalledWith(expect.stringContaining("account_typo, export_typo"));
      expect(consola.warn).toHaveBeenCalledWith(expect.stringContaining("Workflow 1"));
    });

    it("should not create a folder or a config for the missing template", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
      writeWorkflow("workflow_1", {
        name: "Workflow 1",
        templates: { reconciliations: ["reconciliation_text_typo"], accounts: ["account_typo"], exports: [] },
      });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_1");

      expect(fs.existsSync(path.join(tempDir, "reconciliation_texts", "reconciliation_text_typo"))).toBe(false);
      expect(fs.existsSync(path.join(tempDir, "account_templates", "account_typo"))).toBe(false);
    });

    it("should not report the workflow as skipped", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
      writeWorkflow("workflow_1", {
        name: "Workflow 1",
        templates: { reconciliations: ["reconciliation_text_1", "reconciliation_text_typo"], accounts: [], exports: [] },
      });

      const reported = await stats.generateWorkflowOverview("2024-01-01", "workflow_1");

      expect(reported).toBe(true);
      expect(mockExit).not.toHaveBeenCalled();
    });
  });

  // ─── several test files in one tests folder ────────────────────────────────

  describe("a template with more than one liquid test file", () => {
    // The counts are compared against a number of templates, so a template with two test
    // files must not be counted twice
    const writeExtraTestFile = (folder, handle, fileName, unitTests) => {
      const testContent = Array.from({ length: unitTests }, (_, index) => `extra_unit_test_${index + 1}:\n  context:\n    period: 2024-12-31\n`).join("");
      fs.writeFileSync(path.join(tempDir, folder, handle, "tests", fileName), testContent);
    };

    it("should count the template once and add up its unit tests in the repository overview", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 2 });
      writeExtraTestFile("reconciliation_texts", "reconciliation_text_1", "extra_liquid_test.yml", 3);

      await stats.generateOverview("2024-01-01");

      const values = fs.readFileSync(path.join(tempDir, "stats", "overview.csv"), "utf-8").trim().split("\r\n")[1].split(";");
      // Reconciliations - templates, - templates with yaml tests, - unit tests
      expect(values[8]).toBe("1");
      expect(values[10]).toBe("1");
      expect(values[11]).toBe("5");
    });

    it("should count the template once and add up its unit tests in a workflow overview", async () => {
      writeTemplate("account_templates", "account_1", { unitTests: 1 });
      writeExtraTestFile("account_templates", "account_1", "account_1_liquid_test_extra.yml", 1);
      writeWorkflow("workflow_1", { name: "Workflow 1", templates: { reconciliations: [], accounts: ["account_1"], exports: [] } });

      await stats.generateWorkflowOverview("2024-01-01", "workflow_1");

      const values = fs.readFileSync(path.join(tempDir, "stats", "workflow_1_stats.csv"), "utf-8").trim().split("\r\n")[1].split(";");
      // Account Templates - templates, - templates with yaml tests, - unit tests
      expect(values[13]).toBe("1");
      expect(values[15]).toBe("1");
      expect(values[16]).toBe("2");
    });

    it("should count the template towards at least two tests on its combined total", async () => {
      // One unit test per file, two files: the template has two unit tests
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
      writeExtraTestFile("reconciliation_texts", "reconciliation_text_1", "extra_liquid_test.yml", 1);

      await stats.generateOverview("2024-01-01");

      const values = fs.readFileSync(path.join(tempDir, "stats", "overview.csv"), "utf-8").trim().split("\r\n")[1].split(";");
      // Reconciliations - templates with at least two tests
      expect(values[28]).toBe("1");
    });

    it("should never report more than 100% of the templates as covered", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
      writeExtraTestFile("reconciliation_texts", "reconciliation_text_1", "extra_liquid_test.yml", 1);
      writeExtraTestFile("reconciliation_texts", "reconciliation_text_1", "another_liquid_test.yml", 1);

      await stats.generateOverview("2024-01-01");

      const values = fs.readFileSync(path.join(tempDir, "stats", "overview.csv"), "utf-8").trim().split("\r\n")[1].split(";");
      // Reconciliations - templates with yaml tests (%)
      expect(Number(values[26])).toBe(100);
    });
  });

  // ─── template_info md files ────────────────────────────────────────────────

  describe("templates with a template_info md file", () => {
    const writeMarkdown = (relativePath) => {
      const filePath = path.join(tempDir, relativePath);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, "# Explainer\n\nWhat the template does\n");
    };

    const writeTemplateInfo = (folder, handle, fileName = `${handle}.md`) => {
      writeMarkdown(path.join(folder, handle, "template_info", fileName));
    };

    // The template info line printed for a template type, e.g. "Reconciliations", or for "All"
    const loggedTemplateInfoLine = (label) => {
      const lines = consola.log.mock.calls.map(([line]) => String(line));
      return lines.find((line) => line.startsWith(label) && line.includes(" with template info md:"));
    };

    it("should count a template whose template_info folder holds an md file", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");
      writeTemplate("reconciliation_texts", "reconciliation_text_2");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Reconciliations")).toBe(`Reconciliations with template info md: 1 (50%)`);
    });

    it("should ignore md files outside the template_info folder", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");
      writeMarkdown("reconciliation_texts/reconciliation_text_1/tests/README.md");
      writeMarkdown("reconciliation_texts/reconciliation_text_1/README_functional.md");
      writeMarkdown("reconciliation_texts/reconciliation_text_1/README.md");
      writeMarkdown("styles/style_1/details.md");
      writeMarkdown("README.md");

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Reconciliations")).toBe(`Reconciliations with template info md: 0 (0%)`);
    });

    it("should count only the md file named after the template", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");
      writeTemplate("reconciliation_texts", "reconciliation_text_2");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_1", "notes.md");
      // Another md file on its own is not the template's explainer
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_2", "notes.md");

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Reconciliations")).toBe(`Reconciliations with template info md: 1 (50%)`);
    });

    it("should not count an empty explainer as coverage", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
      fs.writeFileSync(path.join(tempDir, "reconciliation_texts", "reconciliation_text_1", "template_info", "reconciliation_text_1.md"), "");

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Reconciliations")).toBe(`Reconciliations with template info md: 0 (0%)`);
    });

    it("should report every template type, and all of them together", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");
      writeTemplate("account_templates", "account_1");
      writeTemplate("shared_parts", "shared_part_1");
      writeTemplate("export_files", "export_1");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
      writeTemplateInfo("account_templates", "account_1");
      writeTemplateInfo("shared_parts", "shared_part_1");

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Reconciliations")).toBe(`Reconciliations with template info md: 1 (100%)`);
      expect(loggedTemplateInfoLine("Account Templates")).toBe(`Account Templates with template info md: 1 (100%)`);
      expect(loggedTemplateInfoLine("Shared Parts")).toBe(`Shared Parts with template info md: 1 (100%)`);
      expect(loggedTemplateInfoLine("Export Files")).toBe(`Export Files with template info md: 0 (0%)`);
      // Divided by the templates of all four types, not only reconciliations and account templates
      expect(loggedTemplateInfoLine("All")).toBe(`All templates with template info md: 3 (75%)`);
    });

    it("should report 0% for a template type without templates", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Export Files")).toBe(`Export Files with template info md: 0 (0%)`);
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should leave an empty template out of both sides of the percentage", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");
      writeTemplate("reconciliation_texts", "reconciliation_text_empty");
      fs.writeFileSync(path.join(tempDir, "reconciliation_texts", "reconciliation_text_empty", "main.liquid"), "");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_empty");

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Reconciliations")).toBe(`Reconciliations with template info md: 1 (100%)`);
    });

    it("should count a template whose name holds spaces, an ampersand and brackets", async () => {
      const handle = "Share capital & contributions (2)";
      writeTemplate("account_templates", handle);
      writeTemplateInfo("account_templates", handle);

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Account Templates")).toBe(`Account Templates with template info md: 1 (100%)`);
    });

    it("should count a template whose name holds a dot, for both its template info and its tests", async () => {
      // An NL account template; a dot in the name used to be read as the start of the extension
      const handle = "Handelscrediteuren incl. ouderdom";
      writeTemplate("account_templates", handle, { unitTests: 2 });
      writeTemplateInfo("account_templates", handle);

      await stats.generateOverview("2024-01-01");

      expect(loggedTemplateInfoLine("Account Templates")).toBe(`Account Templates with template info md: 1 (100%)`);
      const [header, row] = fs
        .readFileSync(path.join(tempDir, "stats", "overview.csv"), "utf-8")
        .trim()
        .split("\r\n")
        .map((line) => line.split(";"));
      expect(row[header.indexOf("Account Templates - templates with yaml tests")]).toBe("1");
      expect(row[header.indexOf("Account Templates - unit tests")]).toBe("2");
    });

    it("should count only the templates belonging to the workflow", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1");
      // This template has a template_info md file but is NOT part of the workflow
      writeTemplate("reconciliation_texts", "reconciliation_text_outside");
      writeTemplateInfo("reconciliation_texts", "reconciliation_text_outside");
      writeTemplate("account_templates", "account_1");
      writeTemplateInfo("account_templates", "account_1");
      writeTemplate("export_files", "export_1");
      writeWorkflow("workflow_valid", VALID_WORKFLOW);

      await stats.generateWorkflowOverview("2024-01-01", "workflow_valid");

      expect(loggedTemplateInfoLine("Reconciliations")).toBe(`Reconciliations with template info md: 0 (0%)`);
      expect(loggedTemplateInfoLine("Account Templates")).toBe(`Account Templates with template info md: 1 (100%)`);
      expect(loggedTemplateInfoLine("Export Files")).toBe(`Export Files with template info md: 0 (0%)`);
      expect(loggedTemplateInfoLine("All")).toBe(`All templates with template info md: 1 (33.33%)`);
    });

    describe("in the stats CSVs", () => {
      const readCsv = (fileName) => {
        const lines = fs.readFileSync(path.join(tempDir, "stats", fileName), "utf-8").trim().split("\r\n");
        return { lines, header: lines[0].split(";"), values: lines[1].split(";") };
      };

      it("should add the template info columns after the existing columns of the overview CSV", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");

        await stats.generateOverview("2024-01-01");

        const { header } = readCsv("overview.csv");
        expect(header).toHaveLength(44);
        expect(header.slice(32, 42)).toEqual([
          "All templates with template info md",
          "All templates with template info md (%)",
          "Reconciliations with template info md",
          "Reconciliations with template info md (%)",
          "Account Templates with template info md",
          "Account Templates with template info md (%)",
          "Shared Parts with template info md",
          "Shared Parts with template info md (%)",
          "Export Files with template info md",
          "Export Files with template info md (%)",
        ]);
      });

      it("should keep every existing column of the overview CSV in its place", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");

        await stats.generateOverview("2024-01-01");

        const { header } = readCsv("overview.csv");
        expect(header[0]).toBe("Period - Start");
        expect(header[31]).toBe("Account Templates - templates with at least two tests (%)");
      });

      it("should write the template info counts under their columns in the overview CSV", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");
        writeTemplate("reconciliation_texts", "reconciliation_text_2");
        writeTemplate("account_templates", "account_1");
        writeTemplate("shared_parts", "shared_part_1");
        writeTemplate("export_files", "export_1");
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
        writeTemplateInfo("account_templates", "account_1");
        writeTemplateInfo("shared_parts", "shared_part_1");

        await stats.generateOverview("2024-01-01");

        const { values } = readCsv("overview.csv");
        expect(values).toHaveLength(44);
        // All, Reconciliations, Account Templates, Shared Parts, Export Files: count then %
        expect(values.slice(32, 42)).toEqual(["3", "60", "1", "50", "1", "100", "1", "100", "0", "0"]);
      });

      it("should add the template info columns after the existing columns of a workflow CSV, without shared parts", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");
        writeTemplate("account_templates", "account_1");
        writeTemplate("export_files", "export_1");
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
        writeTemplateInfo("export_files", "export_1");
        writeWorkflow("workflow_valid", VALID_WORKFLOW);

        await stats.generateWorkflowOverview("2024-01-01", "workflow_valid");

        const { header, values } = readCsv("workflow_valid_stats.csv");
        expect(header).toHaveLength(40);
        expect(header[29]).toBe("Account Templates - templates with at least two tests (%)");
        expect(header.slice(30, 38)).toEqual([
          "All templates with template info md",
          "All templates with template info md (%)",
          "Reconciliations with template info md",
          "Reconciliations with template info md (%)",
          "Account Templates with template info md",
          "Account Templates with template info md (%)",
          "Export Files with template info md",
          "Export Files with template info md (%)",
        ]);
        expect(values.slice(30, 38)).toEqual(["2", "66.67", "1", "100", "0", "0", "1", "100"]);
      });

      it("should leave the header of an existing CSV untouched", async () => {
        // A stats file written before the template info columns existed
        const oldHeader = "Period - Start;Period - End;yaml files created in period";
        fs.mkdirSync(path.join(tempDir, "stats"));
        fs.writeFileSync(path.join(tempDir, "stats", "overview.csv"), `${oldHeader}\r\n2023-01-01;2023-12-31;1`);
        writeTemplate("reconciliation_texts", "reconciliation_text_1");

        await stats.generateOverview("2024-01-01");

        const { lines } = readCsv("overview.csv");
        expect(lines[0]).toBe(oldHeader);
        expect(lines).toHaveLength(3);
        expect(lines[2].split(";")).toHaveLength(44);
      });
    });

    describe("created and modified in the period", () => {
      const TEMPLATE_INFO_FILE = "reconciliation_texts/reconciliation_text_1/template_info/reconciliation_text_1.md";

      const mockGitLog = (rows) => {
        execSyncSpy.mockReturnValue(Buffer.from(rows.map(([activity, filePath]) => `${activity}\0${filePath}\0`).join("\0")));
      };

      const readLastCsvValues = (fileName) => {
        const lines = fs.readFileSync(path.join(tempDir, "stats", fileName), "utf-8").trim().split("\r\n");
        return lines[lines.length - 1].split(";");
      };

      it("should count added and modified template_info md files", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
        mockGitLog([
          ["A", TEMPLATE_INFO_FILE],
          ["M", TEMPLATE_INFO_FILE],
          ["M", TEMPLATE_INFO_FILE],
        ]);

        await stats.generateOverview("2024-01-01");

        expect(consola.log).toHaveBeenCalledWith("New template info md files created in the period: 1");
        expect(consola.log).toHaveBeenCalledWith("Updates to existing template info md files in the period: 2");
        const values = readLastCsvValues("overview.csv");
        expect(values.slice(42)).toEqual(["1", "2"]);
      });

      it("should add the period columns at the end of both CSVs", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");
        writeTemplate("account_templates", "account_1");
        writeTemplate("export_files", "export_1");
        writeWorkflow("workflow_valid", VALID_WORKFLOW);

        await stats.generateOverview("2024-01-01");
        await stats.generateWorkflowOverview("2024-01-01", "workflow_valid");

        for (const fileName of ["overview.csv", "workflow_valid_stats.csv"]) {
          const header = fs.readFileSync(path.join(tempDir, "stats", fileName), "utf-8").split("\r\n")[0].split(";");
          expect(header.slice(-2)).toEqual(["template info md files created in period", "template info md files modified in period"]);
        }
      });

      it("should keep test READMEs out of the template info count and YAML files in the YAML count", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
        writeMarkdown("reconciliation_texts/reconciliation_text_1/tests/README.md");
        mockGitLog([
          ["A", "reconciliation_texts/reconciliation_text_1/tests/README.md"],
          ["A", "reconciliation_texts/reconciliation_text_1/tests/reconciliation_text_1_liquid_test.yml"],
        ]);

        await stats.generateOverview("2024-01-01");

        const values = readLastCsvValues("overview.csv");
        // yaml files created in period, template info md files created in period
        expect(values[2]).toBe("1");
        expect(values[42]).toBe("0");
      });

      it("should count only changes to the md file named after the template", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1", "notes.md");
        mockGitLog([["A", "reconciliation_texts/reconciliation_text_1/template_info/notes.md"]]);

        await stats.generateOverview("2024-01-01");

        expect(readLastCsvValues("overview.csv").slice(42)).toEqual(["0", "0"]);
      });

      it("should take deleted files off the files created, for both YAML and template info md files", async () => {
        const yamlFile = "reconciliation_texts/reconciliation_text_1/tests/reconciliation_text_1_liquid_test.yml";
        writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
        // Both were added and later deleted in the period, so neither file is there any more
        fs.rmSync(path.join(tempDir, yamlFile));
        fs.rmSync(path.join(tempDir, TEMPLATE_INFO_FILE));
        mockGitLog([
          ["D", yamlFile],
          ["D", TEMPLATE_INFO_FILE],
          ["A", yamlFile],
          ["A", TEMPLATE_INFO_FILE],
        ]);

        await stats.generateOverview("2024-01-01");

        const values = readLastCsvValues("overview.csv");
        expect(values[2]).toBe("0"); // yaml files created in period
        expect(values[42]).toBe("0"); // template info md files created in period
      });

      it("should take a deleted file off the files created when other files were added", async () => {
        const yamlFile = (handle) => `reconciliation_texts/${handle}/tests/${handle}_liquid_test.yml`;
        writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
        writeTemplate("reconciliation_texts", "reconciliation_text_2", { unitTests: 1 });
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_2");
        // reconciliation_text_3 is gone: its files were deleted in the period
        mockGitLog([
          ["D", yamlFile("reconciliation_text_3")],
          ["D", "reconciliation_texts/reconciliation_text_3/template_info/reconciliation_text_3.md"],
          ["A", yamlFile("reconciliation_text_1")],
          ["A", yamlFile("reconciliation_text_2")],
          ["A", TEMPLATE_INFO_FILE],
          ["A", "reconciliation_texts/reconciliation_text_2/template_info/reconciliation_text_2.md"],
        ]);

        await stats.generateOverview("2024-01-01");

        expect(consola.log).toHaveBeenCalledWith("New YAML files created in the period: 1");
        expect(consola.log).toHaveBeenCalledWith("New template info md files created in the period: 1");
      });

      it("should skip an empty template_info md file", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
        fs.writeFileSync(path.join(tempDir, TEMPLATE_INFO_FILE), "");
        mockGitLog([["A", TEMPLATE_INFO_FILE]]);

        await stats.generateOverview("2024-01-01");

        expect(readLastCsvValues("overview.csv")[42]).toBe("0");
      });

      it("should count only the templates belonging to the workflow", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_outside");
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_outside");
        writeTemplate("export_files", "export_1");
        writeTemplateInfo("export_files", "export_1");
        // A shared part named like a template in the workflow is not part of it
        writeTemplate("shared_parts", "export_1");
        writeTemplateInfo("shared_parts", "export_1");
        writeWorkflow("workflow_exports", { name: "Exports", templates: { reconciliations: [], accounts: [], exports: ["export_1"] } });
        mockGitLog([
          ["A", "reconciliation_texts/reconciliation_text_outside/template_info/reconciliation_text_outside.md"],
          ["A", "export_files/export_1/template_info/export_1.md"],
          ["A", "shared_parts/export_1/template_info/export_1.md"],
        ]);

        await stats.generateWorkflowOverview("2024-01-01", "workflow_exports");

        expect(readLastCsvValues("workflow_exports_stats.csv").slice(38)).toEqual(["1", "0"]);
      });

      it("should count the changes of a template whose name holds a non-ASCII character", async () => {
        // A BE account template: a curly apostrophe, double spaces and a trailing space. Without -z
        // git would print its paths quoted and escaped
        const handle = "Op te stellen of  te ontvangen facturen -  Op te stellen of te ontvangen creditnota’s ";
        writeTemplate("account_templates", handle, { unitTests: 1 });
        writeTemplateInfo("account_templates", handle);
        mockGitLog([
          ["A", `account_templates/${handle}/tests/${handle}_liquid_test.yml`],
          ["M", `account_templates/${handle}/template_info/${handle}.md`],
        ]);

        await stats.generateOverview("2024-01-01");

        const values = readLastCsvValues("overview.csv");
        expect(values[2]).toBe("1"); // yaml files created in period
        expect(values.slice(42)).toEqual(["0", "1"]); // template info md files created, modified
      });

      it("should run the git scan once for both the YAML and the template info counts", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");
        mockGitLog([
          ["A", "reconciliation_texts/reconciliation_text_1/tests/reconciliation_text_1_liquid_test.yml"],
          ["A", TEMPLATE_INFO_FILE],
        ]);

        await stats.generateOverview("2024-01-01");

        expect(execSyncSpy).toHaveBeenCalledTimes(1);
        const values = readLastCsvValues("overview.csv");
        expect(values[2]).toBe("1");
        expect(values[42]).toBe("1");
      });

      it("should run the git scan for a workflow holding only export files", async () => {
        writeTemplate("export_files", "export_1");
        writeTemplateInfo("export_files", "export_1");
        writeWorkflow("workflow_exports", { name: "Exports", templates: { reconciliations: [], accounts: [], exports: ["export_1"] } });
        mockGitLog([["A", "export_files/export_1/template_info/export_1.md"]]);

        await stats.generateWorkflowOverview("2024-01-01", "workflow_exports");

        expect(execSyncSpy).toHaveBeenCalledTimes(1);
        expect(readLastCsvValues("workflow_exports_stats.csv")[38]).toBe("1");
      });

      it("should report zero when no files changed", async () => {
        writeTemplate("reconciliation_texts", "reconciliation_text_1");
        writeTemplateInfo("reconciliation_texts", "reconciliation_text_1");

        await stats.generateOverview("2024-01-01");

        expect(readLastCsvValues("overview.csv").slice(42)).toEqual(["0", "0"]);
      });
    });
  });

  // ─── generateOverview (whole repository) ───────────────────────────────────

  describe("generateOverview", () => {
    it("should count every template in the repository", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 2 });
      writeTemplate("reconciliation_texts", "reconciliation_text_2", { unitTests: 1 });
      writeTemplate("shared_parts", "shared_part_1");
      writeTemplate("account_templates", "account_1", { unitTests: 3 });
      writeTemplate("export_files", "export_1");

      await stats.generateOverview("2024-01-01");

      const csvPath = path.join(tempDir, "stats", "overview.csv");
      expect(fs.existsSync(csvPath)).toBe(true);
      const values = fs.readFileSync(csvPath, "utf-8").trim().split("\r\n")[1].split(";");
      // Reconciliations - templates, Reconciliations - unit tests
      expect(values[8]).toBe("2");
      expect(values[11]).toBe("3");
      expect(mockExit).not.toHaveBeenCalled();
    });

    it("should report a write failure instead of throwing", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });
      const appendSpy = jest.spyOn(fs, "appendFileSync").mockImplementation(() => {
        const error = new Error("permission denied");
        error.code = "EACCES";
        throw error;
      });

      try {
        await expect(stats.generateOverview("2024-01-01")).resolves.not.toThrow();
        expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("stats/overview.csv"));
        expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("no permission to write to it"));
        expect(mockExit).not.toHaveBeenCalled();
      } finally {
        appendSpy.mockRestore();
      }
    });

    it("should append a row when run a second time", async () => {
      writeTemplate("reconciliation_texts", "reconciliation_text_1", { unitTests: 1 });

      await stats.generateOverview("2024-01-01");
      await stats.generateOverview("2024-02-01");

      const csv = fs.readFileSync(path.join(tempDir, "stats", "overview.csv"), "utf-8");
      expect(csv.trim().split("\r\n")).toHaveLength(3);
    });
  });
});
