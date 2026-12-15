const apiUtils = require("../utils/apiUtils");
const { consola } = require("consola");
const { AxiosFactory } = require("./axiosFactory");
const { SilverfinAuthorizer } = require("./silverfinAuthorizer");

const MAX_PAGES = 50;
const PER_PAGE = 200;

apiUtils.checkRequiredEnvVariables();

async function authorizeFirm(firmId, options = {}) {
  return SilverfinAuthorizer.authorizeFirm(firmId, options);
}

async function refreshFirmTokens(firmId) {
  return SilverfinAuthorizer.refreshFirm(firmId);
}

async function refreshPartnerToken(partnerId) {
  return SilverfinAuthorizer.refreshPartner(partnerId);
}

async function createReconciliationText(type, envId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`reconciliations`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function readReconciliationTexts(type, envId, page = 1) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`reconciliations`, {
      params: { page: page, per_page: PER_PAGE },
    });
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function readReconciliationTextById(type, envId, id) {
  const instance = AxiosFactory.createInstance(type, envId);

  try {
    const response = await instance.get(`reconciliations/${id}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

/**
 * Find reconciliation by handle. We only look for templates that are not from Partners (because technically they don't belong to the current firm). If we find a template from Partners we will skip it and continue looking for the next one.
 * @param {String} type | Firm or Partner
 * @param {Number} envId | Firm ID or Partner ID
 * @param {String} handle
 * @param {Number} page
 * @returns {Object} Reconciliation Text object
 */
async function findReconciliationTextByHandle(type, envId, handle, page = 1) {
  const reconciliations = await readReconciliationTexts(type, envId, page);

  // No data. Not found
  if (reconciliations.length == 0) {
    return null;
  }
  const reconciliationTexts = reconciliations.filter((element) => element["handle"] === handle);

  if (reconciliationTexts.length != 0) {
    for (const reconciliationText of reconciliationTexts) {
      // Template from Partners. Skip it
      if (Object.hasOwn(reconciliationText, "marketplace_template_id") && reconciliationText.marketplace_template_id != null) {
        continue;
      }
      // Only return reconciliations were liquid code is not hidden
      if (Object.hasOwn(reconciliationText, "text")) {
        return reconciliationText;
      }
    }
  }
  return findReconciliationTextByHandle(type, envId, handle, page + 1);
}

async function updateReconciliationText(type, envId, reconciliationId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`reconciliations/${reconciliationId}`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.validationErrorHandler(error);
    return response;
  }
}

async function readReconciliationTextDetails(type, envId, companyId, periodId, reconciliationId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/reconciliations/${reconciliationId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getReconciliationCustom(type, envId, companyId, periodId, reconciliationId, page = 1) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/reconciliations/${reconciliationId}/custom`, { params: { page: page, per_page: PER_PAGE } });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getReconciliationResults(type, envId, companyId, periodId, reconciliationId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/reconciliations/${reconciliationId}/results`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function readSharedParts(type, envId, page = 1) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`shared_parts`, {
      params: { page: page, per_page: PER_PAGE },
    });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function readSharedPartById(type, envId, sharedPartId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`shared_parts/${sharedPartId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function findSharedPartByName(type, envId, sharedPartName, page = 1) {
  const response = await readSharedParts(type, envId, page);
  const sharedParts = response.data;
  // No data
  if (sharedParts.length == 0) {
    return null;
  }
  const sharedPart = sharedParts.find((element) => element["name"] === sharedPartName);
  if (sharedPart) {
    return sharedPart;
  } else {
    return findSharedPartByName(type, envId, sharedPartName, page + 1);
  }
}

async function updateSharedPart(type, envId, sharedPartId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`shared_parts/${sharedPartId}`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.validationErrorHandler(error);
    return response;
  }
}

async function createSharedPart(type, envId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`shared_parts`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function addSharedPartToReconciliation(type, envId, sharedPartId, reconciliationId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`reconciliations/${reconciliationId}/shared_parts/${sharedPartId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function removeSharedPartFromReconciliation(type, envId, sharedPartId, reconciliationId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.delete(`reconciliations/${reconciliationId}/shared_parts/${sharedPartId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function createExportFile(type, envId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`export_files`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function updateExportFile(type, envId, exportFileId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`export_files/${exportFileId}`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.validationErrorHandler(error);
    return response;
  }
}

async function readExportFiles(type, envId, page = 1) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`export_files`, {
      params: { page: page, per_page: PER_PAGE },
    });
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function readExportFileById(type, envId, exportFileId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`export_files/${exportFileId}`);
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

/**
 * Find an export file by its name_nl.
 * @returns {Promise<object|null>} The export file, null when not found, or `{ dutchDisabled: true }` when no
 * entry on the page has a name_nl (Dutch disabled, #232), so no name can be matched.
 */
async function findExportFileByName(type, envId, exportFileName, page = 1) {
  const exportFiles = await readExportFiles(type, envId, page);
  // No data
  if (exportFiles.length == 0) {
    return null;
  }
  const exportFile = exportFiles.find((element) => element["name_nl"] === exportFileName);
  // Match first: one entry with a blank name_nl must not hide a template that is on this page
  if (!exportFile && exportFiles.every((element) => !element.name_nl)) {
    return { dutchDisabled: true };
  }
  if (exportFile) {
    return await readExportFileById(type, envId, exportFile.id);
  } else {
    return findExportFileByName(type, envId, exportFileName, page + 1);
  }
}

async function addSharedPartToExportFile(type, envId, sharedPartId, exportFileId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`export_files/${exportFileId}/shared_parts/${sharedPartId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function removeSharedPartFromExportFile(type, envId, sharedPartId, exportFileId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.delete(`export_files/${exportFileId}/shared_parts/${sharedPartId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function createAccountTemplate(type, envId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`account_templates`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function updateAccountTemplate(type, envId, accountTemplateId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`account_templates/${accountTemplateId}`, attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.validationErrorHandler(error);
    return response;
  }
}

async function readAccountTemplates(type, envId, page = 1) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`account_templates`, {
      params: { page: page, per_page: PER_PAGE },
    });
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function readAccountTemplateById(type, envId, accountTemplateId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`account_templates/${accountTemplateId}`);
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

/**
 * Find an account template by its name_nl.
 * @returns {Promise<object|null>} The account template, null when not found, or `{ dutchDisabled: true }` when no
 * entry on the page has a name_nl (Dutch disabled, #232), so no name can be matched.
 */
async function findAccountTemplateByName(type, envId, accountTemplateName, page = 1) {
  const accountTemplates = await readAccountTemplates(type, envId, page);
  // No data
  if (accountTemplates.length == 0) {
    return null;
  }
  const accountTemplate = accountTemplates.find((element) => element["name_nl"] === accountTemplateName);
  // Match first: one entry with a blank name_nl must not hide a template that is on this page
  if (!accountTemplate && accountTemplates.every((element) => !element.name_nl)) {
    return { dutchDisabled: true };
  }
  if (accountTemplate) {
    return await readAccountTemplateById(type, envId, accountTemplate.id);
  } else {
    return findAccountTemplateByName(type, envId, accountTemplateName, page + 1);
  }
}

async function addSharedPartToAccountTemplate(type, envId, sharedPartId, accountTemplateId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post(`account_templates/${accountTemplateId}/shared_parts/${sharedPartId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function removeSharedPartFromAccountTemplate(type, envId, sharedPartId, accountTemplateId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.delete(`account_templates/${accountTemplateId}/shared_parts/${sharedPartId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getAccountTemplateCustom(type, envId, companyId, periodId, accountTemplateId, page = 1) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/accounts/${accountTemplateId}/custom`, { params: { page: page, per_page: 200 } });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getAccountTemplateResults(type, envId, companyId, periodId, accountTemplateId) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/accounts/${accountTemplateId}/results`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function createTestRun(firmId, attributes, templateType) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  let response;
  try {
    switch (templateType) {
      case "accountTemplate":
        response = await instance.post("account_templates/test", attributes);
        break;
      case "reconciliationText":
        response = await instance.post("reconciliations/test", attributes);
        break;
      default:
        consola.error(`Template type is missing or invalid`);
        process.exit();
    }
  } catch (error) {
    response = await apiUtils.responseErrorHandler(error);
  }
  return response;
}

async function createPreviewRun(firmId, attributes, templateType) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  let response;
  try {
    switch (templateType) {
      case "accountTemplate":
        response = await instance.post("account_templates/render", attributes);
        break;
      case "reconciliationText":
        response = await instance.post("reconciliations/render", attributes);
        break;
      default:
        consola.error(`Template type is missing or invalid`);
        process.exit();
    }
  } catch (error) {
    response = await apiUtils.responseErrorHandler(error);
  }
  return response;
}

async function readTestRun(firmId, testId, templateType) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  let response;
  try {
    switch (templateType) {
      case "accountTemplate":
        response = await instance.get(`account_templates/test_runs/${testId}`);
        break;
      case "reconciliationText":
        response = await instance.get(`reconciliations/test_runs/${testId}`);
        break;
      default:
        consola.error(`Template type is missing or invalid`);
        process.exit();
    }
  } catch (error) {
    response = await apiUtils.responseErrorHandler(error);
  }
  return response;
}

async function getPeriods(firmId, companyId, page = 1) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods`, {
      params: { page: page, per_page: PER_PAGE },
    });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getAllPeriods(firmId, companyId) {
  const fetchPage = async (page) => {
    const response = await getPeriods(firmId, companyId, page);
    if (!response || !response.data) {
      return [];
    }

    return response.data || [];
  };

  const items = [];
  let page = 1;
  let hasMore = true;

  while (hasMore && page <= MAX_PAGES) {
    const pageData = await fetchPage(page);
    items.push(...pageData);
    hasMore = pageData.length === PER_PAGE;
    page++;
  }

  if (page > MAX_PAGES) {
    consola.warn(`Reached maximum page limit (${MAX_PAGES}) while fetching company periods. There might be more data available.`);
  }

  return items;
}

function findPeriod(periodId, periodsArray) {
  return periodsArray.find((period) => period.id == periodId);
}

async function getCompanyDrop(firmId, companyId) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/companies/${companyId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}
async function getCompanyCustom(firmId, companyId) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/companies/${companyId}/custom`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getPeriodCustom(firmId, companyId, periodId, page = 1) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/custom`, { params: { page: page, per_page: PER_PAGE } });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getAllPeriodCustom(firmId, companyId, periodId) {
  const fetchPage = async (page) => {
    const response = await getPeriodCustom(firmId, companyId, periodId, page);
    if (!response || !response.data) {
      return [];
    }

    return response.data || [];
  };

  const items = [];
  let page = 1;
  let hasMore = true;

  while (hasMore && page <= MAX_PAGES) {
    const pageData = await fetchPage(page);
    items.push(...pageData);
    hasMore = pageData.length === PER_PAGE;
    page++;
  }

  if (page > MAX_PAGES) {
    consola.warn(`Reached maximum page limit (${MAX_PAGES}) while fetching period custom drop data. There might be more data available.`);
  }

  return items;
}

// The period/reconciliation/account `/custom` endpoints accept a BULK
// `{ properties: [...] }` body (verified live); the company `/custom` endpoint
// does NOT — it returns 400 unless each custom is POSTed as a single
// `{ namespace, key, value }` object, hence the per-property loop there.
// All four use batchResponseErrorHandler so one failed write (e.g. 422) is
// counted as a failure by the caller instead of aborting the whole batch.
async function updateReconciliationCustom(firmId, companyId, periodId, reconciliationId, properties) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.post(`/companies/${companyId}/periods/${periodId}/reconciliations/${reconciliationId}/custom`, { properties });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    return apiUtils.batchResponseErrorHandler(error);
  }
}

async function updateCompanyCustom(firmId, companyId, properties) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  const results = [];
  for (const prop of properties) {
    try {
      const response = await instance.post(`/companies/${companyId}/custom`, prop);
      apiUtils.responseSuccessHandler(response);
      results.push(response);
    } catch (error) {
      try {
        results.push(apiUtils.batchResponseErrorHandler(error));
      } catch (networkError) {
        results.push({ status: 0, statusText: networkError.message });
      }
    }
  }
  return results;
}

async function updatePeriodCustom(firmId, companyId, periodId, properties) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.post(`/companies/${companyId}/periods/${periodId}/custom`, { properties });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    return apiUtils.batchResponseErrorHandler(error);
  }
}

async function updateAccountCustom(firmId, companyId, periodId, accountId, properties) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.post(`/companies/${companyId}/periods/${periodId}/accounts/${accountId}/custom`, { properties });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    return apiUtils.batchResponseErrorHandler(error);
  }
}

async function getWorkflows(firmId, companyId, periodId) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/workflows`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getWorkflowInformation(firmId, companyId, periodId, workflowId, page = 1) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/workflows/${workflowId}/reconciliations`, { params: { page: page, per_page: PER_PAGE } });
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function findReconciliationInWorkflow(firmId, reconciliationHandle, companyId, periodId, workflowId, page = 1) {
  const response = await getWorkflowInformation(firmId, companyId, periodId, workflowId, page);
  const workflowArray = response.data;
  // No data
  if (workflowArray.length == 0) {
    consola.log(`Reconciliation ${reconciliationHandle} not found in workflow id ${workflowId}`);
    return;
  }
  const reconciliationText = workflowArray.find((reconciliation) => reconciliation.handle == reconciliationHandle);
  if (reconciliationText) {
    return reconciliationText;
  } else {
    return findReconciliationInWorkflow(firmId, reconciliationHandle, companyId, periodId, workflowId, page + 1);
  }
}

async function findReconciliationInWorkflows(firmId, reconciliationHandle, companyId, periodId) {
  // Get data from all workflows
  const responseWorkflows = await getWorkflows(firmId, companyId, periodId);
  // Check in each workflow
  for (const workflow of responseWorkflows?.data ?? []) {
    const reconciliationInformation = await findReconciliationInWorkflow(firmId, reconciliationHandle, companyId, periodId, workflow.id);
    // Found
    if (reconciliationInformation) {
      return reconciliationInformation;
    }
  }
  // Not found
  consola.warn(`Reconciliation "${reconciliationHandle}" not found in any workflow`);
}

async function getAccountDetails(firmId, companyId, periodId, accountId) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`companies/${companyId}/periods/${periodId}/accounts/${accountId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function findAccountByNumber(firmId, companyId, periodId, accountNumber, page = 1) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`companies/${companyId}/periods/${periodId}/accounts`, {
      params: { page: page },
    });

    const accounts = response.data;

    // No data - end of pagination
    if (accounts.length === 0) {
      return null;
    }

    // Look for the account in this page
    const account = accounts.find((acc) => acc.account.number === accountNumber);
    if (account) {
      return account;
    }

    // Not found in this page, try next page
    return findAccountByNumber(firmId, companyId, periodId, accountNumber, page + 1);
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

// Liquid Linter
// attributes should be JSON
async function verifyLiquid(firmId, attributes) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const config = { headers: { "Content-Type": "application/json" } };
    const response = await instance.post("reconciliations/verify_liquid", attributes, config);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getFirmDetails(firmId) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/user/firm`);
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function createExportFileInstance(firmId, companyId, periodId, exportFileId) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.post(`/companies/${companyId}/periods/${periodId}/export_file_instances`, { export_file_id: exportFileId });
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function getExportFileInstance(firmId, companyId, periodId, exportFileInstanceId) {
  const instance = AxiosFactory.createInstance("firm", firmId);
  try {
    const response = await instance.get(`/companies/${companyId}/periods/${periodId}/export_file_instances/${exportFileInstanceId}`);
    apiUtils.responseSuccessHandler(response);
    return response.data;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function createSamplerRun(partnerId, attributes) {
  const instance = AxiosFactory.createInstance("partner", partnerId);
  try {
    const response = await instance.post("liquid_sampler/run", attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

async function readSamplerRun(partnerId, samplerId) {
  const instance = AxiosFactory.createInstance("partner", partnerId);
  try {
    const response = await instance.get(`liquid_sampler/${samplerId}`);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

/**
 * Trigger the Data Copier for a destination firm. It copies a source company's data (account values,
 * text properties, people/company drop and configuration) into a brand-new company in the destination
 * firm. The copy runs as a fire-and-forget async Sidekiq job: a `202 {"status":"enqueued"}` response
 * only means the copy was accepted, not that the new company already exists. There is no status endpoint
 * — the only failure signal is a destination company whose name ends in `_FAILED`.
 *
 * The endpoint is firm-scoped on the v4 firm API (`/api/v4/f/:id/company_data_copier/run`): the
 * destination firm is the `:id` in the path. The firm axios instance's baseURL is already
 * `/api/v4/f/:id`, so we POST the relative `company_data_copier/run` path and inherit that baseURL
 * along with the destination firm's token, staging Basic-auth and token-refresh interceptor.
 * @param {String} type - Environment type (only "firm" is supported)
 * @param {Number} envId - Destination firm id — the `:id` in the URL path and whose token authenticates the request
 * @param {Object} attributes - { source_company_id, source_ledger_ids }
 * @returns {Object|undefined} - The axios response. A 422 is returned (not exited) as the error response,
 * whose `.data` is set, so callers must check `response.status` rather than only `response.data`.
 * Undefined for a 400/404 handled by responseErrorHandler.
 */
async function runCompanyDataCopier(type, envId, attributes) {
  const instance = AxiosFactory.createInstance(type, envId);
  try {
    const response = await instance.post("company_data_copier/run", attributes);
    apiUtils.responseSuccessHandler(response);
    return response;
  } catch (error) {
    // responseErrorHandler exits on 422, which leaves the caller no room to explain it. Log and return
    // the 422 response instead so copyCompanyData can add the likely cause (stack mismatch).
    if (error?.response?.status === 422) {
      return apiUtils.batchResponseErrorHandler(error);
    }
    const response = await apiUtils.responseErrorHandler(error);
    return response;
  }
}

module.exports = {
  authorizeFirm,
  refreshFirmTokens,
  refreshPartnerToken,
  createReconciliationText,
  readReconciliationTexts,
  readReconciliationTextById,
  updateReconciliationText,
  findReconciliationTextByHandle,
  readReconciliationTextDetails,
  getReconciliationCustom,
  getReconciliationResults,
  readSharedParts,
  readSharedPartById,
  findSharedPartByName,
  updateSharedPart,
  createSharedPart,
  addSharedPartToReconciliation,
  removeSharedPartFromReconciliation,
  createExportFile,
  updateExportFile,
  readExportFiles,
  readExportFileById,
  findExportFileByName,
  addSharedPartToExportFile,
  removeSharedPartFromExportFile,
  createAccountTemplate,
  updateAccountTemplate,
  readAccountTemplates,
  readAccountTemplateById,
  findAccountTemplateByName,
  addSharedPartToAccountTemplate,
  removeSharedPartFromAccountTemplate,
  getAccountTemplateCustom,
  getAccountTemplateResults,
  readTestRun,
  createTestRun,
  createPreviewRun,
  getPeriods,
  getAllPeriods,
  findPeriod,
  getCompanyDrop,
  getCompanyCustom,
  getPeriodCustom,
  getAllPeriodCustom,
  updateReconciliationCustom,
  updateCompanyCustom,
  updatePeriodCustom,
  updateAccountCustom,
  getWorkflows,
  getWorkflowInformation,
  findReconciliationInWorkflow,
  findReconciliationInWorkflows,
  getAccountDetails,
  findAccountByNumber,
  verifyLiquid,
  getFirmDetails,
  createExportFileInstance,
  getExportFileInstance,
  createSamplerRun,
  readSamplerRun,
  runCompanyDataCopier,
};
