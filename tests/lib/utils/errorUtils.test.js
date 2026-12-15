jest.mock("consola");

const { consola } = require("consola");
const errorUtils = require("../../../lib/utils/errorUtils");
const { WORKFLOWS_FOLDER } = require("../../../lib/utils/constants");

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
});
