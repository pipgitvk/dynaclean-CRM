export function serialReportModelName(productName, model) {
  const product = String(productName || "").trim();
  const storedModel = String(model || "").trim();
  const suffixMatch = product.match(/(?:^|\s)([a-z0-9]+(?:-[a-z0-9]+)*)$/i);
  const suffix = suffixMatch?.[1] || "";

  if (/[a-z]/i.test(suffix) && /\d/.test(suffix)) return suffix;
  if (storedModel && /[a-z]/i.test(storedModel)) return storedModel;
  return product || storedModel;
}
