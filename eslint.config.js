import babel from "@babel/eslint-parser";
const rules = {
  "no-debugger": "error",
  "no-dupe-keys": "error",
  "no-unreachable": "error",
  "valid-typeof": "error",
};
export default [
  { ignores: ["dist/**", ".data/**", "node_modules/**", "test-results/**"] },
  { files: ["**/*.js", "**/*.mjs"], rules },
  {
    files: ["src/**/*.tsx", "src/**/*.ts"],
    languageOptions: {
      parser: babel,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { parserOpts: { plugins: ["typescript", "jsx"] } },
      },
    },
    rules,
  },
];
