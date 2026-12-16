/** Full report as JSON, stable key order, ready for dashboards or diffing. */
export function renderJson(report) {
  return `${JSON.stringify(report, null, 2)}\n`;
}
