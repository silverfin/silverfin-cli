const { firmCredentials } = require("../api/firmCredentials");
const { consola } = require("consola");
const { requestTarget } = require("./errorUtils");

function checkAuthorizePartners(partner_id) {
  const partnerCredentials = firmCredentials.getPartnerCredentials(partner_id);

  return partnerCredentials;
}

function checkRequiredEnvVariables() {
  const missingVariables = ["SF_API_CLIENT_ID", "SF_API_SECRET"].filter((key) => !process.env[key]);
  if (missingVariables.length) {
    consola.error(`Error: Missing API credentials: [${missingVariables}]`);
    consola.log(`Credentials should be defined as environmental variables.`);
    consola.log(`Call export ${missingVariables[0]}=...`);
    consola.log(`If you don't have credentials yet, you need to register your app with Silverfin to get them`);
    process.exit(1);
  }
}

function responseSuccessHandler(response) {
  if (response?.status) {
    consola.debug(
      `Response Status: ${response.status} (${response?.statusText}) - method: ${response?.config?.method || response?.method} - url: ${response?.config?.url || response?.url}`
    );
  }
}

async function responseErrorHandler(error) {
  if (error && error.response) {
    consola.debug(`Response Status: ${error.response.status} (${error.response.statusText}) - method: ${error.response.config.method} - url: ${error.response.config.url}`);
  }
  if (error?.response) {
    // Valid Request. Not Found
    if (error.response.status === 404) {
      consola.error(`Response Error (404): ${JSON.stringify(error.response.data.error)}`);
      return;
    }
    // Bad Request
    if (error.response.status === 400) {
      consola.error(`Response Error (400): ${JSON.stringify(error.response.data.error)}`);
      return;
    }
    // Unprocessable Entity
    if (error.response.status === 422) {
      consola.error(`Response Error (422): ${JSON.stringify(error.response.data)}`);
      process.exit(1);
    }
    if (error.response.status === 401) {
      consola.debug(`Response Error (401): ${JSON.stringify(error.response.data)}`);
    }
    // Forbidden
    if (error.response.status === 403) {
      const target = requestTarget(error.config ?? error.response.config);
      consola.error(`Error (403): Forbidden access${target}. Terminating process`);
      consola.log("Check that your authorized credentials have access to this resource.");
      process.exit(1);
    }
  }
  // Not handled
  throw error;
}

// Like responseErrorHandler, but NEVER terminates the process — for batch flows
// (e.g. the update*Custom writes behind `update-text-properties`) where a single
// failed write (422/403/...) must not abort the remaining updates. Logs the error
// and returns the error response so callers can count it as a failure.
function batchResponseErrorHandler(error) {
  if (error?.response) {
    const { status, statusText, data, config } = error.response;
    consola.debug(`Response Status: ${status} (${statusText}) - method: ${config?.method} - url: ${config?.url}`);
    consola.error(`Response Error (${status}): ${JSON.stringify(data?.error ?? data)}`);
    return error.response;
  }
  // No HTTP response (network-level error): not a per-item failure, so rethrow.
  throw error;
}

// For the template update calls: a 422 means the API rejected this one template, which the caller
// reports by name (and, in an --all run, defers to the batch summary), so nothing is logged here
// and the process keeps running. Returns the error response; anything else goes to responseErrorHandler.
async function validationErrorHandler(error) {
  if (error?.response?.status === 422) {
    const { status, statusText, config } = error.response;
    consola.debug(`Response Status: ${status} (${statusText}) - method: ${config?.method} - url: ${config?.url}`);
    return error.response;
  }
  return responseErrorHandler(error);
}

module.exports = {
  checkAuthorizePartners,
  checkRequiredEnvVariables,
  responseSuccessHandler,
  responseErrorHandler,
  batchResponseErrorHandler,
  validationErrorHandler,
};
