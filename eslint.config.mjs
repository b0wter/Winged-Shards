import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
	js.configs.recommended,
	tseslint.configs.recommended,
	{
		rules: {
			'@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
			'@typescript-eslint/no-explicit-any': 'off',
			'@typescript-eslint/ban-ts-comment': 'off',
			'@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'with-single-extends' }],
			'@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
			// Existing findings; raise to 'error' once they are cleaned up.
			'no-case-declarations': 'warn',
			'no-empty': 'warn',
			'no-useless-assignment': 'warn',
			'no-var': 'warn',
			'prefer-const': 'warn'
		}
	}
)
