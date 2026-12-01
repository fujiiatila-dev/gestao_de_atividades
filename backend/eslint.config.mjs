import tseslint from 'typescript-eslint';
export default [
  {ignores:['dist/**','node_modules/**']},
  ...tseslint.configs.recommended,
  {rules:{
    '@typescript-eslint/no-namespace':'off',
    '@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_',varsIgnorePattern:'^_',ignoreRestSiblings:true}]
  }}
];
