const pkg = require("../../package.json");
const chalk = require("chalk");
const { consola } = require("consola");
const { AuthFailureError, EXIT_AUTH_FAILURE } = require("./authError");
const { WORKFLOWS_FOLDER, DUTCH_REQUIRED_HINT } = require("./constants");

// How the workflows folder is written in a message, relative to the repository root
const WORKFLOWS_PATH = `./${WORKFLOWS_FOLDER}`;

/**
 * Which firm or partner a failed API request was sent to, read from the axios config.
 * Firm instances carry an `X-Firm-ID` header, partner instances a `partner_id` param.
 * @param {object} [config] The axios request config
 * @returns {string} e.g. " for firm 12345", or "" when neither is set
 */
function requestTarget(config) {
  const firmId = config?.headers?.["X-Firm-ID"];
  if (firmId) {
    return ` for firm ${firmId}`;
  }
  const partnerId = config?.params?.partner_id;
  if (partnerId) {
    return ` for partner ${partnerId}`;
  }
  return "";
}

/**
 * Who answered (or failed to answer) a request. Requests through the API instances carry a
 * `baseURL`; a plain axios call (e.g. a presigned download URL in UrlHandler) does not, so it
 * is named by its host instead of being blamed on the Silverfin API.
 * @param {object} [config] The axios request config
 * @returns {string} e.g. "The Silverfin API" or "files.example.com"
 */
function requestSource(config) {
  if (config?.baseURL || !config?.url) {
    return "The Silverfin API";
  }
  try {
    return new URL(config.url).host;
  } catch {
    return "The Silverfin API";
  }
}

/**
 * A request answered with a 5xx or a 429 (rate limited), or one that was sent and never got an
 * answer (DNS, refused or reset connection, timeout, a proxy in the way). None is a CLI bug. A request that was never
 * sent (no `error.request`: a bad URL, an unsupported protocol, a cancelled call) is a config or
 * CLI problem, so it is left to the bug report.
 * @param {Error} error
 * @returns {boolean}
 */
function isApiUnavailable(error) {
  if (!error?.isAxiosError) {
    return false;
  }
  if (!error.response && !error.request) {
    return false;
  }
  return !error.response || error.response.status >= 500 || error.response.status === 429;
}

/**
 * The message and hint for an error isApiUnavailable accepts. Also used by the --all summaries.
 * @param {Error} error
 * @returns {{ message: string, hint: string }}
 */
function apiUnavailableMessage(error) {
  const source = requestSource(error.config);
  const target = requestTarget(error.config);
  if (error.response?.status === 429) {
    return {
      message: `${source} rate limited the request (429)${target}.`,
      hint: "Too many requests in a short time. Wait a minute and run the command again.",
    };
  }
  if (error.response) {
    const statusText = error.response.statusText ? ` (${error.response.statusText})` : "";
    return {
      message: `${source} returned a server error ${error.response.status}${statusText}${target}.`,
      hint: "This is usually temporary. Wait a moment and run the command again.",
    };
  }
  return {
    message: `${source} could not be reached${target}: ${error.code || error.message}.`,
    hint: "Check your internet connection, VPN or proxy, and run the command again.",
  };
}

/**
 * Report an outage or connection problem without the stack trace and without asking for a GitHub
 * issue, then exit.
 * @param {Error} error
 * @returns {boolean} True when the error was reported and the process told to exit
 */
function apiUnavailable(error) {
  if (!isApiUnavailable(error)) {
    return false;
  }
  const { message, hint } = apiUnavailableMessage(error);
  consola.error(message);
  consola.log(hint);
  // Only the stack: the error itself carries the request config, which holds the access token.
  consola.debug(error.stack);
  // --verbose sets the level to debug (4), and then the stack is already printed above
  if (!(consola.level >= 4)) {
    consola.log("Run the command with --verbose for the stack trace.");
  }
  process.exit(1);
  return true;
}

// Uncaught Errors. Open Issue in GitHub
function uncaughtErrors(error) {
  // First, so an outage or a connection problem is not reported as a CLI bug
  if (apiUnavailable(error)) {
    return;
  }
  if (error?.stack) {
    console.error("----------------------------");
    console.error(`!!! Please open an issue including this log on ${pkg.bugs.url}`);
    console.error("");
    consola.error(error.message);
    console.error(`silverfin: v${pkg.version}, node: ${process.version}`);
    console.error("");
    console.error(error.stack);
    console.error("----------------------------");
  } else {
    // A thrown string or plain object has no stack, but must not exit without a word
    consola.error(error?.message ?? (typeof error === "object" && error !== null ? JSON.stringify(error) : String(error)));
  }
  process.exit(1);
}

function errorHandler(error) {
  // First, so an expired credential never reaches uncaughtErrors. It is a routine
  // operational state, and reporting it as "please open an issue" both buries the real
  // cause and sends the reader somewhere that cannot help. The distinct exit code is
  // what lets a CI caller skip its retries: no amount of retrying fixes a stale token.
  if (error instanceof AuthFailureError) {
    consola.error(`Authentication failed for firm ${error.firmId}: its stored credential was rejected and was not renewed.`);
    consola.error(`Run \`silverfin authorize\` for firm ${error.firmId} to obtain a new one.`);
    if (error.cause) {
      consola.debug(error.cause);
    }
    process.exit(EXIT_AUTH_FAILURE);
    // Explicit, rather than trusting process.exit to end the function: the branches below
    // are an if/else pair and cannot fall through, but this one is a bare if and would.
    return;
  }
  if (error?.code == "ENOENT") {
    consola.error(`The path ${error.path} was not found, please ensure you've imported or created all required files`);
    process.exit(1);
  } else {
    uncaughtErrors(error);
  }
}

function missingConfig(identifier) {
  consola.error(`Missing config file for "${identifier}"`);
  process.exit(1);
}

function missingReconciliationId(handle) {
  consola.error(`Reconciliation ${handle}: ID is missing. Please check your command for typos and check if the folder name matches the name_nl`);
  consola.log(`Try running: ${chalk.bold(`silverfin get-reconciliation-id --handle ${handle}`)} or ${chalk.bold(`silverfin get-reconciliation-id --all`)}`);
  return false;
}

function missingSharedPartId(name) {
  consola.error(`Shared part ${name}: ID is missing. Aborted. Please check your command for typos and check if the folder name matches the name_nl`);
  consola.info(`Try running: ${chalk.bold(`silverfin get-shared-part-id --shared-part ${name}`)} or ${chalk.bold(`silverfin get-shared-part-id --all`)}`);
  return false;
}

function missingExportFileId(name) {
  consola.error(`Export file ${name}: ID is missing. Aborted. Please check your command for typos and check if the folder name matches the name_nl`);
  return false;
}

function missingAccountTemplateId(name) {
  consola.error(`Account template ${name}: ID is missing. Aborted. Please check your command for typos and check if the folder name matches the name_nl`);
  return false;
}

// A deferred exception keeps its own message (e.g. the "path not found" text), unless the raw
// error was an outage or connection problem: then the summary shows the readable wording
function deferredExceptionMessage(e) {
  return isApiUnavailable(e.rawError) ? apiUnavailableMessage(e.rawError).message : e.message;
}

/**
 * A lookup by name on a firm or partner with Dutch disabled (#232): its templates come back without
 * name_nl, so none can be matched. Sets a failing exit code; the caller stops.
 * @param {string} label e.g. 'Account template "Account - Tax analysis"'
 * @param {string} type "firm" or "partner"
 * @param {string|number} envId
 */
function dutchDisabled(label, type, envId) {
  consola.error(`${label}: ${type} ${envId} has Dutch disabled, so templates can't be found by name. ${DUTCH_REQUIRED_HINT}`);
  process.exitCode = 1;
  return false;
}

/**
 * Flatten the body of a 422 response into one readable line per problem.
 * Handles `{ field: ["msg"] }`, `{ errors: ... }`, `{ error: ... }`, an array or a plain string.
 * A body that yields no line at all (`{}`, `{ errors: [] }`, `{ name_nl: [] }`) gets a fallback line.
 * @param {unknown} data The response body
 * @returns {Array<string>} e.g. ["name_nl: can't be blank"]
 */
function validationErrorLines(data) {
  const lines = flattenValidationErrors(data);
  return lines.length > 0 ? lines : ["no details were returned"];
}

// The keys a 422 body nests its details under
const WRAPPER_KEYS = ["errors", "error"];

function flattenValidationErrors(data) {
  if (data === undefined || data === null || data === "") {
    return [];
  }
  if (typeof data === "string") {
    return [data];
  }
  if (Array.isArray(data)) {
    return data.flatMap(flattenValidationErrors);
  }
  if (typeof data === "object") {
    // errors/error holds the details (string, array or object), whatever other keys sit next to it,
    // such as a `status` or `message`. An empty one is skipped, so a sibling can still give the reason
    for (const key of WRAPPER_KEYS) {
      const lines = flattenValidationErrors(data[key]);
      if (lines.length > 0) {
        return lines;
      }
    }
    // Otherwise one line per field, leaving out the empty wrappers
    const keys = Object.keys(data).filter((key) => !WRAPPER_KEYS.includes(key));
    return keys.flatMap((field) => {
      const value = data[field];
      const messages = Array.isArray(value) ? value : [value];
      return messages.map((message) => `${field}: ${typeof message === "string" ? message : JSON.stringify(message)}`);
    });
  }
  return [String(data)];
}

/**
 * Log the field errors of a rejected (422) template update, one per line
 * @param {string} heading e.g. "Reconciliation my_handle"
 * @param {Array<string>} lines From validationErrorLines
 */
function logValidationErrors(heading, lines) {
  consola.error(`${heading}: update rejected by the API (422):`);
  for (const line of lines) {
    consola.error(`  - ${line}`);
  }
}

/**
 * A single template update was rejected with a 422. Names the template and lists the field errors.
 * Sets a failing exit code instead of exiting, so the caller decides whether to carry on.
 * @param {string} heading e.g. "Reconciliation my_handle"
 * @param {unknown} data The response body
 * @returns {boolean} False
 */
function templateUpdateRejected(heading, data) {
  logValidationErrors(heading, validationErrorLines(data));
  process.exitCode = 1;
  return false;
}

// Environments already warned in this run, so an --all run warns once instead of per template
const dutchDisabledWarned = new Set();

/**
 * A create or update was saved, but the response left name_nl out: the firm or partner has Dutch disabled (#232).
 * Warns once per firm or partner per run; the change still counts as a success.
 * @param {string} type "firm" or "partner"
 * @param {string|number} envId
 */
function dutchDisabledAfterUpdate(type, envId) {
  const key = `${type}:${envId}`;
  if (dutchDisabledWarned.has(key)) return;
  dutchDisabledWarned.add(key);
  consola.warn(`${type} ${envId} has Dutch disabled. The change was saved, but ${DUTCH_REQUIRED_HINT}`);
}

/** Forget which environments were warned by dutchDisabledAfterUpdate. For tests, which share one module instance */
function resetDutchDisabledWarnings() {
  dutchDisabledWarned.clear();
}

/**
 * Print errors collected during publishAllReconciliations (after the loop).
 * @param {Array<{ kind: string, handle?: string, message?: string, errors?: Array<string>, stack?: string, rawError?: unknown }>} errors
 */
function printReconciliationBatchErrorSummary(errors) {
  if (!errors || errors.length === 0) {
    return;
  }

  consola.log("");
  consola.error(`Reconciliation update finished with ${errors.length} error(s):`);

  const hadMissingId = errors.some((e) => e.kind === "missing_id");

  for (const e of errors) {
    if (e.kind === "missing_id") {
      consola.error(
        `Reconciliation ${e.handle}: ID is missing. Please check your command for typos and check if the folder name matches the name_nl`
      );
    } else if (e.kind === "update_failed") {
      consola.error(`Reconciliation update failed: ${e.handle}`);
    } else if (e.kind === "validation_failed") {
      logValidationErrors(`Reconciliation ${e.handle}`, e.errors);
    } else if (e.kind === "exception") {
      const message = deferredExceptionMessage(e);
      consola.error(e.handle ? `Reconciliation ${e.handle}: ${message}` : message);
    }
  }

  if (hadMissingId) {
    consola.log(
      `Try running: ${chalk.bold("silverfin get-reconciliation-id --all")} (or ${chalk.bold("silverfin get-reconciliation-id --handle <handle>")} for one template)`
    );
  }
}

/**
 * Print errors collected during publishAllExportFiles (after the loop).
 * @param {Array<{ kind: string, name?: string, message?: string, errors?: Array<string>, stack?: string, rawError?: unknown }>} errors
 */
function printExportFileBatchErrorSummary(errors) {
  if (!errors || errors.length === 0) {
    return;
  }

  consola.log("");
  consola.error(`Export file update finished with ${errors.length} error(s):`);

  const hadMissingId = errors.some((e) => e.kind === "missing_id");

  for (const e of errors) {
    if (e.kind === "missing_id") {
      consola.error(
        `Export file ${e.name}: ID is missing. Aborted. Please check your command for typos and check if the folder name matches the name_nl`
      );
    } else if (e.kind === "update_failed") {
      consola.error(`Export file update failed: ${e.name}`);
    } else if (e.kind === "validation_failed") {
      logValidationErrors(`Export file ${e.name}`, e.errors);
    } else if (e.kind === "exception") {
      const message = deferredExceptionMessage(e);
      consola.error(e.name ? `Export file ${e.name}: ${message}` : message);
    }
  }

  if (hadMissingId) {
    consola.log(
      `Try running: ${chalk.bold("silverfin get-export-file-id --all")} (or ${chalk.bold('silverfin get-export-file-id --name "<name>"')} for one template)`
    );
  }
}

/**
 * Print errors collected during publishAllSharedParts (after the loop).
 * @param {Array<{ kind: string, name?: string, message?: string, errors?: Array<string>, stack?: string, rawError?: unknown }>} errors
 */
function printSharedPartBatchErrorSummary(errors) {
  if (!errors || errors.length === 0) {
    return;
  }

  consola.log("");
  consola.error(`Shared part update finished with ${errors.length} error(s):`);

  const hadMissingId = errors.some((e) => e.kind === "missing_id");

  for (const e of errors) {
    if (e.kind === "missing_id") {
      consola.error(
        `Shared part ${e.name}: ID is missing. Aborted. Please check your command for typos and check if the folder name matches the name_nl`
      );
    } else if (e.kind === "update_failed") {
      consola.error(`Shared part update failed: ${e.name}`);
    } else if (e.kind === "validation_failed") {
      logValidationErrors(`Shared part ${e.name}`, e.errors);
    } else if (e.kind === "exception") {
      const message = deferredExceptionMessage(e);
      consola.error(e.name ? `Shared part ${e.name}: ${message}` : message);
    }
  }

  if (hadMissingId) {
    consola.log(
      `Try running: ${chalk.bold("silverfin get-shared-part-id --all")} (or ${chalk.bold("silverfin get-shared-part-id --shared-part <name>")} for one template)`
    );
  }
}

/**
 * Print errors collected during publishAllAccountTemplates (after the loop).
 * @param {Array<{ kind: string, name?: string, message?: string, errors?: Array<string>, stack?: string, rawError?: unknown }>} errors
 */
function printAccountTemplateBatchErrorSummary(errors) {
  if (!errors || errors.length === 0) {
    return;
  }

  consola.log("");
  consola.error(`Account template update finished with ${errors.length} error(s):`);

  const hadMissingId = errors.some((e) => e.kind === "missing_id");

  for (const e of errors) {
    if (e.kind === "missing_id") {
      consola.error(
        `Account template ${e.name}: ID is missing. Aborted. Please check your command for typos and check if the folder name matches the name_nl`
      );
    } else if (e.kind === "update_failed") {
      consola.error(`Account template update failed: ${e.name}`);
    } else if (e.kind === "validation_failed") {
      logValidationErrors(`Account template ${e.name}`, e.errors);
    } else if (e.kind === "exception") {
      const message = deferredExceptionMessage(e);
      consola.error(e.name ? `Account template ${e.name}: ${message}` : message);
    }
  }

  if (hadMissingId) {
    consola.log(
      `Try running: ${chalk.bold("silverfin get-account-template-id --all")} (or ${chalk.bold('silverfin get-account-template-id --name "<name>"')} for one template)`
    );
  }
}

// --- Command line input ---

/**
 * Both handle messages end the same way: the command which lists the handles that exist when
 * the caller knows one, and otherwise the shortest thing the user can do about it
 * @param {string} label How the handle is named in the message (e.g. "workflow handle")
 * @param {string} [suggestedCommand] A command which lists the handles available
 */
function suggestValidHandle(label, suggestedCommand) {
  if (suggestedCommand) {
    consola.log(`To see the ${label}s available, try running: ${chalk.bold(suggestedCommand)}`);
  } else {
    consola.log(`Please provide a valid ${label}`);
  }
}

/**
 * A handle was expected on the command line but none arrived
 * @param {string} label How to name the handle in the message (e.g. "workflow handle")
 * @param {string} [suggestedCommand] A command which lists the handles available
 * @returns {boolean} False
 */
function missingHandle(label, suggestedCommand) {
  consola.error(`No ${label} was provided. Please pass a ${label}, or check that the variable you passed is set`);
  suggestValidHandle(label, suggestedCommand);
  return false;
}

/**
 * A handle provided on the command line cannot be used to build a file path
 * @param {string} handle The handle provided by the user
 * @param {string} label How to name the handle in the message (e.g. "workflow handle")
 * @param {string} [suggestedCommand] A command which lists the handles available
 * @returns {boolean} False
 */
function invalidHandleFormat(handle, label, suggestedCommand) {
  consola.error(`Invalid ${label} "${handle}". A ${label} names a file or folder in this repository, so it cannot contain slashes, start with a dot, or contain ".."`);
  suggestValidHandle(label, suggestedCommand);
  return false;
}

// --- Workflows ---

function invalidWorkflowHandle(handle) {
  consola.error(`Workflow handle "${handle}" is not valid: it must be the name of a file in ${WORKFLOWS_PATH}`);
  return false;
}

function missingWorkflow(handle, existingHandles = []) {
  consola.error(`Workflow "${handle}" was not found in the workflows folder`);
  if (existingHandles.length === 0) {
    consola.log(`There are no workflows stored in ${WORKFLOWS_PATH}`);
  } else {
    consola.log(`Workflows available: ${existingHandles.join(", ")}`);
  }
  return false;
}

function unparsableWorkflow(handle, reason) {
  consola.error(`Workflow "${handle}" could not be parsed as JSON: ${reason}`);
  consola.log(`Check ${chalk.bold(`${WORKFLOWS_PATH}/${handle}.json`)}`);
  return false;
}

function invalidWorkflow(handle, problems) {
  consola.error(`Workflow "${handle}" is not valid: ${problems.join("; ")}`);
  consola.log(`Check ${chalk.bold(`${WORKFLOWS_PATH}/${handle}.json`)}`);
  return false;
}

function noWorkflowsStored() {
  consola.error(`No workflows were found in ${WORKFLOWS_PATH}. Please add a workflow file before generating workflow statistics`);
  return false;
}

function workflowStatisticsNotSaved(handle) {
  consola.error(`Statistics for "${handle}" were not saved: it is not a valid workflow handle`);
  return false;
}

/**
 * Templates listed in a workflow file which the repository does not hold. They are left out of
 * the statistics, so the user is told which ones and why the totals may be lower than expected
 * @param {string} workflowName The name of the workflow the templates were listed in
 * @param {Array<string>} missingTemplates The handles or names which have no template folder
 */
function workflowTemplatesMissing(workflowName, missingTemplates) {
  consola.warn(`${workflowName}: ${missingTemplates.length} template(s) are listed but not stored in this repository: ${missingTemplates.join(", ")}`);
  consola.log(`They are left out of the statistics. Import them, or correct the workflow file in ${WORKFLOWS_PATH}`);
  return false;
}

/**
 * The statistics were gathered, but the CSV file could not be written. The summary is
 * already on screen, so this names the file and the likely cause instead of stopping the run
 * @param {string} csvPath The file the statistics were meant to be written to
 * @param {Error} error The write failure. Kept for the debug output of the caller
 */
function statisticsNotWritten(csvPath, error) {
  const reason = error && error.code === "EACCES" ? " (no permission to write to it)" : "";
  consola.error(`The statistics could not be written to ${csvPath}${reason}. They are shown above`);
  consola.log(`Check that the file is not open in another program and run the command again`);
  return false;
}

/**
 * Print the workflows skipped during generateWorkflowOverview (after the loop),
 * so a partial run is never mistaken for a complete one.
 * @param {Array<string>} skippedHandles
 * @param {number} total The number of workflows the run started with
 */
function printWorkflowBatchErrorSummary(skippedHandles, total) {
  if (!skippedHandles || skippedHandles.length === 0) {
    return;
  }
  consola.log("");
  consola.error(`${skippedHandles.length} of ${total} workflows were skipped: ${skippedHandles.join(", ")}`);
  consola.log(`Correct the workflow files in ${WORKFLOWS_PATH} and run the command again`);
}

module.exports = {
  apiUnavailable,
  uncaughtErrors,
  errorHandler,
  missingConfig,
  missingReconciliationId,
  missingSharedPartId,
  missingExportFileId,
  missingAccountTemplateId,
  dutchDisabled,
  dutchDisabledAfterUpdate,
  resetDutchDisabledWarnings,
  validationErrorLines,
  templateUpdateRejected,
  printReconciliationBatchErrorSummary,
  printExportFileBatchErrorSummary,
  printSharedPartBatchErrorSummary,
  printAccountTemplateBatchErrorSummary,
  missingHandle,
  invalidHandleFormat,
  invalidWorkflowHandle,
  missingWorkflow,
  unparsableWorkflow,
  invalidWorkflow,
  noWorkflowsStored,
  workflowStatisticsNotSaved,
  workflowTemplatesMissing,
  statisticsNotWritten,
  printWorkflowBatchErrorSummary,
};
