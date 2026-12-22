/* The V1–V8 stylesheets keep their own cascade inside one named layer. The V9
 * design system in app/v9 stays unlayered, so its short selectors win on order
 * of layers and never have to out-specify a rule written years earlier. */
export function styleLayers() {
  return {
    name: "hexamotion-style-layers",
    enforce: "pre",
    transform(source, id) {
      const file = id.split("?")[0].replaceAll("\\", "/");
      if (!/\/app\/[^/]+\.css$/.test(file)) return;
      return { code: "@layer v8 {\n" + source + "\n}\n", map: null };
    },
  };
}
