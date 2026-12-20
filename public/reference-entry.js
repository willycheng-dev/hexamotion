// Direct links to reference files open the in-app reader. The reader fetches this
// markup without running the script, so it can render the selected page inline.
if (!new URL(location.href).searchParams.has("static") && (location.protocol === "https:" || location.protocol === "http:")) {
  const url = new URL("/", location.origin);
  url.searchParams.set("reference", /\/verification(?:\.en)?\.html$/.test(location.pathname) ? "verification" : "manual");
  url.searchParams.set("lang", /\/(?:english|verification\.en)\.html$/.test(location.pathname) ? "en" : "zh-Hant");
  url.hash = location.hash;
  location.replace(url);
}
