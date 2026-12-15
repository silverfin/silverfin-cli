const fs = require("fs");
const fsPromises = require("fs").promises;
const path = require("path");
const os = require("os");

jest.mock("consola");
jest.mock("../../../lib/api/sfApi");

const SF = require("../../../lib/api/sfApi");
const consola = require("consola");
const toolkit = require("../../../index");
const errorUtils = require("../../../lib/utils/errorUtils");

describe("create-account-template", () => {
  let tempDir;
  let originalCwd;

  let originalExit;

  beforeEach(async () => {
    jest.clearAllMocks();
    errorUtils.resetDutchDisabledWarnings();

    tempDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), "sf-cli-test-"));

    originalCwd = process.cwd();
    process.chdir(tempDir);

    originalExit = process.exit;
    process.exit = jest.fn();

    consola.success = jest.fn();
    consola.error = jest.fn();
    consola.info = jest.fn();
    consola.log = jest.fn();
    consola.warn = jest.fn();
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    process.exit = originalExit;
    await fsPromises.rm(tempDir, { recursive: true, force: true });
  });

  describe("newAccountTemplate", () => {
    it("should create account template and store new id on success", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });

      SF.findAccountTemplateByName.mockResolvedValue(null);
      SF.createAccountTemplate.mockResolvedValue({
        status: 201,
        data: { id: 99003, name_nl: "account_1" },
      });

      await toolkit.newAccountTemplate("firm", "2000", "account_1");

      expect(SF.createAccountTemplate).toHaveBeenCalledWith("firm", "2000", expect.any(Object));
      expect(consola.success).toHaveBeenCalledWith(expect.stringContaining("account_1"));
      expect(consola.warn).not.toHaveBeenCalledWith(expect.stringContaining("Dutch disabled"));

      const configPath = path.join(tempDir, "account_templates", "account_1", "config.json");
      const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
      expect(config.id["2000"]).toBe(99003);
    });

    it("should store the new id under the local name when the response omits name_nl", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });

      SF.findAccountTemplateByName.mockResolvedValue(null);
      SF.createAccountTemplate.mockResolvedValue({
        status: 201,
        data: { id: 99003, name_en: "English name" },
      });

      await toolkit.newAccountTemplate("firm", "2000", "account_1");

      expect(SF.findAccountTemplateByName).toHaveBeenCalledWith("firm", "2000", "account_1");
      expect(SF.createAccountTemplate).toHaveBeenCalledWith("firm", "2000", expect.objectContaining({ name_nl: "account_1" }));
      expect(consola.success).toHaveBeenCalledWith(expect.stringContaining('"account_1" created'));
      expect(consola.warn).toHaveBeenCalledWith(expect.stringContaining("firm 2000 has Dutch disabled. The change was saved"));
      const configPath = path.join(tempDir, "account_templates", "account_1", "config.json");
      const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
      expect(config.id["2000"]).toBe(99003);
    });

    it("should stop with the enable-Dutch message instead of creating a duplicate when Dutch is disabled", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });
      const originalExitCode = process.exitCode;

      SF.findAccountTemplateByName.mockResolvedValue({ dutchDisabled: true });
      const configPath = path.join(tempDir, "account_templates", "account_1", "config.json");
      const configBefore = fs.readFileSync(configPath, "utf8");

      await toolkit.newAccountTemplate("firm", "2000", "account_1");

      expect(SF.findAccountTemplateByName).toHaveBeenCalledWith("firm", "2000", "account_1");
      expect(SF.createAccountTemplate).not.toHaveBeenCalled();
      expect(fs.readFileSync(configPath, "utf8")).toBe(configBefore);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining('Account template "account_1": firm 2000 has Dutch disabled'));
      expect(process.exitCode).toBe(1);
      process.exitCode = originalExitCode;
    });

    it("should report failure and set a non-zero exit code when creation is rejected", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });
      const originalExitCode = process.exitCode;

      SF.findAccountTemplateByName.mockResolvedValue(null);
      SF.createAccountTemplate.mockResolvedValue(undefined);

      await toolkit.newAccountTemplate("firm", "2000", "account_1");

      expect(SF.createAccountTemplate).toHaveBeenCalledWith("firm", "2000", expect.objectContaining({ name_nl: "account_1" }));
      const config = JSON.parse(fs.readFileSync(path.join(tempDir, "account_templates", "account_1", "config.json"), "utf8"));
      expect(config.id["2000"]).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith("Account template creation failed: account_1");
      expect(process.exitCode).toBe(1);
      process.exitCode = originalExitCode;
    });

    it("should skip creation when account template already exists remotely", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });

      SF.findAccountTemplateByName.mockResolvedValue({ id: 1101, name_nl: "account_1" });

      await toolkit.newAccountTemplate("firm", "1001", "account_1");

      expect(SF.createAccountTemplate).not.toHaveBeenCalled();
      expect(consola.warn).toHaveBeenCalledWith(expect.stringContaining("already exists"));
    });
  });
});
