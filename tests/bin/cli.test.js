const { execSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");

const repoRoot = path.resolve(__dirname, "../..");

function runCli(args) {
  try {
    return execSync(`node bin/cli.js ${args} 2>&1`, {
      cwd: repoRoot,
      env: { ...process.env, NODE_ENV: "test", SF_API_CLIENT_ID: "test", SF_API_SECRET: "test" },
    }).toString();
  } catch (err) {
    // Commander exits with code 1 for --help; capture stdout
    return (err.stdout || Buffer.alloc(0)).toString() + (err.stderr || Buffer.alloc(0)).toString();
  }
}

// Runs the CLI and returns only the exit code, discarding output. Used to assert the process
// exit-code contract: a failing command must not exit 0, or scripts/CI read failure as success.
function runCliExitCode(args) {
  try {
    execSync(`node bin/cli.js ${args}`, {
      cwd: repoRoot,
      stdio: "ignore",
      env: { ...process.env, NODE_ENV: "test", SF_API_CLIENT_ID: "test", SF_API_SECRET: "test" },
    });
    return 0;
  } catch (err) {
    return err.status;
  }
}

describe("bin/cli.js Commander wiring", () => {
  describe("silverfin --help", () => {
    let helpOutput;

    beforeAll(() => {
      helpOutput = runCli("--help");
    });

    it("output contains import-reconciliation", () => {
      expect(helpOutput).toMatch(/import-reconciliation/);
    });

    it("output contains update-reconciliation", () => {
      expect(helpOutput).toMatch(/update-reconciliation/);
    });

    it("output contains import-shared-part", () => {
      expect(helpOutput).toMatch(/import-shared-part/);
    });

    it("output contains import-export-file", () => {
      expect(helpOutput).toMatch(/import-export-file/);
    });

    it("output contains import-account-template", () => {
      expect(helpOutput).toMatch(/import-account-template/);
    });

    it("output contains company-data-copier", () => {
      expect(helpOutput).toMatch(/company-data-copier/);
    });
  });

  describe("silverfin import-reconciliation --help", () => {
    let helpOutput;

    beforeAll(() => {
      helpOutput = runCli("import-reconciliation --help");
    });

    it("output contains --handle option", () => {
      expect(helpOutput).toMatch(/--handle/);
    });

    it("output contains --id option", () => {
      expect(helpOutput).toMatch(/--id/);
    });

    it("output contains --all option", () => {
      expect(helpOutput).toMatch(/--all/);
    });

    it("output contains --existing option", () => {
      expect(helpOutput).toMatch(/--existing/);
    });
  });

  describe("silverfin update-reconciliation --help", () => {
    let helpOutput;

    beforeAll(() => {
      helpOutput = runCli("update-reconciliation --help");
    });

    it("output contains --handle option", () => {
      expect(helpOutput).toMatch(/--handle/);
    });

    it("output contains --id option", () => {
      expect(helpOutput).toMatch(/--id/);
    });

    it("output contains --all option", () => {
      expect(helpOutput).toMatch(/--all/);
    });
  });

  describe("silverfin company-data-copier --help", () => {
    let helpOutput;

    beforeAll(() => {
      helpOutput = runCli("company-data-copier --help");
    });

    it("output contains --firm option", () => {
      expect(helpOutput).toMatch(/--firm/);
    });

    it("output contains --source-company-id option", () => {
      expect(helpOutput).toMatch(/--source-company-id/);
    });

    it("output contains --source-ledger-ids option", () => {
      expect(helpOutput).toMatch(/--source-ledger-ids/);
    });
  });

  // The commands below do not go through runCommandChecks, so the id check has to be wired into
  // each action. Without it a bad firm id reaches the API: run-test exited 0 with "Config file
  // not found", which scripts read as a pass
  describe("firm and partner id validation on commands outside runCommandChecks", () => {
    it.each([
      ["run-test", "run-test -h some_handle"],
      ["development-mode", "development-mode -h some_handle"],
      ["create-all-templates", "create-all-templates --yes"],
      ["update-all-templates", "update-all-templates --yes"],
      ["generate-export-file", "generate-export-file -c 1 -p 1 -e 1"],
      ["company-data-copier", "company-data-copier -c 1224550 -l 33417839"],
    ])("%s exits 1 on a non-numeric firm id", (_name, args) => {
      expect(runCliExitCode(`${args} -f abc`)).toBe(1);
    });

    it.each([
      ["run-test", "run-test -h some_handle"],
      ["development-mode", "development-mode -h some_handle"],
      ["create-all-templates", "create-all-templates --yes"],
      ["update-all-templates", "update-all-templates --yes"],
      ["generate-export-file", "generate-export-file -c 1 -p 1 -e 1"],
      ["company-data-copier", "company-data-copier -c 1224550 -l 33417839"],
    ])("%s exits 1 on a zero-padded firm id", (_name, args) => {
      expect(runCliExitCode(`${args} -f 007`)).toBe(1);
    });

    it("run-sampler exits 1 on a non-numeric partner id", () => {
      expect(runCliExitCode("run-sampler -p abc -h some_handle")).toBe(1);
    });

    it("run-sampler exits 1 when any of the variadic firm ids is not a number", () => {
      expect(runCliExitCode("run-sampler -p 500 -h some_handle --firm-ids 13827 abc")).toBe(1);
    });

    // Only the exit code is asserted here. runCli sets NODE_ENV=test, which puts consola at level
    // 1 and drops everything below a warning, so the consola.log follow-up lines ("Did you mean
    // 7?") never reach this harness even though a real user sees them. The message itself is
    // covered in tests/lib/utils/errorUtils.test.js
    it("reports the invalid id rather than failing later", () => {
      expect(runCli("run-test -h some_handle -f 007")).toMatch(/Invalid firm id "007"/);
    });
  });

  // Every remaining id the CLI accepts. These are not firm ids, but they reach the API the same
  // way and a bad one is the same typo, so they are checked by the same function
  describe("the other ids accepted on the command line", () => {
    // The message is asserted, not just the exit code: these commands exit 1 on a network failure
    // too, so an exit code alone cannot tell "the CLI rejected the id" from "the API refused it
    // later", which is the whole difference this change makes
    it.each([
      ["company id", "generate-export-file -f 13827 -c abc -p 1 -e 1", "abc"],
      ["period id", "generate-export-file -f 13827 -c 1 -p abc -e 1", "abc"],
      ["export file id", "generate-export-file -f 13827 -c 1 -p 1 -e abc", "abc"],
      ["company id", "company-data-copier -f 13827 -c abc -l 33417839", "abc"],
      ["period id", "company-data-copier -f 13827 -c 1224550 -l xyz", "xyz"],
      ["period id", "company-data-copier -f 13827 -c 1224550 -l 33417839 xyz", "xyz"],
      ["sampler id", "run-sampler -p 500 --id abc", "abc"],
      ["template id", "update-reconciliation -f 13827 -i abc --yes", "abc"],
      ["template id", "import-shared-part -f 13827 -i 007", "007"],
    ])("reports an invalid %s", (label, args, value) => {
      expect(runCli(args)).toMatch(new RegExp(`Invalid ${label} "${value}"`));
      expect(runCliExitCode(args)).toBe(1);
    });

    // The three checks these replace used Number(), which accepts a padded id and then passes the
    // raw string on - so the value that was validated was not the value that got used
    it.each([
      ["company id", "company-data-copier -f 13827 -c 007 -l 33417839", "007"],
      ["period id", "company-data-copier -f 13827 -c 1224550 -l 007", "007"],
      ["sampler id", "run-sampler -p 500 --id 007", "007"],
    ])("reports a zero-padded %s", (label, args, value) => {
      expect(runCli(args)).toMatch(new RegExp(`Invalid ${label} "${value}"`));
      expect(runCliExitCode(args)).toBe(1);
    });

    // An empty --id is falsy, so a check placed inside the "if an id was given" branch never sees
    // it: the command used to fall through and complain that no template was specified instead
    it("reports an empty sampler id rather than asking for a template", () => {
      const args = `run-sampler -p 500 --id ''`;
      expect(runCli(args)).toMatch(/Invalid sampler id ""/);
      expect(runCliExitCode(args)).toBe(1);
    });
  });

  // These commands write to the credentials file, so they run against a throwaway HOME. Without
  // it a rejected value would be stored in the developer's own ~/.silverfin/config.json
  describe("ids on the commands which store credentials", () => {
    let isolatedHome;

    beforeAll(() => {
      isolatedHome = fs.mkdtempSync(path.join(os.tmpdir(), "silverfin-cli-home-"));
    });

    afterAll(() => {
      fs.rmSync(isolatedHome, { recursive: true, force: true });
    });

    function runIsolated(args) {
      const env = { ...process.env, HOME: isolatedHome, NODE_ENV: "test", SF_API_CLIENT_ID: "test", SF_API_SECRET: "test" };
      // The legacy env fallback would give these commands a default firm the throwaway HOME does not have
      delete env.SF_FIRM_ID;
      try {
        const output = execSync(`node bin/cli.js ${args} 2>&1`, { cwd: repoRoot, env }).toString();
        return { code: 0, output };
      } catch (err) {
        return { code: err.status, output: (err.stdout || Buffer.alloc(0)).toString() };
      }
    }

    // As above, the message is what proves the CLI rejected the id: --refresh-token and
    // --update-name already exited 1 on a bad id, but only after trying to reach the API with it
    it.each([
      ["config --set-firm", "config --set-firm abc", "firm id"],
      ["config --update-name", "config --update-name abc", "firm id"],
      ["config --refresh-token", "config --refresh-token abc", "firm id"],
      ["config --refresh-partner-token", "config --refresh-partner-token abc", "partner id"],
      ["authorize-partner", "authorize-partner -i abc -k some-key", "partner id"],
    ])("%s reports an id which is not a number", (_name, args, label) => {
      const { code, output } = runIsolated(args);
      expect(output).toMatch(new RegExp(`Invalid ${label} "abc"`));
      expect(code).toBe(1);
    });

    // The value is rejected before it is written, so nothing reaches the credentials file
    it("does not store a firm id which was rejected", () => {
      runIsolated("config --set-firm abc");
      const credentialsPath = path.join(isolatedHome, ".silverfin", "config.json");
      const stored = fs.existsSync(credentialsPath) ? fs.readFileSync(credentialsPath, "utf-8") : "";
      expect(stored).not.toMatch(/abc/);
    });

    // An unset variable arrives as "". These options used to be guarded on truthiness, so the empty
    // value skipped the check and the command exited 0 having done nothing
    it.each([
      ["config --set-firm", `config --set-firm ""`, "firm id"],
      ["config --update-name", `config --update-name ""`, "firm id"],
      ["config --refresh-token", `config --refresh-token ""`, "firm id"],
      ["config --refresh-partner-token", `config --refresh-partner-token ""`, "partner id"],
    ])("%s reports an empty id instead of exiting 0", (_name, args, label) => {
      const { code, output } = runIsolated(args);
      expect(output).toMatch(new RegExp(`Invalid ${label} ""`));
      expect(code).toBe(1);
    });

    // With no default firm, --firm is undefined and slipped past the format check: the command printed
    // "Firm ID to be used: undefined" and then crashed into the "open an issue" banner
    it("generate-export-file without a firm id says a firm is required", () => {
      const { code, output } = runIsolated("generate-export-file -c 1 -p 1 -e 1");
      expect(output).toMatch(/A firm is required/);
      expect(output).not.toMatch(/undefined/);
      expect(code).toBe(1);
    });

    // Without a value these options fall back to the default firm id. With none stored Commander
    // gives true, which must not be reported as the firm id "true"
    it.each([
      ["config -n", "config -n", "--update-name"],
      ["config -r", "config -r", "--refresh-token"],
    ])("%s without a stored default firm says no firm id was given", (_name, args, flag) => {
      const { code, output } = runIsolated(args);
      expect(output).toMatch(new RegExp(`No firm id was given to ${flag}`));
      expect(output).not.toMatch(/Invalid firm id "true"/);
      expect(code).toBe(1);
    });
  });

  describe("silverfin company-data-copier exit codes", () => {
    it("exits 1 on an invalid source company id", () => {
      expect(runCliExitCode("company-data-copier -c abc -l 33417839 -f 13692")).toBe(1);
    });

    it("exits 1 on an invalid source ledger id", () => {
      expect(runCliExitCode("company-data-copier -c 1224550 -l xyz -f 13692")).toBe(1);
    });

    it("exits 1 when a required option is missing", () => {
      expect(runCliExitCode("company-data-copier -f 13692")).toBe(1);
    });
  });

  describe("silverfin run-sampler", () => {
    it("--from-zip does not require -p/--partner (offline path, no partner API involved)", () => {
      // No -p given; passing a non-existent zip path exercises the option
      // parsing/validation only, before any partner-API-requiring code runs.
      const output = runCli("run-sampler --from-zip /tmp/does-not-exist-cli-test.zip");
      expect(output).not.toMatch(/You need to specify a partner/);
      expect(output).toMatch(/Could not read zip/);
    });

    it("every other path still requires -p/--partner", () => {
      const output = runCli("run-sampler -h some_handle");
      expect(output).toMatch(/You need to specify a partner/);
    });

    it("--add-diffs-folder without --from-zip is rejected before touching the partner API", () => {
      const output = runCli("run-sampler --add-diffs-folder");
      expect(output).toMatch(/--add-diffs-folder requires --from-zip/);
    });
  });
});
