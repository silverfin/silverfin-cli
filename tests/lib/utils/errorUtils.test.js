jest.mock("consola");

const { consola } = require("consola");
const errorUtils = require("../../../lib/utils/errorUtils");
const { WORKFLOWS_FOLDER } = require("../../../lib/utils/constants");
const { AuthFailureError } = require("../../../lib/utils/authError");

describe("utils/errorUtils", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ─── missingHandle ─────────────────────────────────────────────────────────

  describe("missingHandle", () => {
    it("should name the label and mention an unset variable", () => {
      errorUtils.missingHandle("workflow handle");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("No workflow handle was provided"));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("variable you passed is set"));
    });

    it("should suggest the command which lists the handles available", () => {
      errorUtils.missingHandle("workflow handle", "silverfin stats --since 2024-01-31 --workflow");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("To see the workflow handles available"));
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("silverfin stats --since 2024-01-31 --workflow"));
    });

    it("should ask for a valid handle when no command is suggested", () => {
      errorUtils.missingHandle("workflow handle");
      expect(consola.log).toHaveBeenCalledWith("Please provide a valid workflow handle");
    });

    it("should return false", () => {
      expect(errorUtils.missingHandle("workflow handle")).toBe(false);
    });
  });

  // ─── missing template IDs ──────────────────────────────────────────────────

  describe("missing template IDs", () => {
    it.each([
      ["missingReconciliationId", "handle", "silverfin get-reconciliation-id --handle tpl"],
      ["missingSharedPartId", "name", "silverfin get-shared-part-id --shared-part tpl"],
      ["missingExportFileId", "name_nl", 'silverfin get-export-file-id --name "tpl"'],
      ["missingAccountTemplateId", "name_nl", 'silverfin get-account-template-id --name "tpl"'],
    ])("%s names the %s field and prints the get-…-id hint", (fn, identifier, command) => {
      expect(errorUtils[fn]("tpl")).toBe(false);
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining(`tpl: ID is missing`));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining(`folder name matches the ${identifier} in config.json`));
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining(command));
    });

    // Without the target, get-…-id fetches the ID for the default firm and the retried update fails again
    it.each([
      ["partner", "77", " --partner 77"],
      ["firm", "12345", " --firm 12345"],
    ])("sends both get-…-id commands to the %s the update was sent to", (type, envId, target) => {
      errorUtils.missingExportFileId("tpl", type, envId);
      expect(consola.log).toHaveBeenCalledWith(
        `Try running: silverfin get-export-file-id --name "tpl"${target} or silverfin get-export-file-id --all${target}`
      );
    });

    it("leaves the target out when none is known", () => {
      errorUtils.missingReconciliationId("tpl");
      expect(consola.log).toHaveBeenCalledWith("Try running: silverfin get-reconciliation-id --handle tpl or silverfin get-reconciliation-id --all");
    });
  });

  // ─── invalidHandleFormat ───────────────────────────────────────────────────

  describe("invalidHandleFormat", () => {
    it("should name the handle and the label", () => {
      errorUtils.invalidHandleFormat("../escape", "workflow handle");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining('Invalid workflow handle "../escape"'));
    });

    it("should say what a handle cannot contain", () => {
      errorUtils.invalidHandleFormat("sub/handle", "workflow handle");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("cannot contain slashes"));
    });

    it("should suggest the command which lists the handles available", () => {
      errorUtils.invalidHandleFormat("../escape", "reconciliation handle", "silverfin get-reconciliation-id --all");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("To see the reconciliation handles available"));
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("silverfin get-reconciliation-id --all"));
    });

    it("should ask for a valid handle when no command is suggested", () => {
      errorUtils.invalidHandleFormat("../escape", "workflow handle");
      expect(consola.log).toHaveBeenCalledWith("Please provide a valid workflow handle");
    });

    it("should return false", () => {
      expect(errorUtils.invalidHandleFormat("../escape", "workflow handle")).toBe(false);
    });
  });

  // ─── invalidNumericId ──────────────────────────────────────────────────────

  describe("invalidNumericId", () => {
    it("should name the value and the label", () => {
      errorUtils.invalidNumericId("my-firm", "firm id");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining('Invalid firm id "my-firm"'));
    });

    it("should say what an id looks like", () => {
      errorUtils.invalidNumericId("my-firm", "firm id");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("is a positive whole number"));
    });

    // The label varies (period, sampler, export file id), so a fixed example id would name the wrong thing
    it("should not give a firm id as the example for every label", () => {
      errorUtils.invalidNumericId("abc", "period id");
      expect(consola.error).not.toHaveBeenCalledWith(expect.stringContaining("13827"));
    });

    it("should mention an unset variable, which is the other way a bad id arrives", () => {
      errorUtils.invalidNumericId("", "firm id");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("variable you passed is set"));
    });

    it("should use the label it is given rather than assuming a firm", () => {
      errorUtils.invalidNumericId("abc", "partner id");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining('Invalid partner id "abc"'));
    });

    // A zero-padded id is the one invalid value which is not a typo but a working id written
    // oddly, and the CLI keys stored tokens by the exact string, so the user is told the
    // unpadded id rather than being left to guess why a firm they are authorized for is refused
    it("should suggest the unpadded id when the value only has leading zeros", () => {
      errorUtils.invalidNumericId("007", "firm id");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("Did you mean 7?"));
    });

    it("should suggest the unpadded id for a longer padded value", () => {
      errorUtils.invalidNumericId("000013827", "firm id");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("Did you mean 13827?"));
    });

    it("should not suggest an unpadded id when the value is not a padded number", () => {
      errorUtils.invalidNumericId("my-firm", "firm id");
      expect(consola.log).not.toHaveBeenCalledWith(expect.stringContaining("Did you mean"));
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("variable you passed is set"));
    });

    // "0" and "000" have no positive id hiding inside them, so there is nothing to suggest
    it.each(["0", "000"])("should not suggest an unpadded id for %p", (zeroId) => {
      errorUtils.invalidNumericId(zeroId, "firm id");
      expect(consola.log).not.toHaveBeenCalledWith(expect.stringContaining("Did you mean"));
    });

    it("should return false", () => {
      expect(errorUtils.invalidNumericId("my-firm", "firm id")).toBe(false);
    });
  });

  // ─── missingDefaultFirmId ──────────────────────────────────────────────────

  describe("missingDefaultFirmId", () => {
    it("should name the option and say no default firm id is stored", () => {
      errorUtils.missingDefaultFirmId("--update-name");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("--update-name"));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("no default firm id is stored"));
    });

    it("should suggest passing a firm id or storing a default", () => {
      errorUtils.missingDefaultFirmId("--refresh-token");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("silverfin config --refresh-token <firm-id>"));
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("silverfin config --set-firm <firm-id>"));
    });

    it("should return false", () => {
      expect(errorUtils.missingDefaultFirmId("--update-name")).toBe(false);
    });
  });

  // ─── invalidDateFormat ─────────────────────────────────────────────────────

  describe("invalidDateFormat", () => {
    it("should name the date and the format expected", () => {
      errorUtils.invalidDateFormat("31-01-2024");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining('Invalid date "31-01-2024"'));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("YYYY-MM-DD"));
    });

    it("should return false", () => {
      expect(errorUtils.invalidDateFormat("31-01-2024")).toBe(false);
    });
  });

  // ─── impossibleDate ────────────────────────────────────────────────────────

  describe("impossibleDate", () => {
    it("should name the date and say it is not a real one", () => {
      errorUtils.impossibleDate("2024-02-31");
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining('Invalid date "2024-02-31"'));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("not an existing calendar date"));
    });

    it("should return false", () => {
      expect(errorUtils.impossibleDate("2024-02-31")).toBe(false);
    });
  });

  // ─── Workflow folder naming ────────────────────────────────────────────────

  // The folder the messages point the user at must stay the folder fsUtils reads from,
  // so both take it from lib/utils/constants.js
  describe("workflow messages", () => {
    it("should point at the workflows folder fsUtils reads from", () => {
      errorUtils.noWorkflowsStored();
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining(`./${WORKFLOWS_FOLDER}`));
    });

    it("should point at the workflow file inside that folder", () => {
      errorUtils.unparsableWorkflow("workflow_a", "Unexpected end of JSON input");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining(`./${WORKFLOWS_FOLDER}/workflow_a.json`));
    });
  });

  // ─── errorHandler ──────────────────────────────────────────────────────────

  describe("errorHandler", () => {
    let exitSpy;
    let stderrSpy;

    beforeEach(() => {
      jest.clearAllMocks();
      exitSpy = jest.spyOn(process, "exit").mockImplementation(() => {});
      stderrSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      exitSpy.mockRestore();
      stderrSpy.mockRestore();
    });

    it("exits 2 on an auth failure, so a caller can tell a stale credential from a crash", () => {
      errorUtils.errorHandler(new AuthFailureError(542));
      expect(exitSpy).toHaveBeenCalledWith(2);
    });

    it("names the firm and points at re-authorising, instead of asking for a bug report", () => {
      errorUtils.errorHandler(new AuthFailureError(542));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("542"));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("silverfin authorize"));
    });

    it("prints no stack trace for an auth failure - an expired credential is not a CLI bug", () => {
      errorUtils.errorHandler(new AuthFailureError(542));
      const printed = stderrSpy.mock.calls.flat().join("\n");
      expect(printed).not.toContain("Please open an issue");
    });

    it("still exits 1 for a missing path", () => {
      const error = new Error("nope");
      error.code = "ENOENT";
      error.path = "/tmp/missing";
      errorUtils.errorHandler(error);
      expect(exitSpy).toHaveBeenCalledWith(1);
    });

    it("still reports an unknown error as a bug, exiting 1", () => {
      errorUtils.errorHandler(new Error("something unexpected"));
      const printed = stderrSpy.mock.calls.flat().join("\n");
      expect(printed).toContain("Please open an issue");
      expect(exitSpy).toHaveBeenCalledWith(1);
    });

    it("reports a 5xx with its status and firm, without asking for a bug report", () => {
      errorUtils.errorHandler(serverError(503, "Service Unavailable", { headers: { "X-Firm-ID": 542 } }));
      expect(consola.error).toHaveBeenCalledWith("The Silverfin API returned a server error 503 (Service Unavailable) for firm 542.");
      expect(stderrSpy.mock.calls.flat().join("\n")).not.toContain("Please open an issue");
      expect(exitSpy).toHaveBeenCalledWith(1);
    });
  });

  // ─── apiUnavailable ────────────────────────────────────────────────────────

  function axiosError(message, extra = {}) {
    const error = new Error(message);
    error.isAxiosError = true;
    return Object.assign(error, extra);
  }

  function serverError(status, statusText, config = {}) {
    return axiosError(`Request failed with status code ${status}`, { config, response: { status, statusText } });
  }

  describe("apiUnavailable", () => {
    let exitSpy;
    let stderrSpy;

    beforeEach(() => {
      jest.clearAllMocks();
      exitSpy = jest.spyOn(process, "exit").mockImplementation(() => {});
      stderrSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      exitSpy.mockRestore();
      stderrSpy.mockRestore();
    });

    it("names the partner of a partner request", () => {
      errorUtils.apiUnavailable(serverError(502, "Bad Gateway", { params: { partner_id: 7, api_key: "secret" } }));
      expect(consola.error).toHaveBeenCalledWith(expect.stringContaining("502 (Bad Gateway) for partner 7"));
    });

    it("suggests retrying a 5xx", () => {
      errorUtils.apiUnavailable(serverError(500, "Internal Server Error"));
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("run the command again"));
    });

    it.each(["ENOTFOUND", "ECONNRESET", "ECONNABORTED", "ERR_NETWORK"])("reports the network error code %p and points at the connection", (code) => {
      errorUtils.apiUnavailable(axiosError("network down", { code, request: {}, config: { headers: { "X-Firm-ID": 542 } } }));
      expect(consola.error).toHaveBeenCalledWith(`The Silverfin API could not be reached for firm 542: ${code}.`);
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("VPN or proxy"));
      expect(exitSpy).toHaveBeenCalledWith(1);
    });

    it("keeps the stack trace for --verbose, and never the error itself (it holds the token)", () => {
      const error = serverError(503, "Service Unavailable", { headers: { Authorization: "Bearer secret" } });
      errorUtils.apiUnavailable(error);
      expect(consola.debug).toHaveBeenCalledWith(error.stack);
      const logged = JSON.stringify([consola.error.mock.calls, consola.log.mock.calls, consola.debug.mock.calls]);
      expect(logged).not.toContain("secret");
    });

    it("prints no stack trace without --verbose", () => {
      errorUtils.apiUnavailable(serverError(503, "Service Unavailable"));
      expect(stderrSpy).not.toHaveBeenCalled();
    });

    it("reports a 429 as temporary, without asking for a bug report", () => {
      expect(errorUtils.apiUnavailable(serverError(429, "Too Many Requests", { headers: { "X-Firm-ID": 542 } }))).toBe(true);
      expect(consola.error).toHaveBeenCalledWith("The Silverfin API rate limited the request (429) for firm 542.");
      expect(consola.log).toHaveBeenCalledWith(expect.stringContaining("Wait a minute and run the command again"));
      expect(stderrSpy).not.toHaveBeenCalled();
      expect(exitSpy).toHaveBeenCalledWith(1);
    });

    it("leaves an unhandled 4xx alone, so it is still reported as a bug", () => {
      expect(errorUtils.apiUnavailable(serverError(409, "Conflict"))).toBe(false);
      expect(exitSpy).not.toHaveBeenCalled();
    });

    it("leaves an error that is not from axios alone", () => {
      const error = new Error("socket hang up");
      error.code = "ECONNRESET";
      expect(errorUtils.apiUnavailable(error)).toBe(false);
      expect(exitSpy).not.toHaveBeenCalled();
    });

    it("leaves a request that was never sent alone, so a config or CLI bug is still reported as one", () => {
      const error = axiosError("Unsupported protocol live.getsilverfin.com:", { code: "ERR_BAD_REQUEST", config: {} });
      expect(errorUtils.apiUnavailable(error)).toBe(false);
      expect(exitSpy).not.toHaveBeenCalled();
    });

    it("names the host of a plain request instead of blaming the Silverfin API", () => {
      errorUtils.apiUnavailable(serverError(503, "Service Unavailable", { url: "https://files.example.com/export.pdf?sig=abc" }));
      expect(consola.error).toHaveBeenCalledWith("files.example.com returned a server error 503 (Service Unavailable).");
    });

    it("keeps the Silverfin API wording for a request with a baseURL", () => {
      errorUtils.apiUnavailable(serverError(503, "Service Unavailable", { baseURL: "https://live.getsilverfin.com/api/v4/f/542", url: "reconciliations" }));
      expect(consola.error).toHaveBeenCalledWith("The Silverfin API returned a server error 503 (Service Unavailable).");
    });

    it("suggests --verbose only when it is off", () => {
      const originalLevel = consola.level;
      consola.level = 3;
      errorUtils.apiUnavailable(serverError(503, "Service Unavailable"));
      expect(consola.log).toHaveBeenCalledWith("Run the command with --verbose for the stack trace.");

      jest.clearAllMocks();
      consola.level = 4;
      errorUtils.apiUnavailable(serverError(503, "Service Unavailable"));
      expect(consola.log).not.toHaveBeenCalledWith("Run the command with --verbose for the stack trace.");
      consola.level = originalLevel;
    });

    it("is checked by uncaughtErrors, which the unhandledRejection handler calls", () => {
      errorUtils.uncaughtErrors(axiosError("getaddrinfo ENOTFOUND live.getsilverfin.com", { code: "ENOTFOUND", request: {} }));
      expect(consola.error).toHaveBeenCalledWith("The Silverfin API could not be reached: ENOTFOUND.");
      expect(stderrSpy.mock.calls.flat().join("\n")).not.toContain("Please open an issue");
    });
  });

  // ─── uncaughtErrors: values without a stack ────────────────────────────────

  describe("uncaughtErrors without a stack", () => {
    let exitSpy;

    beforeEach(() => {
      jest.clearAllMocks();
      exitSpy = jest.spyOn(process, "exit").mockImplementation(() => {});
    });

    afterEach(() => {
      exitSpy.mockRestore();
    });

    it.each([
      ["a thrown string", "template not found", "template not found"],
      ["an object with a message", { message: "no access" }, "no access"],
      ["a plain object", { status: "failed" }, '{"status":"failed"}'],
      ["undefined", undefined, "undefined"],
    ])("prints %s instead of exiting silently, exit 1", (_label, thrown, printed) => {
      errorUtils.uncaughtErrors(thrown);
      expect(consola.error).toHaveBeenCalledWith(printed);
      expect(exitSpy).toHaveBeenCalledWith(1);
    });

    it("still prints and exits 1 for an object JSON.stringify cannot serialise (circular reference)", () => {
      const circular = { status: "failed" };
      circular.self = circular;
      errorUtils.uncaughtErrors(circular);
      expect(consola.error).toHaveBeenCalledWith("[object Object]");
      expect(exitSpy).toHaveBeenCalledWith(1);
    });

    it("reaches it through errorHandler, as the import catch sites do", () => {
      errorUtils.errorHandler("template not found");
      expect(consola.error).toHaveBeenCalledWith("template not found");
      expect(exitSpy).toHaveBeenCalledWith(1);
    });
  });
});
