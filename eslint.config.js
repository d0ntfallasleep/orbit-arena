import ts from "typescript-eslint";
export default [
  {
    files: ["{client,shared,server}/**/*.ts"],
    languageOptions: {
      parser: ts.parser,
      parserOptions: { project: "./tsconfig.json" },
    },
    plugins: { "@typescript-eslint": ts.plugin },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
];
