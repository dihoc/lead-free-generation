// Canonical domain is leadfreegeneration.org (user decision 13 Dec 2026).
// 301-redirect the .com domain to .org, preserving path and query.
// The _redirects domain rule alone did not take effect for .com live,
// so this middleware enforces it at the edge for every request.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === "leadfreegeneration.com" || url.hostname === "www.leadfreegeneration.com") {
    url.hostname = "leadfreegeneration.org";
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
