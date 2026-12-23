const fs = require("fs");
const os = require("os");
const path = require("path");
const fsUtils = require("../../../lib/utils/fsUtils");

jest.mock("consola");

const { consola } = require("consola");

describe("fsUtils", () => {
  let tempDir;
  let originalCwd;

  beforeEach(() => {
    jest.clearAllMocks();
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "sf-cli-test-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  // ─── createFolder ─────────────────────────────────────────────────────────

  describe("createFolder", () => {
    it("should create a folder when it does not exist", () => {
      const folderPath = path.join(tempDir, "new_folder");
      expect(fs.existsSync(folderPath)).toBe(false);

      fsUtils.createFolder(folderPath);

      expect(fs.existsSync(folderPath)).toBe(true);
      expect(fs.statSync(folderPath).isDirectory()).toBe(true);
    });

    it("should be a no-op when the folder already exists", () => {
      const folderPath = path.join(tempDir, "existing_folder");
      fs.mkdirSync(folderPath);
      fs.writeFileSync(path.join(folderPath, "marker.txt"), "content");

      expect(() => fsUtils.createFolder(folderPath)).not.toThrow();
      expect(fs.existsSync(path.join(folderPath, "marker.txt"))).toBe(true);
    });
  });

  // ─── createTemplateFolders ────────────────────────────────────────────────

  describe("createTemplateFolders", () => {
    it("should create main + text_parts + tests subdir when testFolder=true", () => {
      fsUtils.createTemplateFolders("reconciliationText", "test_handle", true);

      expect(fs.existsSync(path.join(tempDir, "reconciliation_texts", "test_handle"))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, "reconciliation_texts", "test_handle", "text_parts"))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, "reconciliation_texts", "test_handle", "tests"))).toBe(true);
    });

    it("should create main + text_parts but NOT tests when testFolder=false", () => {
      fsUtils.createTemplateFolders("exportFile", "test_export", false);

      expect(fs.existsSync(path.join(tempDir, "export_files", "test_export"))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, "export_files", "test_export", "text_parts"))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, "export_files", "test_export", "tests"))).toBe(false);
    });

    it("should default testFolder to true", () => {
      fsUtils.createTemplateFolders("accountTemplate", "my_account");

      expect(fs.existsSync(path.join(tempDir, "account_templates", "my_account", "tests"))).toBe(true);
    });
  });

  // ─── createSharedPartFolders ──────────────────────────────────────────────

  describe("createSharedPartFolders", () => {
    it("should create only the root folder for shared part", () => {
      fsUtils.createSharedPartFolders("my_shared_part");

      expect(fs.existsSync(path.join(tempDir, "shared_parts", "my_shared_part"))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, "shared_parts", "my_shared_part", "text_parts"))).toBe(false);
    });
  });

  // ─── createLiquidTestYaml ─────────────────────────────────────────────────

  describe("createLiquidTestYaml (via createLiquidTestFiles)", () => {
    it("should write YAML file if it does not exist", () => {
      fsUtils.createTemplateFolders("reconciliationText", "my_template", true);
      const yamlPath = path.join(tempDir, "reconciliation_texts", "my_template", "tests", "my_template_liquid_test.yml");

      expect(fs.existsSync(yamlPath)).toBe(false);
      fsUtils.createLiquidTestFiles("reconciliationText", "my_template", "# Test content");
      expect(fs.existsSync(yamlPath)).toBe(true);
      expect(fs.readFileSync(yamlPath, "utf-8")).toBe("# Test content");
    });

    it("should skip writing YAML file if it already exists", () => {
      fsUtils.createTemplateFolders("reconciliationText", "my_template", true);
      const yamlPath = path.join(tempDir, "reconciliation_texts", "my_template", "tests", "my_template_liquid_test.yml");
      fs.writeFileSync(yamlPath, "# Existing content");

      fsUtils.createLiquidTestFiles("reconciliationText", "my_template", "# New content");

      expect(fs.readFileSync(yamlPath, "utf-8")).toBe("# Existing content");
    });
  });

  // ─── createLiquidTestReadme ───────────────────────────────────────────────

  describe("createLiquidTestReadme (via createLiquidTestFiles)", () => {
    it("should write README.md if it does not exist", () => {
      fsUtils.createTemplateFolders("reconciliationText", "my_template", true);
      const readmePath = path.join(tempDir, "reconciliation_texts", "my_template", "tests", "README.md");

      expect(fs.existsSync(readmePath)).toBe(false);
      fsUtils.createLiquidTestFiles("reconciliationText", "my_template", "# Test content");
      expect(fs.existsSync(readmePath)).toBe(true);
    });

    it("should skip writing README.md if it already exists", () => {
      fsUtils.createTemplateFolders("reconciliationText", "my_template", true);
      const readmePath = path.join(tempDir, "reconciliation_texts", "my_template", "tests", "README.md");
      fs.writeFileSync(readmePath, "Existing readme");

      fsUtils.createLiquidTestFiles("reconciliationText", "my_template", "# Test content");

      expect(fs.readFileSync(readmePath, "utf-8")).toBe("Existing readme");
    });
  });

  // ─── createTemplateFiles ──────────────────────────────────────────────────

  describe("createTemplateFiles", () => {
    it("should write main.liquid and text part files", () => {
      fsUtils.createTemplateFolders("reconciliationText", "test_handle", true);

      fsUtils.createTemplateFiles(
        "reconciliationText",
        "test_handle",
        "Main liquid content",
        { part_1: "Part 1 content", part_2: "Part 2 content" }
      );

      const mainPath = path.join(tempDir, "reconciliation_texts", "test_handle", "main.liquid");
      const part1Path = path.join(tempDir, "reconciliation_texts", "test_handle", "text_parts", "part_1.liquid");
      const part2Path = path.join(tempDir, "reconciliation_texts", "test_handle", "text_parts", "part_2.liquid");

      expect(fs.readFileSync(mainPath, "utf-8")).toBe("Main liquid content");
      expect(fs.readFileSync(part1Path, "utf-8")).toBe("Part 1 content");
      expect(fs.readFileSync(part2Path, "utf-8")).toBe("Part 2 content");
    });

    it("should skip text parts with empty name", () => {
      fsUtils.createTemplateFolders("reconciliationText", "test_handle", true);

      fsUtils.createTemplateFiles(
        "reconciliationText",
        "test_handle",
        "Main content",
        { "": "empty name part", valid_part: "valid content" }
      );

      const validPartPath = path.join(tempDir, "reconciliation_texts", "test_handle", "text_parts", "valid_part.liquid");
      const emptyPartPath = path.join(tempDir, "reconciliation_texts", "test_handle", "text_parts", ".liquid");

      expect(fs.existsSync(validPartPath)).toBe(true);
      expect(fs.existsSync(emptyPartPath)).toBe(false);
    });
  });

  // ─── createLiquidFile ─────────────────────────────────────────────────────

  describe("createLiquidFile", () => {
    it("should write a single liquid file at the given relative path", () => {
      const dirPath = path.join(tempDir, "reconciliation_texts", "test_handle");
      fs.mkdirSync(dirPath, { recursive: true });

      fsUtils.createLiquidFile(dirPath, "main", "My liquid content");

      const filePath = path.join(dirPath, "main.liquid");
      expect(fs.existsSync(filePath)).toBe(true);
      expect(fs.readFileSync(filePath, "utf-8")).toBe("My liquid content");
    });
  });

  // ─── writeConfig / readConfig ─────────────────────────────────────────────

  describe("writeConfig", () => {
    it("should write a config.json file with formatted JSON", () => {
      const dirPath = path.join(tempDir, "reconciliation_texts", "test_handle");
      fs.mkdirSync(dirPath, { recursive: true });

      const config = { id: { 100: 12345 }, handle: "test_handle" };
      fsUtils.writeConfig("reconciliationText", "test_handle", config);

      const configPath = path.join(dirPath, "config.json");
      expect(fs.existsSync(configPath)).toBe(true);
      const written = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      expect(written).toEqual(config);
    });
  });

  describe("readConfig", () => {
    it("should read and parse an existing config.json", () => {
      const dirPath = path.join(tempDir, "reconciliation_texts", "test_handle");
      fs.mkdirSync(dirPath, { recursive: true });
      const config = { id: { 100: 12345 }, handle: "test_handle" };
      fs.writeFileSync(path.join(dirPath, "config.json"), JSON.stringify(config));

      const result = fsUtils.readConfig("reconciliationText", "test_handle");

      expect(result).toMatchObject({ id: { 100: 12345 }, handle: "test_handle" });
    });

    it("should create config.json with defaults and return it when missing", () => {
      const result = fsUtils.readConfig("reconciliationText", "new_handle");

      expect(result).toHaveProperty("id");
      expect(result).toHaveProperty("partner_id");
      expect(result.handle).toBe("new_handle");
    });
  });

  // ─── configExists ─────────────────────────────────────────────────────────

  describe("configExists", () => {
    it("should return true when config.json exists", () => {
      const dirPath = path.join(tempDir, "reconciliation_texts", "existing_template");
      fs.mkdirSync(dirPath, { recursive: true });
      fs.writeFileSync(path.join(dirPath, "config.json"), "{}");

      expect(fsUtils.configExists("reconciliationText", "existing_template")).toBe(true);
    });

    it("should return false when config.json does not exist", () => {
      expect(fsUtils.configExists("reconciliationText", "missing_template")).toBe(false);
    });
  });

  // ─── setTemplateId / getTemplateId ────────────────────────────────────────

  describe("setTemplateId", () => {
    it("should set the template id for firm type", () => {
      const config = { id: {}, partner_id: {} };
      fsUtils.setTemplateId("firm", "100", config, 99999);
      expect(config.id["100"]).toBe(99999);
    });

    it("should set the template id for partner type", () => {
      const config = { id: {}, partner_id: {} };
      fsUtils.setTemplateId("partner", "25", config, 77777);
      expect(config.partner_id["25"]).toBe(77777);
    });

    it("should throw for invalid type", () => {
      const config = { id: {}, partner_id: {} };
      expect(() => fsUtils.setTemplateId("invalid", "100", config, 123)).toThrow();
    });
  });

  describe("getTemplateId", () => {
    it("should return firm template id", () => {
      const config = { id: { 100: 55555 }, partner_id: {} };
      expect(fsUtils.getTemplateId("firm", "100", config)).toBe(55555);
    });

    it("should return partner template id", () => {
      const config = { id: {}, partner_id: { 25: 44444 } };
      expect(fsUtils.getTemplateId("partner", "25", config)).toBe(44444);
    });

    it("should return undefined when id is not set", () => {
      const config = { id: {}, partner_id: {} };
      expect(fsUtils.getTemplateId("firm", "100", config)).toBeUndefined();
    });

    it("should throw for invalid type", () => {
      const config = { id: {}, partner_id: {} };
      expect(() => fsUtils.getTemplateId("invalid", "100", config)).toThrow();
    });
  });

  // ─── findHandleByID ───────────────────────────────────────────────────────

  describe("findHandleByID", () => {
    it("should return the handle when a matching firm id is found", () => {
      // Create a reconciliation text with a config containing a known id
      const dirPath = path.join(tempDir, "reconciliation_texts", "target_handle");
      fs.mkdirSync(dirPath, { recursive: true });
      const config = { id: { 100: 99999 }, partner_id: {}, handle: "target_handle" };
      fs.writeFileSync(path.join(dirPath, "config.json"), JSON.stringify(config));

      const result = fsUtils.findHandleByID("firm", "100", "reconciliationText", 99999);

      expect(result).toBe("target_handle");
    });

    it("should return undefined when no matching template is found", () => {
      const result = fsUtils.findHandleByID("firm", "100", "reconciliationText", 9999999);
      expect(result).toBeUndefined();
    });

    it("should return the name_nl for account templates when id matches", () => {
      const dirPath = path.join(tempDir, "account_templates", "test_account");
      fs.mkdirSync(dirPath, { recursive: true });
      const config = { id: { 100: 88888 }, partner_id: {}, name_nl: "test_account" };
      fs.writeFileSync(path.join(dirPath, "config.json"), JSON.stringify(config));

      const result = fsUtils.findHandleByID("firm", "100", "accountTemplate", 88888);

      expect(result).toBe("test_account");
    });
  });

  // ─── getAllTemplatesOfAType ────────────────────────────────────────────────

  describe("getAllTemplatesOfAType", () => {
    it("should return all template handles for reconciliationText when configs exist", () => {
      const templates = ["template_a", "template_b", "template_c"];
      for (const handle of templates) {
        const dirPath = path.join(tempDir, "reconciliation_texts", handle);
        fs.mkdirSync(dirPath, { recursive: true });
        fs.writeFileSync(path.join(dirPath, "config.json"), JSON.stringify({ handle }));
      }

      const result = fsUtils.getAllTemplatesOfAType("reconciliationText");

      expect(result).toHaveLength(3);
      expect(result).toEqual(expect.arrayContaining(templates));
    });

    it("should return empty array when no templates folder exists", () => {
      const result = fsUtils.getAllTemplatesOfAType("exportFile");
      expect(result).toEqual([]);
    });

    it("should skip directories without config.json", () => {
      const dirPath = path.join(tempDir, "reconciliation_texts", "no_config_template");
      fs.mkdirSync(dirPath, { recursive: true });
      // No config.json written

      const result = fsUtils.getAllTemplatesOfAType("reconciliationText");

      expect(result).toEqual([]);
    });

    it("should throw for invalid template type", () => {
      expect(() => fsUtils.getAllTemplatesOfAType("invalidType")).toThrow();
    });
  });

  // ─── listExistingFiles ────────────────────────────────────────────────────

  describe("listExistingFiles", () => {
    const writeFile = (relativePath) => {
      const filePath = path.join(tempDir, relativePath);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, "content\n");
      return fs.realpathSync(filePath);
    };

    it("should list a file whose name holds a dot by its last extension", () => {
      const dotted = writeFile("reconciliation_texts/Belcotax - on - web (forms 281.50)/template_info/Belcotax - on - web (forms 281.50).md");
      const plain = writeFile("reconciliation_texts/handle_1/template_info/handle_1.md");
      writeFile("reconciliation_texts/handle_1/main.liquid");
      writeFile("reconciliation_texts/handle_1/notes.md.bak");

      const result = fsUtils.listExistingFiles("md").map((filePath) => fs.realpathSync(filePath));

      expect(result).toHaveLength(2);
      expect(result).toEqual(expect.arrayContaining([dotted, plain]));
    });
  });

  // ─── getTemplateFolderPath ────────────────────────────────────────────────

  describe("FOLDERS (getTemplateFolderPath equivalent)", () => {
    it("should have correct folder names for all template types", () => {
      expect(fsUtils.FOLDERS.reconciliationText).toBe("reconciliation_texts");
      expect(fsUtils.FOLDERS.sharedPart).toBe("shared_parts");
      expect(fsUtils.FOLDERS.exportFile).toBe("export_files");
      expect(fsUtils.FOLDERS.accountTemplate).toBe("account_templates");
    });
  });

  // ─── createConfigIfMissing ────────────────────────────────────────────────

  describe("createConfigIfMissing", () => {
    it("should create a default config for reconciliationText when missing", () => {
      fsUtils.createConfigIfMissing("reconciliationText", "new_recon");

      const configPath = path.join(tempDir, "reconciliation_texts", "new_recon", "config.json");
      expect(fs.existsSync(configPath)).toBe(true);

      const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      expect(config.handle).toBe("new_recon");
      expect(config.id).toEqual({});
      expect(config.partner_id).toEqual({});
      expect(config.reconciliation_type).toBe("only_reconciled_with_data");
    });

    it("should create a default config for sharedPart when missing", () => {
      fsUtils.createConfigIfMissing("sharedPart", "new_shared");

      const configPath = path.join(tempDir, "shared_parts", "new_shared", "config.json");
      expect(fs.existsSync(configPath)).toBe(true);
      const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      expect(config.name).toBe("new_shared");
    });

    it("should create a default config for exportFile when missing", () => {
      fsUtils.createConfigIfMissing("exportFile", "new_export");

      const configPath = path.join(tempDir, "export_files", "new_export", "config.json");
      expect(fs.existsSync(configPath)).toBe(true);
      const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      expect(config.name_nl).toBe("new_export");
      expect(config.encoding).toBe("UTF-8");
    });

    it("should create a default config for accountTemplate when missing", () => {
      fsUtils.createConfigIfMissing("accountTemplate", "new_account");

      const configPath = path.join(tempDir, "account_templates", "new_account", "config.json");
      expect(fs.existsSync(configPath)).toBe(true);
      const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      expect(config.name_nl).toBe("new_account");
      expect(config.account_range).toBe(null);
    });

    it("should not overwrite an existing config", () => {
      const dirPath = path.join(tempDir, "reconciliation_texts", "existing_handle");
      fs.mkdirSync(dirPath, { recursive: true });
      const existingConfig = { id: { 100: 12345 }, custom: "value" };
      fs.writeFileSync(path.join(dirPath, "config.json"), JSON.stringify(existingConfig));

      fsUtils.createConfigIfMissing("reconciliationText", "existing_handle");

      const config = JSON.parse(fs.readFileSync(path.join(dirPath, "config.json"), "utf-8"));
      expect(config.custom).toBe("value");
      expect(config.id[100]).toBe(12345);
    });
  });

  // ─── path helpers ─────────────────────────────────────────────────────────

  describe("isAbsentOrEmptyDir", () => {
    it("should be true for a missing path or an empty directory", () => {
      expect(fsUtils.isAbsentOrEmptyDir(path.join(tempDir, "missing"))).toBe(true);
      fs.mkdirSync(path.join(tempDir, "empty"));
      expect(fsUtils.isAbsentOrEmptyDir(path.join(tempDir, "empty"))).toBe(true);
    });

    it("should be false for a directory with files, or a file", () => {
      fs.mkdirSync(path.join(tempDir, "full"));
      fs.writeFileSync(path.join(tempDir, "full", "a.txt"), "a");
      expect(fsUtils.isAbsentOrEmptyDir(path.join(tempDir, "full"))).toBe(false);
      expect(fsUtils.isAbsentOrEmptyDir(path.join(tempDir, "full", "a.txt"))).toBe(false);
    });

    it("should throw for a path under a regular file instead of calling it absent", () => {
      fs.writeFileSync(path.join(tempDir, "results.zip"), "zip");
      expect(() => fsUtils.isAbsentOrEmptyDir(path.join(tempDir, "results.zip", "out"))).toThrow(/ENOTDIR/);
    });
  });

  describe("isDirectory", () => {
    it("should be true for a directory and false for a file or a missing path", () => {
      fs.writeFileSync(path.join(tempDir, "a.txt"), "a");
      expect(fsUtils.isDirectory(tempDir)).toBe(true);
      expect(fsUtils.isDirectory(path.join(tempDir, "a.txt"))).toBe(false);
      expect(fsUtils.isDirectory(path.join(tempDir, "missing"))).toBe(false);
    });
  });

  describe("isSameOrInside", () => {
    it("should treat the same path and any descendant as inside", () => {
      expect(fsUtils.isSameOrInside("/a/b", "/a/b")).toBe(true);
      expect(fsUtils.isSameOrInside("/a/b/c/d.json", "/a/b")).toBe(true);
      expect(fsUtils.isSameOrInside("/a/b/..cache", "/a/b")).toBe(true);
      expect(fsUtils.isSameOrInside("/x", "/")).toBe(true);
    });

    it("should treat siblings and parents as outside", () => {
      expect(fsUtils.isSameOrInside("/a/bc", "/a/b")).toBe(false);
      expect(fsUtils.isSameOrInside("/a", "/a/b")).toBe(false);
      expect(fsUtils.isSameOrInside("/a/c", "/a/b")).toBe(false);
    });
  });

  describe("isSameFile", () => {
    it("should match equal paths, even when neither exists", () => {
      expect(fsUtils.isSameFile("out.json", path.join(process.cwd(), "out.json"))).toBe(true);
    });

    it("should match a hard link to the same file", () => {
      fs.writeFileSync(path.join(tempDir, "a.zip"), "zip");
      fs.linkSync(path.join(tempDir, "a.zip"), path.join(tempDir, "b.zip"));
      expect(fsUtils.isSameFile(path.join(tempDir, "a.zip"), path.join(tempDir, "b.zip"))).toBe(true);
    });

    it("should not match two different files", () => {
      fs.writeFileSync(path.join(tempDir, "a.zip"), "zip");
      fs.writeFileSync(path.join(tempDir, "b.zip"), "zip");
      expect(fsUtils.isSameFile(path.join(tempDir, "a.zip"), path.join(tempDir, "b.zip"))).toBe(false);
    });
  });

  describe("writeFileAtomic", () => {
    it("should replace the file's contents and leave no temp file behind", () => {
      const filePath = path.join(tempDir, "out.json");
      fs.writeFileSync(filePath, "old");
      fsUtils.writeFileAtomic(filePath, "new");
      expect(fs.readFileSync(filePath, "utf8")).toBe("new");
      expect(fs.readdirSync(tempDir)).toEqual(["out.json"]);
    });

    it("should leave the existing file and no temp file when the write fails", () => {
      const filePath = path.join(tempDir, "out.json");
      fs.writeFileSync(filePath, "old");
      const renameSpy = jest.spyOn(fs, "renameSync").mockImplementation(() => {
        throw new Error("EXDEV");
      });
      try {
        expect(() => fsUtils.writeFileAtomic(filePath, "new")).toThrow("EXDEV");
      } finally {
        renameSpy.mockRestore();
      }
      expect(fs.readFileSync(filePath, "utf8")).toBe("old");
      expect(fs.readdirSync(tempDir)).toEqual(["out.json"]);
    });

    it("should write through a symlink to its target and keep the file's mode", () => {
      const target = path.join(tempDir, "results.zip");
      const link = path.join(tempDir, "link.zip");
      fs.writeFileSync(target, "old");
      fs.chmodSync(target, 0o640);
      fs.symlinkSync(target, link);

      fsUtils.writeFileAtomic(link, "new");

      expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
      expect(fs.readFileSync(target, "utf8")).toBe("new");
      expect(fs.statSync(target).mode & 0o777).toBe(0o640);
    });

    it("should write straight to a device instead of replacing it", () => {
      expect(() => fsUtils.writeFileAtomic("/dev/null", "x")).not.toThrow();
      expect(fs.statSync("/dev/null").isCharacterDevice()).toBe(true);
    });

    it("should create missing parent directories", () => {
      const filePath = path.join(tempDir, "nested", "out.json");
      fsUtils.writeFileAtomic(filePath, "new");
      expect(fs.readFileSync(filePath, "utf8")).toBe("new");
    });
  });

  describe("writeDirectoryAtomic", () => {
    it("should write every file into an absent or empty directory", () => {
      const dir = path.join(tempDir, "out");
      fs.mkdirSync(dir);
      fsUtils.writeDirectoryAtomic(dir, [{ relPath: path.join("a", "view.html"), contents: "a" }]);
      expect(fs.readFileSync(path.join(dir, "a", "view.html"), "utf8")).toBe("a");
      expect(fs.readdirSync(tempDir)).toEqual(["out"]);
    });

    it("should leave nothing behind when a write fails", () => {
      const dir = path.join(tempDir, "out");
      const writeSpy = jest.spyOn(fs, "writeFileSync").mockImplementationOnce(() => {
        throw new Error("ENOSPC");
      });
      try {
        expect(() => fsUtils.writeDirectoryAtomic(dir, [{ relPath: "a.html", contents: "a" }])).toThrow("ENOSPC");
      } finally {
        writeSpy.mockRestore();
      }
      expect(fs.readdirSync(tempDir)).toEqual([]);
    });
  });

  describe("writeDirectoryAtomic into an existing empty directory", () => {
    it("should keep the directory itself (it may be a mount point or the cwd)", () => {
      const dir = path.join(tempDir, "out");
      fs.mkdirSync(dir);
      const { ino } = fs.statSync(dir);
      fsUtils.writeDirectoryAtomic(dir, [{ relPath: path.join("a", "view.html"), contents: "a" }]);
      expect(fs.statSync(dir).ino).toBe(ino);
      expect(fs.readdirSync(dir)).toEqual(["a"]);
    });

    it("should undo a partial move when a later rename fails", () => {
      const dir = path.join(tempDir, "out");
      fs.mkdirSync(dir);
      const realRename = fs.renameSync;
      let calls = 0;
      const renameSpy = jest.spyOn(fs, "renameSync").mockImplementation((from, to) => {
        calls += 1;
        if (calls === 2) throw new Error("EACCES");
        return realRename(from, to);
      });
      try {
        expect(() =>
          fsUtils.writeDirectoryAtomic(dir, [
            { relPath: "a.html", contents: "a" },
            { relPath: "b.html", contents: "b" },
          ])
        ).toThrow("EACCES");
      } finally {
        renameSpy.mockRestore();
      }
      expect(fs.readdirSync(dir)).toEqual([]);
    });

    it("should refuse a symlinked output directory with a clear reason", () => {
      fs.mkdirSync(path.join(tempDir, "real"));
      fs.symlinkSync(path.join(tempDir, "real"), path.join(tempDir, "link"));
      expect(() => fsUtils.isAbsentOrEmptyDir(path.join(tempDir, "link"))).toThrow(/symbolic link/);
    });

    it("should not treat a user's own .staging-* entry as a leftover", () => {
      const dir = path.join(tempDir, "out");
      fs.mkdirSync(path.join(dir, ".staging-mine"), { recursive: true });
      expect(fsUtils.isAbsentOrEmptyDir(dir)).toBe(false);
    });

    it("should clear a staging directory an interrupted fill left behind", () => {
      const dir = path.join(tempDir, "out");
      fs.mkdirSync(path.join(dir, ".silverfin-staging-Ab12Cd"), { recursive: true });
      expect(fsUtils.isAbsentOrEmptyDir(dir)).toBe(true);
      fsUtils.writeDirectoryAtomic(dir, [{ relPath: "a.html", contents: "a" }]);
      expect(fs.readdirSync(dir)).toEqual(["a.html"]);
    });

    it("should fill the directory the kernel resolves to, and never overwrite what is there", () => {
      fs.mkdirSync(path.join(tempDir, "real", "inner"), { recursive: true });
      fs.mkdirSync(path.join(tempDir, "new"));
      fs.writeFileSync(path.join(tempDir, "new", "a.html"), "keep me");
      fs.symlinkSync(path.join(tempDir, "real", "inner"), path.join(tempDir, "link"));
      // link/../new is real/new to the kernel, not tempDir/new
      fsUtils.writeDirectoryAtomic(`${tempDir}${path.sep}link${path.sep}..${path.sep}new`, [{ relPath: "a.html", contents: "a" }]);
      expect(fs.readFileSync(path.join(tempDir, "new", "a.html"), "utf8")).toBe("keep me");
      expect(fs.readFileSync(path.join(tempDir, "real", "new", "a.html"), "utf8")).toBe("a");
    });

    it("should refuse to fill a directory that is not empty", () => {
      const dir = path.join(tempDir, "out");
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "x.html"), "x");
      expect(() => fsUtils.writeDirectoryAtomic(dir, [{ relPath: "a.html", contents: "a" }])).toThrow(/not an empty directory/);
      expect(fs.readdirSync(dir)).toEqual(["x.html"]);
    });

    it("should refuse a path that leaves the directory", () => {
      const dir = path.join(tempDir, "out");
      expect(() => fsUtils.writeDirectoryAtomic(dir, [{ relPath: path.join("..", "escaped.html"), contents: "x" }])).toThrow(/outside/);
      expect(fs.readdirSync(tempDir)).toEqual([]);
    });
  });

  describe("copyDirectory", () => {
    it("should leave nothing behind when the copy fails", () => {
      fs.mkdirSync(path.join(tempDir, "src"));
      const cpSpy = jest.spyOn(fs, "cpSync").mockImplementationOnce(() => {
        throw new Error("ENOSPC");
      });
      try {
        expect(() => fsUtils.copyDirectory(path.join(tempDir, "src"), path.join(tempDir, "dest"))).toThrow("ENOSPC");
      } finally {
        cpSpy.mockRestore();
      }
      expect(fs.readdirSync(tempDir)).toEqual(["src"]);
    });

    it("should copy a tree into a destination whose parent does not exist yet", () => {
      fs.mkdirSync(path.join(tempDir, "src", "sub"), { recursive: true });
      fs.writeFileSync(path.join(tempDir, "src", "sub", "a.txt"), "a");
      fsUtils.copyDirectory(path.join(tempDir, "src"), path.join(tempDir, "x", "dest"));
      expect(fs.readFileSync(path.join(tempDir, "x", "dest", "sub", "a.txt"), "utf8")).toBe("a");
    });
  });

  describe("followSymlinks", () => {
    it("should resolve a relative link from its real directory, like the kernel", () => {
      fs.mkdirSync(path.join(tempDir, "real", "sub"), { recursive: true });
      fs.symlinkSync(path.join(tempDir, "real", "sub"), path.join(tempDir, "alias"));
      fs.symlinkSync(path.join("..", "target.json"), path.join(tempDir, "real", "sub", "link.json"));
      expect(fsUtils.followSymlinks(path.join(tempDir, "alias", "link.json"))).toBe(path.join(fs.realpathSync(tempDir), "real", "target.json"));
    });

    it("should resolve `..` after a symlinked directory the way the kernel does", () => {
      fs.mkdirSync(path.join(tempDir, "a", "b"), { recursive: true });
      fs.symlinkSync(path.join(tempDir, "a", "b"), path.join(tempDir, "linkdir"));
      // Not path.join: it would collapse the `..` before the call
      expect(fsUtils.followSymlinks(`${tempDir}${path.sep}linkdir${path.sep}..${path.sep}out.json`)).toBe(path.join(fs.realpathSync(tempDir), "a", "out.json"));
    });

    it("should follow a dangling symlink to where a write would land", () => {
      const link = path.join(tempDir, "link.json");
      fs.symlinkSync(path.join(tempDir, "missing.json"), link);
      expect(fsUtils.followSymlinks(link)).toBe(path.join(fs.realpathSync(tempDir), "missing.json"));
    });

    it("should resolve `..` inside a dangling link's own target the way the kernel does", () => {
      fs.mkdirSync(path.join(tempDir, "a", "b"), { recursive: true });
      fs.symlinkSync(path.join(tempDir, "a", "b"), path.join(tempDir, "linkdir"));
      fs.symlinkSync(`linkdir${path.sep}..${path.sep}x.json`, path.join(tempDir, "out.json"));
      expect(fsUtils.followSymlinks(path.join(tempDir, "out.json"))).toBe(path.join(fs.realpathSync(tempDir), "a", "x.json"));
    });
  });

  describe("isRegularFileOrAbsent", () => {
    it("should accept a missing path or a regular file, and refuse a symlink, directory or device", () => {
      fs.writeFileSync(path.join(tempDir, "a.json"), "a");
      fs.symlinkSync(path.join(tempDir, "a.json"), path.join(tempDir, "link.json"));
      expect(fsUtils.isRegularFileOrAbsent(path.join(tempDir, "missing.json"))).toBe(true);
      expect(fsUtils.isRegularFileOrAbsent(path.join(tempDir, "a.json"))).toBe(true);
      expect(fsUtils.isRegularFileOrAbsent(path.join(tempDir, "link.json"))).toBe(false);
      expect(fsUtils.isRegularFileOrAbsent(tempDir)).toBe(false);
      expect(fsUtils.isRegularFileOrAbsent("/dev/null")).toBe(false);
    });
  });

  describe("removeFileThroughSymlinks", () => {
    it("should remove a regular file and leave a device alone", () => {
      const filePath = path.join(tempDir, "old.json");
      fs.writeFileSync(filePath, "old");
      fsUtils.removeFileThroughSymlinks(filePath);
      expect(fs.existsSync(filePath)).toBe(false);
      expect(() => fsUtils.removeFileThroughSymlinks("/dev/null")).not.toThrow();
      expect(fs.existsSync("/dev/null")).toBe(true);
    });
  });

  describe("readFileIfPresent", () => {
    it("should return the contents of a file, and null for a directory or a missing path", () => {
      fs.writeFileSync(path.join(tempDir, "a.html"), "a");
      fs.mkdirSync(path.join(tempDir, "dir.html"));
      expect(fsUtils.readFileIfPresent(path.join(tempDir, "a.html")).toString()).toBe("a");
      expect(fsUtils.readFileIfPresent(path.join(tempDir, "dir.html"))).toBeNull();
      expect(fsUtils.readFileIfPresent(path.join(tempDir, "missing.html"))).toBeNull();
    });
  });

  // ─── getAllWorkflowHandles ─────────────────────────────────────────────────

  describe("getAllWorkflowHandles", () => {
    const writeWorkflowFile = (fileName, content) => {
      const workflowsPath = path.join(tempDir, "workflows");
      fs.mkdirSync(workflowsPath, { recursive: true });
      fs.writeFileSync(path.join(workflowsPath, fileName), typeof content === "string" ? content : JSON.stringify(content));
    };

    it("should return an empty array when the workflows folder does not exist", () => {
      expect(fsUtils.getAllWorkflowHandles()).toEqual([]);
    });

    it("should return an empty array when the workflows folder is empty", () => {
      fs.mkdirSync(path.join(tempDir, "workflows"), { recursive: true });
      expect(fsUtils.getAllWorkflowHandles()).toEqual([]);
    });

    it("should return the handles of every workflow file", () => {
      writeWorkflowFile("workflow_a.json", { name: "A" });
      writeWorkflowFile("workflow_b.json", { name: "B" });

      const result = fsUtils.getAllWorkflowHandles();

      expect(result).toHaveLength(2);
      expect(result).toEqual(expect.arrayContaining(["workflow_a", "workflow_b"]));
    });

    it("should ignore files which are not JSON", () => {
      writeWorkflowFile("workflow_a.json", { name: "A" });
      writeWorkflowFile("README.md", "# not a workflow");
      writeWorkflowFile(".DS_Store", "binary junk");

      expect(fsUtils.getAllWorkflowHandles()).toEqual(["workflow_a"]);
    });
  });

  // ─── getWorkflow ───────────────────────────────────────────────────────────

  describe("getWorkflow", () => {
    const validWorkflow = {
      name: "Workflow 1",
      templates: {
        reconciliations: ["reconciliation_text_1"],
        accounts: ["account_1"],
        exports: ["export_1"],
      },
    };

    const writeWorkflow = (handle, content) => {
      const workflowsPath = path.join(tempDir, "workflows");
      fs.mkdirSync(workflowsPath, { recursive: true });
      fs.writeFileSync(path.join(workflowsPath, `${handle}.json`), typeof content === "string" ? content : JSON.stringify(content));
    };

    it("should return the parsed workflow when it is valid", () => {
      writeWorkflow("workflow_1", validWorkflow);

      expect(fsUtils.getWorkflow("workflow_1")).toEqual(validWorkflow);
      expect(consola.error).not.toHaveBeenCalled();
    });

    it("should accept a workflow with empty template lists", () => {
      writeWorkflow("workflow_empty", { name: "Empty", templates: { reconciliations: [], accounts: [], exports: [] } });

      expect(fsUtils.getWorkflow("workflow_empty")).toBeDefined();
      expect(consola.error).not.toHaveBeenCalled();
    });

    it("should return undefined and warn when the workflow does not exist", () => {
      writeWorkflow("workflow_1", validWorkflow);

      expect(fsUtils.getWorkflow("no_such_workflow")).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("no_such_workflow"));
    });

    it("should list the available handles when the workflow does not exist", () => {
      writeWorkflow("workflow_1", validWorkflow);
      writeWorkflow("workflow_2", validWorkflow);

      fsUtils.getWorkflow("typo_handle");

      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("workflow_1"));
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("workflow_2"));
    });

    it("should report when there are no workflows stored at all", () => {
      expect(fsUtils.getWorkflow("anything")).toBeUndefined();
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("no workflows stored"));
    });

    it("should return undefined and warn when the file is not valid JSON", () => {
      writeWorkflow("broken", '{ "name": "Broken", ');

      expect(fsUtils.getWorkflow("broken")).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("could not be parsed as JSON"));
    });

    it("should return undefined and name the missing attribute when templates.accounts is absent", () => {
      writeWorkflow("missing_accounts", { name: "Missing", templates: { reconciliations: [], exports: [] } });

      expect(fsUtils.getWorkflow("missing_accounts")).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("templates.accounts"));
    });

    it("should return undefined when templates is missing entirely", () => {
      writeWorkflow("no_templates", { name: "No templates" });

      expect(fsUtils.getWorkflow("no_templates")).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining(String.raw`"templates" is missing`));
    });

    it("should return undefined when name is missing", () => {
      writeWorkflow("no_name", { templates: { reconciliations: [], accounts: [], exports: [] } });

      expect(fsUtils.getWorkflow("no_name")).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining(String.raw`"name" is missing`));
    });

    it("should return undefined when a template attribute is not an array", () => {
      writeWorkflow("wrong_type", { name: "Wrong", templates: { reconciliations: "reconciliation_text_1", accounts: [], exports: [] } });

      expect(fsUtils.getWorkflow("wrong_type")).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("templates.reconciliations"));
    });

    it("should return undefined when the file holds a JSON array instead of an object", () => {
      writeWorkflow("array_workflow", ["reconciliation_text_1"]);

      expect(fsUtils.getWorkflow("array_workflow")).toBeUndefined();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("JSON object"));
    });

    it.each(["../escape", "../../etc/passwd", "sub/handle", "sub\\handle", "..", ".", ".hidden", "/absolute", ""])(
      "should refuse the unsafe handle %p without reading any file",
      (unsafeHandle) => {
        writeWorkflow("workflow_1", validWorkflow);
        const readSpy = jest.spyOn(fs, "readFileSync");

        expect(fsUtils.getWorkflow(unsafeHandle)).toBeUndefined();
        expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("is not valid"));
        expect(readSpy).not.toHaveBeenCalled();

        readSpy.mockRestore();
      }
    );

    it("should accept a handle containing a dot", () => {
      writeWorkflow("my.workflow", validWorkflow);

      expect(fsUtils.getWorkflow("my.workflow")).toEqual(validWorkflow);
      expect(consola.error).not.toHaveBeenCalled();
    });

    it("should not exit the process on any invalid workflow", () => {
      const mockExit = jest.spyOn(process, "exit").mockImplementation(() => {});
      writeWorkflow("broken", "{ nope");

      fsUtils.getWorkflow("broken");
      fsUtils.getWorkflow("does_not_exist");

      expect(mockExit).not.toHaveBeenCalled();
      mockExit.mockRestore();
    });
  });
});
