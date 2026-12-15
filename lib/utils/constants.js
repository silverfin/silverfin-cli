// Values which more than one module in lib/utils needs to agree on.
// This module requires nothing, so any module can require it without creating a cycle.

// Workflows are not templates, so they are not part of fsUtils.FOLDERS.
// fsUtils builds paths from this; errorUtils names it in its messages.
const WORKFLOWS_FOLDER = "workflows";

// A firm or partner with Dutch disabled leaves name_nl out of its responses (#232). The CLI names
// template folders after name_nl and the API rejects a blank one, so Dutch is required. templateUtils
// and errorUtils both end their messages with this.
const DUTCH_REQUIRED_HINT = 'NL must be enabled in "Advanced Settings" in Silverfin because the NL name is the only required field for a template name.';

module.exports = {
  WORKFLOWS_FOLDER,
  DUTCH_REQUIRED_HINT,
};
