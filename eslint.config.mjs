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
	},
	{
		// The rules of the game run without Phaser, see architect/ADR-001-game-rules.md.
		files: ['src/rules/**'],
		rules: {
			'no-restricted-imports': ['error', { patterns: [{ regex: '^(?!(\\./|~/rules/)(?!.*\\.\\.))', message: 'Rules import only from src/rules/.' }] }],
			// The types of Phaser are global, so they can be used without an import.
			'no-restricted-syntax': ['error', { selector: 'Identifier[name="Phaser"]', message: 'Rules do not use Phaser.' }]
		}
	}
)
