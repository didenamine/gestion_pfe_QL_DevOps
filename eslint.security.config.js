import security from "eslint-plugin-security";
import globals from "globals";

export default [
  security.configs.recommended,
  { files: ["**/*.js"], languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: globals.node } },
];