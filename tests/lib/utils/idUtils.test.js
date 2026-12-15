const { isValidNumericId } = require("../../../lib/utils/idUtils");

describe("utils/idUtils", () => {
  describe("isValidNumericId", () => {
    it.each(["13827", "7", 13827])("should accept the id %p", (id) => {
      expect(isValidNumericId(id)).toBe(true);
    });

    // Zero-padded ids are refused: tokens are keyed by the exact string, so "007" is not firm 7
    it.each(["", "   ", "abc", "12a", "12.0", "1e3", "-1", "+1", "0", "000", "007", " 12 ", "1,2", "$FIRM", undefined, null, true])(
      "should refuse the id %p",
      (id) => {
        expect(isValidNumericId(id)).toBe(false);
      }
    );
  });
});
