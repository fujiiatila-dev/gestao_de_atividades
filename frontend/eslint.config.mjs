import tseslint from "typescript-eslint";
export default tseslint.config(
  { ignores: [".angular/**", "dist/**", "node_modules/**"] },
  ...tseslint.configs.recommended,
);
