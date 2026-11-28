import React from "react";
import { useI18n } from "../lib/i18n";
import { findOption } from "../lib/customers";
import SearchSelect from "./SearchSelect";

// Customer of a production row: search the registered customers, pick one, or type a new name and add it (it is saved in the customer list for all next records).
// suggest.custOptions = the list (see lib/customers.js)   suggest.createCustomer(text) = adds the customer, returns the value to select (or null)
export default function CustomerSelect({ value, onChange, suggest, compact = true, className = "" }) {
  const { t } = useI18n();
  const options = suggest.custOptions || [];
  const hit = value ? findOption(options, value) : null;       // an old text ("阿拉美丁") shows as the customer it stands for
  return (
    <SearchSelect className={className} compact={compact} value={hit ? hit.value : value || ""} onChange={(v) => onChange(v)} options={options} showUnknown
      placeholder={t("searchCustomer")} searchPlaceholder={t("p_searchCust")} clearLabel={t("p_noCustomer")}
      creatable onCreate={suggest.createCustomer} createLabel={(txt) => t("p_addCustomerNamed").replace("{0}", txt)} />
  );
}
