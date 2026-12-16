import firebaseRulesPlugin from "@firebase/eslint-plugin-security-rules";

export default [
  {
    ignores: ["dist/**/*", "frontend/.next/**/*", "node_modules/**/*"],
  },
  firebaseRulesPlugin.configs["flat/recommended"],
];
