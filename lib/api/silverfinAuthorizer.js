const { firmCredentials } = require("../api/firmCredentials");
const { EXIT_AUTH_FAILURE } = require("../utils/authError");
const prompt = require("prompt-sync")({ sigint: true });
const { AxiosFactory } = require("./axiosFactory");
const open = require("open");
const { consola } = require("consola");
const errorUtils = require("../utils/errorUtils");
const { isValidNumericId } = require("../utils/idUtils");

const FIRM_SCOPES = "administration:read administration:write financials:read financials:write workflows:read";
const SOLID_SCOPES = "solid:publish";

class SilverfinAuthorizer {
  constructor() {}

  /**
   * Authorize a firm by providing the firm ID
   * It will prompt for the firm ID, open the browser for authorization and prompt for the authorization code
   * It will reach for the access and refresh tokens and store them in the credentials file
   * It will also store the firm name in the credentials file
   * With `solid`, the tokens are stored next to the firm's tokens, and the firm name is not fetched
   * @param {Number} firmId
   * @param {Object} options
   * @param {Boolean} options.solid - Request only the solid:publish scope
   * @returns {Promise<boolean>} False when the firm id typed is not a valid id, so the caller can stop
   */
  static async authorizeFirm(firmId = undefined, { solid = false } = {}) {
    this.BASE_URL = firmCredentials.getHost();

    const firmIdUser = await this.#promptForId(firmId);
    // Tokens are stored under the exact id typed and every other command looks them up the same way,
    // so an empty, mistyped or zero-padded id is refused before the browser is opened for it
    if (!isValidNumericId(firmIdUser)) {
      errorUtils.invalidNumericId(firmIdUser, "firm id");
      return false;
    }

    await this.#openBrowser(firmIdUser, solid ? SOLID_SCOPES : FIRM_SCOPES);
    const authCode = await this.#promptForAuthCode();

    const tokens = await this.#getFirmAccessToken(firmIdUser, authCode, solid);

    if (tokens) {
      consola.success("Authentication successful");
    }

    if (!solid) {
      await this.#getFirmName(firmIdUser);
    }
    return true;
  }

  /**
   * Refresh the tokens for a firm, and its solid:publish tokens if it has them
   * It will store the new tokens in the credentials file
   * @param {Number} firmId
   * @returns {Boolean} It will return true if the tokens were refreshed successfully
   */
  static async refreshFirm(firmId) {
    try {
      const firmTokens = firmCredentials.getTokenPair(firmId);
      const solidTokens = firmCredentials.getSolidTokenPair(firmId);
      if (!firmTokens?.refreshToken && !solidTokens) {
        consola.error(`Firm ${firmId} is not authorized. Please authorize the firm first`);
        // Also the auth-failure code: a firm with no stored credential cannot be used, and no
        // amount of retrying changes that - the same question a caller is asking, same answer.
        process.exit(EXIT_AUTH_FAILURE);
      }

      if (firmTokens?.refreshToken) {
        const tokens = await this.#requestRefreshedTokens(firmId, firmTokens);
        firmCredentials.storeNewTokenPair(firmId, tokens);
      }
      if (solidTokens) {
        const tokens = await this.#requestRefreshedTokens(firmId, solidTokens);
        firmCredentials.storeNewSolidTokenPair(firmId, tokens);
      }

      return true;
    } catch (error) {
      if (error.response) {
        const description = error?.response?.data?.error_description || error?.request?.data;

        consola.error(
          `Response Status: ${error.response.status} (${error.response.statusText})`,
          description ? `\nError description: ${description}` : "",
          "\nError refreshing the tokens. Try running the authentication process again"
        );
      } else {
        consola.error("Error refreshing the tokens. Try running the authentication process again");
        consola.error(error);
      }
      // Same code as the interceptor's paths: a credential that cannot be renewed is a credential
      // problem wherever it is noticed. `config --refresh-token` is what the CI refresher runs, so
      // reporting it differently here would be the one place the exit code lies.
      process.exit(EXIT_AUTH_FAILURE);
    }
  }

  /**
   * Refresh the Partner API Keys
   * It will store the new token in the credentials file
   * @param {Number} partnerId
   * @returns {Boolean} It will return true if the API Key was refreshed successfully
   */
  static async refreshPartner(partnerId) {
    try {
      const partnerCredentials = firmCredentials.getPartnerCredentials(partnerId);

      if (!partnerCredentials) {
        consola.error(`Partner ${partnerId} is not authorized. Please authorize the partner first`);
        process.exit(EXIT_AUTH_FAILURE);
      }

      const BASE_URL = firmCredentials.getHost();
      const instance = AxiosFactory.createInstance("partner", partnerId);
      const response = await instance.post(`${BASE_URL}/api/partner/v1/refresh_api_key?api_key=${partnerCredentials.token}`);

      firmCredentials.storePartnerApiKey(partnerId, response.data.api_key, partnerCredentials?.name);

      return true;
    } catch (error) {
      if (error.response) {
        consola.error(`Response Status: ${error.response.status} (${error.response.statusText}). An error occurred trying to refresh the partner API key`);
      } else {
        consola.error("An error occurred trying to refresh the partner API key");
        consola.error(error);
      }
      process.exit(EXIT_AUTH_FAILURE);
    }
  }

  // PRIVATE METHODS

  static async #requestRefreshedTokens(firmId, tokenPair) {
    const BASE_URL = firmCredentials.getHost();
    const data = {
      client_id: process.env.SF_API_CLIENT_ID,
      client_secret: process.env.SF_API_SECRET,
      redirect_uri: encodeURIComponent("urn:ietf:wg:oauth:2.0:oob"),
      grant_type: "refresh_token",
      refresh_token: tokenPair.refreshToken,
      access_token: tokenPair.accessToken,
    };
    const instance = await AxiosFactory.createTokenInstanceForFirm(firmId);
    const response = await instance.post(`${BASE_URL}/f/${firmId}/oauth/token`, data);

    return response.data;
  }

  static async #promptForId(firmId = undefined) {
    consola.info(`NOTE: if you need to exit this process you can press "Ctrl/Cmmd + C"`);

    let firmIdPrompt;
    if (firmId) {
      firmIdPrompt = prompt(`Enter the firm ID (leave blank to use ${firmId}): `, { value: firmId });
    } else {
      firmIdPrompt = prompt("Enter the firm ID: ");
    }
    return firmIdPrompt.trim();
  }

  static async #openBrowser(firmId, scopes) {
    consola.info(`You need to authorize your APP in the browser now`);

    const redirectUri = encodeURIComponent("urn:ietf:wg:oauth:2.0:oob");
    const scope = encodeURIComponent(scopes);
    const SF_API_CLIENT_ID = process.env.SF_API_CLIENT_ID;
    const url = `${this.BASE_URL}/f/${firmId}/oauth/authorize?client_id=${SF_API_CLIENT_ID}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}`;

    await open(url);
  }

  static async #promptForAuthCode() {
    try {
      consola.log("Insert your credentials...");
      const authCode = prompt("Enter your API authorization code: ", {
        echo: "*",
      });
      return authCode.trim();
    } catch (error) {
      consola.error(error);
      process.exit(1);
    }
  }

  // Get Tokens for the first time with an authorization code
  static async #getFirmAccessToken(firmId, authCode, solid) {
    try {
      const grantType = "authorization_code";
      const redirectUri = encodeURIComponent("urn:ietf:wg:oauth:2.0:oob");
      const SF_API_CLIENT_ID = process.env.SF_API_CLIENT_ID;
      const SF_API_SECRET = process.env.SF_API_SECRET;
      const url = `${this.BASE_URL}/f/${firmId}/oauth/token?client_id=${SF_API_CLIENT_ID}&client_secret=${SF_API_SECRET}&redirect_uri=${redirectUri}&grant_type=${grantType}&code=${authCode}`;

      const instance = await AxiosFactory.createTokenInstanceForFirm(firmId);
      const response = await instance.post(url);

      if (solid) {
        firmCredentials.storeNewSolidTokenPair(firmId, response.data);
      } else {
        firmCredentials.storeNewTokenPair(firmId, response.data);
      }

      return true;
    } catch (error) {
      if (error.response) {
        consola.error(`Response Status: ${error.response.status} (${error.response.statusText})`);
        if (error.response.data?.error_description) {
          consola.error(`Error description: ${JSON.stringify(error.response.data.error_description)}`);
        }
      } else {
        consola.error("Failed to obtain the firm access token");
        consola.error(error);
      }
      process.exit(1);
    }
  }

  /**
   * Retrieve firm details and store the firm name in the credentials file
   * @param {Number} firmId
   */
  static async #getFirmName(firmId) {
    try {
      const instance = AxiosFactory.createInstance("firm", firmId);
      const response = await instance.get(`/user/firm`);
      if (response && response.data) {
        firmCredentials.storeFirmName(firmId, response.data.name);
      }
    } catch (error) {
      consola.debug("Failed to fetch firm name:", error.message);
    }
  }

}

module.exports = { SilverfinAuthorizer };
