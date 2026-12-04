const fs = require("fs");
const fsPromises = require("fs").promises;
const path = require("path");
const os = require("os");

jest.mock("consola");
jest.mock("../../../lib/api/sfApi");

const SF = require("../../../lib/api/sfApi");
const consola = require("consola");
const toolkit = require("../../../index");

describe("get-export-file-id", () => {
  let tempDir;
  let originalCwd;

  let originalExit;

  beforeEach(async () => {
    jest.clearAllMocks();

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

  describe("getTemplateId for exportFile", () => {
    it("should store the export file id and return true when found", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });

      SF.findExportFileByName.mockResolvedValue({ id: 99006, name_nl: "export_1" });

      const result = await toolkit.getTemplateId("firm", "2000", "exportFile", "export_1");

      expect(result).toBe(true);
      expect(SF.findExportFileByName).toHaveBeenCalledWith("firm", "2000", "export_1");
      expect(consola.success).toHaveBeenCalledWith(expect.stringContaining("export_1"));

      const configPath = path.join(tempDir, "export_files", "export_1", "config.json");
      const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
      expect(config.id["2000"]).toBe(99006);
    });

    it("should warn and return false when export file not found", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });

      SF.findExportFileByName.mockResolvedValue(null);

      const result = await toolkit.getTemplateId("firm", "1001", "exportFile", "export_1");

      expect(result).toBe(false);
      expect(consola.warn).toHaveBeenCalledWith(expect.stringContaining("export_1"));
    });

    it("should show the enable-Dutch message and return false when Dutch is disabled", async () => {
      const fixturesPath = path.join(__dirname, "../../../fixtures/market-repo");
      await fsPromises.cp(fixturesPath, tempDir, { recursive: true });
      const originalExitCode = process.exitCode;

      SF.findExportFileByName.mockResolvedValue({ dutchDisabled: true });
      const configPath = path.join(tempDir, "export_files", "export_1", "config.json");
      const configBefore = fs.readFileSync(configPath, "utf8");

      const result = await toolkit.getTemplateId("firm", "1001", "exportFile", "export_1");

      expect(result).toBe(false);
      expect(SF.findExportFileByName).toHaveBeenCalledWith("firm", "1001", "export_1");
      expect(fs.readFileSync(configPath, "utf8")).toBe(configBefore);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("Export file export_1: firm 1001 has Dutch disabled"));
      expect(process.exitCode).toBe(1);
      process.exitCode = originalExitCode;
    });
  });
});
