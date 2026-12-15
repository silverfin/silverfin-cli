/**
 * Whether a value is written the way every Silverfin id is: a positive whole number without leading
 * zeros. Leading zeros are refused because an id is used as text, not as a number: it goes into the
 * request URL and is the key tokens are stored under, so "007" and "7" are two different firms as far
 * as the credentials file is concerned
 * @param {string|number} id The id to check
 * @returns {boolean} True when the id is a positive whole number without leading zeros
 */
function isValidNumericId(id) {
  return /^[1-9]\d*$/.test(String(id));
}

module.exports = {
  isValidNumericId,
};
