const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const yaml = require("yaml");
const { consola } = require("consola");
const templateUtils = require("./templateUtils");
const errorUtils = require("./errorUtils");
const { WORKFLOWS_FOLDER } = require("./constants");

const FOLDERS = {
  reconciliationText: "reconciliation_texts",
  sharedPart: "shared_parts",
  exportFile: "export_files",
  accountTemplate: "account_templates",
};

const TEMPLATE_TYPES = Object.keys(FOLDERS);

const SILVERFIN_URL_PATHS = {
  reconciliationText: "reconciliation_texts",
  sharedPart: "shared_parts",
  exportFile: "export_files",
  accountTemplate: "account_detail_templates",
};

function createFolder(path) {
  if (!fs.existsSync(path)) {
    fs.mkdirSync(path, { recursive: true });
  }
}

function createTemplateFolders(templateType, handle, testFolder = true) {
  createFolder(path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`));
  createFolder(path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "text_parts"));
  if (testFolder) {
    createFolder(path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "tests"));
  }
}

function createSharedPartFolders(handle) {
  createFolder(path.join(process.cwd(), `${FOLDERS.sharedPart}`, `${handle}`));
}

// Staging directory a fill of an existing directory leaves inside it if it is killed mid-way.
// Only this exact shape (mkdtemp's 6-character suffix, a directory) counts as ours.
const STAGING_PREFIX = ".silverfin-staging-";
const STAGING_NAME = /^\.silverfin-staging-[A-Za-z0-9]{6}$/;

function isStagingLeftover(dir, name) {
  return STAGING_NAME.test(name) && fs.lstatSync(path.join(dir, name)).isDirectory();
}

// @returns {boolean} true when nothing exists at `dir` or it is an empty directory
// (a leftover staging directory from an interrupted fill doesn't count)
// Throws when `dir` cannot be inspected (e.g. a path under a regular file)
function isAbsentOrEmptyDir(dir) {
  let stat;
  try {
    stat = fs.lstatSync(dir);
  } catch (error) {
    if (error.code === "ENOENT") return true;
    throw error;
  }
  if (stat.isSymbolicLink()) throw new Error("it is a symbolic link - pass the real directory instead");
  return stat.isDirectory() && fs.readdirSync(dir).every((name) => isStagingLeftover(dir, name));
}

// @returns {boolean} true when nothing exists at `filePath` or it is a regular file (not a
// symlink, directory, device or FIFO)
function isRegularFileOrAbsent(filePath) {
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
  return !stat || stat.isFile();
}

function isDirectory(filePath) {
  return fs.existsSync(filePath) && fs.statSync(filePath).isDirectory();
}

// @returns {boolean} true when `child` resolves to `parent` or anywhere under it
// Compares paths only: does not follow symlinks or fold case
function isSameOrInside(child, parent) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  // `..cache` is a child; only `..` itself or `../...` leaves the parent.
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

// Also by inode: a differently-cased path, a symlink or a hard link can name the same file
function isSameFile(a, b) {
  if (path.resolve(a) === path.resolve(b)) return true;
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
  const [x, y] = [fs.statSync(a), fs.statSync(b)];
  return x.dev === y.dev && x.ino === y.ino;
}

function tempSibling(filePath) {
  return path.join(path.dirname(filePath), `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`);
}

function removeQuietly(target) {
  try {
    fs.rmSync(target, { recursive: true, force: true });
  } catch {
    // Keep the caller's original error
  }
}

// @returns {string} the path a write to `filePath` lands on: symlinks followed, dangling ones too.
// The kernel resolves what exists (`..` after a symlinked directory isn't textual); only a dangling
// last link is followed by hand, re-joined as raw text so its own `..` gets the same treatment.
function followSymlinks(filePath, hops = 0) {
  if (hops > 40) throw new Error(`too many levels of symbolic links at ${filePath}`);
  try {
    return fs.realpathSync.native(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let parent;
  try {
    parent = fs.realpathSync.native(path.dirname(filePath));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    // A missing parent: resolve its nearest existing ancestor through the kernel too
    const dirname = path.dirname(filePath);
    if (dirname === filePath) return path.resolve(filePath);
    return path.join(followSymlinks(dirname, hops + 1), path.basename(filePath));
  }
  const target = path.join(parent, path.basename(filePath));
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch (error) {
    if (error.code === "ENOENT") return target;
    throw error;
  }
  if (!stat.isSymbolicLink()) return target;
  const link = fs.readlinkSync(target);
  return followSymlinks(path.isAbsolute(link) ? link : `${parent}${path.sep}${link}`, hops + 1);
}

// Remove the file a write to `filePath` would land on, keeping any symlink to it.
// Only a regular file: never a device such as /dev/null, or a directory.
function removeFileThroughSymlinks(filePath) {
  const target = followSymlinks(filePath);
  if (fs.lstatSync(target, { throwIfNoEntry: false })?.isFile()) fs.rmSync(target);
}

// Write through a same-directory temp file and rename, so a failed write never
// leaves a truncated file at `filePath` for a consumer to read.
// A symlink is written through to its target, and an existing file keeps its mode.
function writeFileAtomic(filePath, contents) {
  // The given path first: the kernel follows /dev/stdout to a pipe even where realpath can't
  const direct = fs.statSync(filePath, { throwIfNoEntry: false });
  if (direct && !direct.isFile()) {
    // A device or FIFO (/dev/stdout, /dev/null): write straight to it, never rename over it
    if (direct.isDirectory()) throw new Error(`${filePath} is a directory`);
    fs.writeFileSync(filePath, contents);
    return;
  }
  const target = followSymlinks(filePath);
  const stat = fs.statSync(target, { throwIfNoEntry: false });
  const mode = stat ? stat.mode : undefined;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = tempSibling(target);
  try {
    fs.writeFileSync(tmp, contents, { flag: "wx", mode });
    if (mode !== undefined) fs.chmodSync(tmp, mode);
    fs.renameSync(tmp, target);
  } catch (error) {
    removeQuietly(tmp);
    throw error;
  }
}

// Fill `dir`, which must be absent or empty, all at once: `fill(staging)` writes into a staging
// directory that is then moved into place, so a failure never leaves `dir` half-filled.
// An existing empty `dir` is kept rather than replaced (it may be a mount point, the cwd, or
// have its own mode), so its staging directory lives inside it.
function fillDirectoryAtomic(dir, fill) {
  // The directory the kernel resolves `dir` to, which is the one the emptiness check saw
  const target = followSymlinks(dir);
  const inPlace = fs.existsSync(target);
  if (inPlace && !isAbsentOrEmptyDir(target)) throw new Error(`${dir} is not an empty directory`);
  if (inPlace) {
    for (const name of fs.readdirSync(target)) if (isStagingLeftover(target, name)) removeQuietly(path.join(target, name));
  } else {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }
  const staging = inPlace ? fs.mkdtempSync(path.join(target, STAGING_PREFIX)) : tempSibling(target);
  const moved = [];
  try {
    if (!inPlace) fs.mkdirSync(staging);
    fill(staging);
    if (inPlace) {
      for (const name of fs.readdirSync(staging)) {
        const dest = path.join(target, name);
        // Never replace something that appeared since the check (rename would, silently);
        // lstat, so a dangling symlink counts as something
        if (fs.lstatSync(dest, { throwIfNoEntry: false })) throw new Error(`refusing to overwrite ${dest}`);
        fs.renameSync(path.join(staging, name), dest);
        moved.push(name);
      }
      fs.rmdirSync(staging);
    } else {
      fs.renameSync(staging, target);
    }
  } catch (error) {
    // Undo a partial move too, so `dir` ends up as empty as it started
    for (const name of moved) removeQuietly(path.join(target, name));
    removeQuietly(staging);
    throw error;
  }
}

// Write `files` ({relPath, contents}) into `dir`, which must be absent or empty
function writeDirectoryAtomic(dir, files) {
  fillDirectoryAtomic(dir, (staging) => {
    for (const { relPath, contents } of files) {
      const dest = path.join(staging, relPath);
      if (dest === staging || !isSameOrInside(dest, staging)) throw new Error(`refusing to write ${relPath} outside ${dir}`);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, contents);
    }
  });
}

// Copy a directory tree into `dest`, which must be absent or empty
function copyDirectory(src, dest) {
  fillDirectoryAtomic(dest, (staging) => fs.cpSync(src, staging, { recursive: true }));
}

// @returns {Buffer|null} the file's contents, or null when nothing readable as a file is there
function readFileIfPresent(filePath) {
  try {
    return fs.statSync(filePath).isFile() ? fs.readFileSync(filePath) : null;
  } catch {
    return null;
  }
}

function logErrorLiquidTestFile(error) {
  consola.error(`An error occurred when creating the liquid testing file.`, "\n", error);
}

function logErrorLiquidFile(error) {
  consola.error(`An error occurred when creating the liquid template files.`, "\n", error);
}

function logErrorConfig(error) {
  consola.error(`An error occurred when writing the template's config file.`, "\n", error);
}

function createLiquidTestFiles(templateType, handle, testContent) {
  createLiquidTestYaml(templateType, handle, testContent);
  createLiquidTestReadme(templateType, handle);
}

function createLiquidTestYaml(templateType, handle, testContent) {
  try {
    const liquidTestPath = path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "tests", `${handle}_liquid_test.yml`);
    const existingFile = fs.existsSync(liquidTestPath);
    if (existingFile) {
      consola.debug(`Liquid testing file ${handle}_liquid_test.yml already exists, so the file content was not overwritten`);
      return;
    }
    fs.writeFileSync(liquidTestPath, testContent);
    consola.debug(`Liquid testing YAML file created for ${handle}`);
  } catch (error) {
    logErrorLiquidTestFile(error);
  }
}

function createLiquidTestReadme(templateType, handle) {
  try {
    const readmePath = path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "tests", "README.md");
    if (fs.existsSync(readmePath)) {
      return;
    }
    const readmeLiquidTests = fs.readFileSync(path.resolve(__dirname, "../../resources/liquidTests/README.md"), "UTF-8");
    fs.writeFileSync(readmePath, readmeLiquidTests);
    consola.debug(`Liquid testing README file created for ${handle}`);
  } catch (error) {
    logErrorLiquidTestFile(error);
  }
}

function createTemplateFiles(templateType, handle, textMain, textParts, configTextParts = {}) {
  try {
    // Template: Main
    const mainPath = path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "main.liquid");
    fs.writeFileSync(mainPath, textMain);
    // Template: Parts — use config path if present (supports subfolders), otherwise flat
    const templateDir = path.join(process.cwd(), FOLDERS[templateType], handle);
    Object.keys(textParts).forEach((textPartName) => {
      if (!textPartName) return;
      const relativePart = configTextParts[textPartName] || `text_parts/${textPartName}.liquid`;
      const partPath = path.join(templateDir, relativePart);
      fs.mkdirSync(path.dirname(partPath), { recursive: true });
      fs.writeFileSync(partPath, textParts[textPartName]);
    });
    consola.debug(`Liquid template file(s) created for ${handle}`);
  } catch (error) {
    logErrorLiquidFile(error);
  }
}

function createLiquidFile(relativePath, fileName, textContent) {
  try {
    fs.writeFileSync(`${relativePath}/${fileName}.liquid`, textContent);
    consola.debug(`${fileName} file created`);
  } catch (error) {
    logErrorLiquidFile(error);
  }
}

function writeConfig(templateType, handle, config) {
  try {
    consola.debug(`Writing config for ${handle} (${templateType})`);
    const configPath = path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "config.json");
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  } catch (error) {
    logErrorConfig(error);
  }
}

function configExists(templateType, handle) {
  const configPath = path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "config.json");

  return fs.existsSync(configPath);
}

function readConfig(templateType, handle) {
  try {
    createConfigIfMissing(templateType, handle);
    const configPath = path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`, "config.json");

    const configData = fs.readFileSync(configPath).toString();

    return JSON.parse(configData);
  } catch (error) {
    consola.error(`An error occurred when trying to read the config for "${handle}"`);
    consola.error(error);
    process.exit(1);
  }
}

/**
 * Create a `config.json` file if it does not exist yet
 * @param {string} templateType Options: `reconciliationText`, `sharedPart`, `accountTemplate` or `exportFile`
 * @param {string} handle Handle or name of the template
 */
function createConfigIfMissing(templateType, handle) {
  const templatePath = path.join(process.cwd(), `${FOLDERS[templateType]}`, `${handle}`);
  createFolder(templatePath);
  const configPath = path.join(templatePath, "config.json");
  const existingConfig = fs.existsSync(configPath);
  if (existingConfig) return;

  const config = {};
  config.id = {};
  config.partner_id = {};
  config.externally_managed = true;
  config.hide_code = true;
  config.published = true;
  switch (templateType) {
    case "reconciliationText":
      config.handle = handle;
      config.name_en = "";
      config.name_nl = `${handle}`;
      config.name_fr = "";
      config.description_en = "";
      config.description_nl = "";
      config.description_fr = "";
      config.auto_hide_formula = "";
      config.virtual_account_number = "";
      config.reconciliation_type = "only_reconciled_with_data";
      config.public = false;
      config.allow_duplicate_reconciliations = false;
      config.is_active = true;
      config.use_full_width = true;
      config.downloadable_as_docx = false;
      config.text = "main.liquid";
      config.text_parts = {};
      config.test_firm_id = null;
      break;
    case "sharedPart":
      config.name = `${handle}`;
      config.text = `${handle}.liquid`;
      config.used_in = [];
      break;
    case "exportFile":
      config.name_en = "";
      config.name_nl = `${handle}`;
      config.name_fr = "";
      config.description_en = "";
      config.description_nl = "";
      config.description_fr = "";
      config.file_name = "export_file.sxbrl";
      config.download_warning = "";
      config.text = "main.liquid";
      config.encoding = "UTF-8";
      config.text_parts = {};
      break;
    case "accountTemplate":
      config.name_en = "";
      config.name_nl = `${handle}`;
      config.name_fr = "";
      config.description_en = "";
      config.description_nl = "";
      config.description_fr = "";
      config.account_range = null;
      config.mapping_list_ranges = [];
      config.text = "main.liquid";
      config.text_parts = {};
      config.test_firm_id = null;
      break;
  }
  writeConfig(templateType, handle, config);
}

/**
 * List all existing templates of a given type. Based on the existence of a `config.json` file
 * @param {string} type Options: `reconciliationText`, `accountTemplate`, `exportFile` or `sharedPart`
 * @returns {Array<string>} Array with all the handles of the templates of the given type
 */
function getAllTemplatesOfAType(templateType) {
  if (!TEMPLATE_TYPES.includes(templateType)) {
    throw `Template type should be one of ${TEMPLATE_TYPES.join(", ")}`;
  }
  const relativePath = FOLDERS[templateType];
  const templatesArray = [];
  if (!fs.existsSync(`./${relativePath}`)) {
    return templatesArray;
  }
  const allTemplates = fs.readdirSync(`./${relativePath}`);
  for (const templateDir of allTemplates) {
    const templatePath = `./${relativePath}/${templateDir}`;
    const dir = fs.statSync(templatePath, () => {});
    if (dir.isDirectory()) {
      const configPath = `${templatePath}/config.json`;
      if (fs.existsSync(configPath)) {
        const pathParts = path.resolve(templatePath).split(path.sep);
        const handle = pathParts[pathParts.length - 1];
        if (!handle) continue;
        templatesArray.push(handle);
      }
    }
  }
  return templatesArray;
}

/**
 * Try to identify a template by it's ID
 * @param {string} type firm or partner
 * @param {number} envId  The id of the firm or partner environment where the template is going to be imported from
 * @param {string} type Options: `reconciliationText`, `accountTemplate`, `exportFile` or `sharedPart`
 * @param {number} id Template ID
 * @returns {string|undefined} `handle` or `name` of the template
 */
function findHandleByID(type, envId, templateType, id) {
  try {
    if (!TEMPLATE_TYPES.includes(templateType)) {
      throw `Error on id ${id} with template type ${templateType}: template type should be one of ${TEMPLATE_TYPES.join(", ")}`;
    }
    const templatesArray = getAllTemplatesOfAType(templateType);
    for (const templateHandle of templatesArray) {
      const templateConfig = readConfig(templateType, templateHandle);
      const checkId = type == "firm" ? templateConfig.id && templateConfig.id[envId] : templateConfig.partner_id && templateConfig.partner_id[envId];

      if (checkId == id) {
        const handle = templateConfig.handle || templateConfig.name || templateConfig.name_nl;
        return handle;
      }
    }
    return undefined;
  } catch (error) {
    consola.error(error);
  }
}

/**
 * List all the shared parts used in a specific template
 * @param {number} firmId Firm ID where the template is used
 * @param {string} type Options: `reconciliationText`, `accountTemplate` or `exportFile`
 * @param {string} handle `handle` or `name` of the template
 * @returns {Array<string>} Array with all the shared parts used in the template
 */
function listSharedPartsUsedInTemplate(firmId, type, handle) {
  if (!TEMPLATE_TYPES.includes(type)) {
    throw `Template type should be one of ${TEMPLATE_TYPES.join(", ")}`;
  }
  const templateConfig = readConfig(type, handle);
  const templateId = templateConfig.id[firmId];
  const sharedPartsPresent = [];

  if (!templateId) {
    return sharedPartsPresent;
  }

  const allSharedPartsNames = getAllTemplatesOfAType("sharedPart");

  for (const sharedPartName of allSharedPartsNames) {
    const sharedPartConfig = readConfig("sharedPart", sharedPartName);
    // Find if it is used in the template
    const templateUsed = sharedPartConfig.used_in?.some((template) => {
      const usedTemplateId = template.id[firmId];
      return usedTemplateId === templateId ? true : false;
    });

    if (templateUsed) {
      sharedPartsPresent.push(sharedPartConfig.name);
    }
  }

  return sharedPartsPresent;
}

// List all files of a specific type (recursive search)
// Return an array with their full paths
function listExistingFiles(typeCheck = "liquid") {
  const baseDirectory = fs.readdirSync(process.cwd());
  const basePath = path.resolve(process.cwd());
  const array = recursiveInspectDirectory({
    basePath: basePath,
    collection: baseDirectory,
    pathsArray: undefined,
    typeCheck: typeCheck,
  });
  return array;
}

// List all liquid files related to a specific template
// Main, parts and shared parts used
// Return an array with their full paths
function listExistingRelatedLiquidFiles(firmId, handle, templateType) {
  if (templateType !== "reconciliationText" && templateType !== "accountTemplate") {
    consola.error(`Template type is missing or invalid`);
    process.exit(1);
  }

  const relatedSharedParts = listSharedPartsUsedInTemplate(firmId, templateType, handle);
  const allLiquidFiles = listExistingFiles("liquid");
  const folderPath = `${FOLDERS[templateType]}/${handle}/`;
  const templateRegExp = new RegExp(folderPath, "g");
  const relatedLiquidFiles = allLiquidFiles.filter((filePath) => {
    let match = false;
    if (filePath.match(templateRegExp)) {
      match = true;
    } else {
      for (const sharedPart of relatedSharedParts) {
        const patternSharedPart = `shared_parts/${sharedPart}/`;
        const sharedPartRegExp = new RegExp(patternSharedPart, "g");
        if (filePath.match(sharedPartRegExp)) {
          match = true;
        }
      }
    }
    return match;
  });
  return relatedLiquidFiles;
}

// Find all templates with liquid test YAML files in reconciliation_texts directories
// Only matches files whose basename ends with exactly `_liquid_test.yml`
// Also excludes files with extra suffixes like `_TY21_liquid_test.yml`, `_TY23_liquid_test.yml`, etc.
// Returns an array of template handles that have liquid test files
function findTemplatesWithLiquidTests() {
  const results = [];
  const folderPath = path.join(process.cwd(), FOLDERS.reconciliationText);

  if (!fs.existsSync(folderPath)) {
    return results;
  }

  const templateDirs = fs.readdirSync(folderPath);
  for (const handle of templateDirs) {
    const templateDir = path.join(folderPath, handle);
    const stats = fs.statSync(templateDir);
    if (!stats.isDirectory()) {
      continue;
    }

    const testsDir = path.join(templateDir, "tests");
    if (!fs.existsSync(testsDir)) {
      continue;
    }

    const testFiles = fs.readdirSync(testsDir);
    for (const fileName of testFiles) {
      // Match files ending with exactly `_liquid_test.yml` (no extra suffix)
      // Pattern: any handle followed by `_liquid_test.yml`, but exclude variants with extra suffixes like `_TY21`, `_TY23`
      const mainPattern = /^(.+)_liquid_test\.yml$/;
      const match = fileName.match(mainPattern);

      if (match) {
        const fileHandle = match[1];
        // Exclude files with variant suffixes (e.g., `_TY21`, `_TY23`, etc.)
        // These patterns typically have uppercase letters followed by digits before `_liquid_test`
        const variantPattern = /_[A-Z]{2,}\d+$/; // Matches patterns like `_TY21`, `_TY23`, `_TY2021`, etc.
        if (variantPattern.test(fileHandle)) {
          continue; // Skip variant files
        }

        // Add the handle to results (avoid duplicates)
        if (!results.includes(handle)) {
          results.push(handle);
        }
        break; // Found liquid test file for this template, move to next template
      }
    }
  }

  return results;
}

// Find all templates that have a dependency on the given handle.
// Loops through all templates with liquid test files and checks if their YAML files
// mention the given handle in the data subtree.
// Currently only checks reconciliation texts (excludes account templates).
// @param {string} targetHandle - The handle to search for in other templates' test files
// @returns {Array<string>} Array of handles that depend on the targetHandle
function checkLiquidTestDependencies(targetHandle) {
  const dependentHandles = [];
  const allHandlesWithTests = findTemplatesWithLiquidTests();

  // Recursively check if targetHandle appears in the data subtree
  const containsHandle = (obj, handle) => {
    if (obj === null || obj === undefined) return false;
    if (typeof obj === "string") {
      return obj === handle;
    }
    if (Array.isArray(obj)) {
      return obj.some((item) => containsHandle(item, handle));
    }
    if (typeof obj === "object") {
      // Check keys
      if (Object.keys(obj).some((key) => key === handle)) {
        return true;
      }
      // Check values
      return Object.values(obj).some((value) => containsHandle(value, handle));
    }
    return false;
  };

  for (const handle of allHandlesWithTests) {
    // Skip self-reference: a template mentioning itself in its own Liquid Test data
    // shouldn't be considered a dependency for CI purposes.
    if (handle === targetHandle) {
      continue;
    }
    const liquidTestPath = path.join(
      process.cwd(),
      FOLDERS.reconciliationText,
      handle,
      "tests",
      `${handle}_liquid_test.yml`
    );

    try {
      const testContent = fs.readFileSync(liquidTestPath, "utf-8");
      const testYAML = yaml.parse(testContent, { maxAliasCount: 10000 });

      if (!testYAML || typeof testYAML !== "object") {
        continue;
      }

      // Check each test case's data subtree
      for (const testCaseName of Object.keys(testYAML)) {
        const testCase = testYAML[testCaseName];
        if (testCase && typeof testCase === "object" && testCase.data) {
          if (containsHandle(testCase.data, targetHandle)) {
            dependentHandles.push(handle);
            break; // Found in this template, move to next template
          }
        }
      }
    } catch (error) {
      // Skip templates with parsing errors or missing files
      continue;
    }
  }

  return dependentHandles;
}

// @returns {Array<string>} Array with the handles of every workflow stored in the workflows folder
// @returns {Array<string>} An empty array is returned when the folder is missing or holds no workflow files
function getAllWorkflowHandles() {
  const workflowsPath = path.join(process.cwd(), WORKFLOWS_FOLDER);
  if (!fs.existsSync(workflowsPath)) {
    return [];
  }
  return fs
    .readdirSync(workflowsPath)
    .filter((file) => path.extname(file) === ".json")
    .map((file) => path.basename(file, ".json"));
}

// Read a workflow from the workflows folder
// Returns undefined when the handle is unsafe, or when the workflow cannot be found, parsed
// or misses required attributes. It is up to the caller to decide how severe that is
function getWorkflow(workflowHandle) {
  // The handle is the name of a file in the workflows folder. It cannot be trusted to stay
  // inside it, and this function must not exit the process, so an unsafe handle is refused here
  if (!templateUtils.isSafeName(workflowHandle)) {
    errorUtils.invalidWorkflowHandle(workflowHandle);
    return undefined;
  }

  const workflowPath = path.join(process.cwd(), WORKFLOWS_FOLDER, `${workflowHandle}.json`);

  if (!fs.existsSync(workflowPath)) {
    errorUtils.missingWorkflow(workflowHandle, getAllWorkflowHandles());
    return undefined;
  }

  let workflow;
  try {
    workflow = JSON.parse(fs.readFileSync(workflowPath).toString());
  } catch (error) {
    consola.debug(error);
    errorUtils.unparsableWorkflow(workflowHandle, error.message);
    return undefined;
  }

  const problems = workflowAttributeProblems(workflow);
  if (problems.length > 0) {
    errorUtils.invalidWorkflow(workflowHandle, problems);
    return undefined;
  }

  return workflow;
}

// Check that a workflow holds every attribute the CLI relies on
// @param {Object} workflow The workflow to check
// @returns {Array<string>} An array of messages, empty when the workflow is valid
function workflowAttributeProblems(workflow) {
  const problems = [];
  if (!workflow || typeof workflow !== "object" || Array.isArray(workflow)) {
    return [`it should contain a JSON object`];
  }
  if (!workflow.name || typeof workflow.name !== "string") {
    problems.push(`"name" is missing or is not a text value`);
  }
  if (!workflow.templates || typeof workflow.templates !== "object" || Array.isArray(workflow.templates)) {
    problems.push(`"templates" is missing or is not an object`);
    return problems;
  }
  for (const attribute of ["reconciliations", "accounts", "exports"]) {
    if (!Array.isArray(workflow.templates[attribute])) {
      problems.push(`"templates.${attribute}" is missing or is not an array`);
    }
  }
  return problems;
}

// Recursive option for fs.watch is not available in every OS (e.g. Linux)
function recursiveInspectDirectory({ basePath, collection, pathsArray = [], typeCheck = "liquid" }) {
  collection.forEach((filePath) => {
    const fullPath = path.resolve(basePath, filePath);
    const fileStats = fs.statSync(fullPath, () => {});

    if (fileStats.isDirectory()) {
      const directory = fs.readdirSync(fullPath);
      recursiveInspectDirectory({
        basePath: fullPath,
        collection: directory,
        pathsArray: pathsArray,
        typeCheck: typeCheck,
      });
    }
    const pathParts = path.resolve(fullPath).split(path.sep);
    const fileName = pathParts[pathParts.length - 1];
    // The text after the last dot, so a name holding a dot (e.g. "forms 281.50.md") keeps its extension
    if (path.extname(fileName) === `.${typeCheck}`) {
      pathsArray.push(fullPath);
    }
  });
  return pathsArray;
}

// Return {type, handle} of a template
// type: reconciliationText | sharedPart | exportFile | accountTemplate
function identifyTypeAndHandle(filePath) {
  const pathParts = path.resolve(filePath).split(path.sep);
  for (const templateType in FOLDERS) {
    const index = pathParts.indexOf(FOLDERS[templateType]);
    if (index !== -1) {
      return { type: templateType, handle: pathParts[index + 1] };
    }
  }

  return false;
}

function getTemplateId(type, envId, templateConfig) {
  switch (type) {
    case "firm":
      return templateConfig?.id?.[envId];
    case "partner":
      return templateConfig?.partner_id?.[envId];
    default:
      throw "Invalid template type: ${type}";
  }
}

function setTemplateId(type, envId, templateConfig, templateId) {
  switch (type) {
    case "firm":
      templateConfig.id[envId] = templateId;
      return templateConfig.id[envId];
    case "partner":
      templateConfig.partner_id[envId] = templateId;
      return templateConfig.partner_id[envId];
    default:
      throw "Invalid template type: ${type}";
  }
}

/**
 * Recursively scan a text_parts directory and build a map of part names to their relative paths.
 * This supports nested subdirectories inside text_parts/.
 * @param {string} templateType Options: `reconciliationText`, `accountTemplate`, `exportFile`
 * @param {string} handle Handle or name of the template
 * @returns {Object} Map of { partName: "text_parts/[subdir/]partName.liquid" }
 */
function scanTextParts(templateType, handle) {
  const textPartsDir = path.join(process.cwd(), FOLDERS[templateType], handle, "text_parts");

  if (!fs.existsSync(textPartsDir)) {
    return {};
  }

  const partsMap = {};
  const duplicates = [];

  function scanDirectory(dirPath, relativeTo) {
    const entries = fs.readdirSync(dirPath);

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry);
      const stats = fs.statSync(fullPath);

      if (stats.isDirectory()) {
        scanDirectory(fullPath, relativeTo);
      } else if (entry.endsWith(".liquid")) {
        const partName = path.basename(entry, ".liquid");
        const relativePath = path.relative(relativeTo, fullPath);
        const configPath = relativePath;

        if (partsMap[partName]) {
          duplicates.push({ name: partName, path1: partsMap[partName], path2: configPath });
        }

        partsMap[partName] = configPath;
      }
    }
  }

  const templateDir = path.join(process.cwd(), FOLDERS[templateType], handle);
  scanDirectory(textPartsDir, templateDir);

  if (duplicates.length > 0) {
    for (const dup of duplicates) {
      consola.warn(`Duplicate text part name "${dup.name}" found at "${dup.path1}" and "${dup.path2}". Using "${dup.path2}".`);
    }
  }

  return partsMap;
}

module.exports = {
  FOLDERS,
  TEMPLATE_TYPES,
  SILVERFIN_URL_PATHS,
  configExists,
  readConfig,
  writeConfig,
  createConfigIfMissing,
  createTemplateFiles,
  createLiquidTestFiles,
  createLiquidFile,
  createFolder,
  isAbsentOrEmptyDir,
  isDirectory,
  isRegularFileOrAbsent,
  isSameOrInside,
  isSameFile,
  followSymlinks,
  removeFileThroughSymlinks,
  writeFileAtomic,
  writeDirectoryAtomic,
  copyDirectory,
  readFileIfPresent,
  createTemplateFolders,
  createSharedPartFolders,
  getAllTemplatesOfAType,
  findHandleByID,
  listSharedPartsUsedInTemplate,
  listExistingFiles,
  listExistingRelatedLiquidFiles,
  findTemplatesWithLiquidTests,
  identifyTypeAndHandle,
  getTemplateId,
  setTemplateId,
  checkLiquidTestDependencies,
  getWorkflow,
  getAllWorkflowHandles,
  scanTextParts,
};
