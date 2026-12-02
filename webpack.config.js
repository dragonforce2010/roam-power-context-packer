const path = require("node:path");

module.exports = {
  entry: "./src/index.ts",
  mode: "production",
  module: {
    rules: [
      { test: /\.tsx?$/, use: "ts-loader", exclude: /node_modules/ },
      // Theme and module stylesheets are embedded as strings and injected into style slots.
      { test: /\.css$/, type: "asset/source" },
    ],
  },
  resolve: { extensions: [".tsx", ".ts", ".js"] },
  // Roam provides these at runtime; the bundle must not ship its own copies.
  externals: {
    react: "React",
    "react-dom": "ReactDOM",
    "@blueprintjs/core": ["Blueprint", "Core"],
  },
  externalsType: "window",
  output: {
    filename: "extension.js",
    path: path.resolve(__dirname),
    library: { type: "module" },
  },
  experiments: { outputModule: true },
  performance: { maxAssetSize: 200 * 1024, maxEntrypointSize: 200 * 1024, hints: "error" },
};
