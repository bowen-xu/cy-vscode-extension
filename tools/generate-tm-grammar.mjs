import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDir = dirname(fileURLToPath(import.meta.url));
const extRoot = resolve(toolDir, '..');
const projectRoot = resolve(extRoot, '..');
const grammarPath = resolve(projectRoot, 'cyc/grammar/definition/Cy.g4');
const outputPath = resolve(extRoot, 'syntaxes/cy.tmLanguage.json');

const declarationKeywords = new Set([
  'as',
  'class',
  'def',
  'global',
  'lambda',
  'new',
  'nonlocal',
  'protocol'
]);

const controlKeywords = new Set([
  'break',
  'case',
  'continue',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'if',
  'import',
  'in',
  'match',
  'pass',
  'raise',
  'return',
  'try',
  'while'
]);

const operatorKeywords = new Set(['and', 'not', 'or']);
const languageLiterals = new Set(['False', 'None', 'True']);
const identifierLikeKeywords = new Set(['self']);
const typeConstructorKeywords = new Set([
  'array',
  'callable',
  'const',
  'cref',
  'dict',
  'ilist',
  'list',
  'optional',
  'ref',
  'set',
  'tuple',
  'type',
  'uref',
  'variant',
  'vref'
]);

function uniqueSorted(values) {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function extractQuotedLiterals(source) {
  return [...source.matchAll(/'((?:\\.|[^'\\])*)'/g)].map((match) => match[1]);
}

function extractRuleBody(source, ruleName) {
  const match = source.match(new RegExp(`${ruleName}\\s*\\n\\s*:\\s*([\\s\\S]*?)\\n\\s*;`));
  return match?.[1] ?? '';
}

function isWordLiteral(literal) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(literal);
}

const grammar = await readFile(grammarPath, 'utf8');
const wordLiterals = uniqueSorted(extractQuotedLiterals(grammar).filter(isWordLiteral));
const typeKeywords = uniqueSorted([
  ...extractQuotedLiterals(extractRuleBody(grammar, 'primitive_type_keyword')),
  ...extractQuotedLiterals(extractRuleBody(grammar, 'primitive_type_alias_keyword')),
  ...wordLiterals.filter((literal) => typeConstructorKeywords.has(literal))
].filter(isWordLiteral));
const typeKeywordSet = new Set(typeKeywords);

const declKeywords = uniqueSorted([
  ...wordLiterals.filter((literal) => declarationKeywords.has(literal)),
  ...declarationKeywords
]);
const ctrlKeywords = uniqueSorted(wordLiterals.filter((literal) => controlKeywords.has(literal)));
const builtinKeywords = uniqueSorted(wordLiterals.filter((literal) => {
  return !declarationKeywords.has(literal)
    && !controlKeywords.has(literal)
    && !operatorKeywords.has(literal)
    && !languageLiterals.has(literal)
    && !identifierLikeKeywords.has(literal)
    && !typeKeywordSet.has(literal);
}));

const tmGrammar = {
  $schema: 'https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json',
  name: 'Cy',
  scopeName: 'source.cy',
  patterns: [
    { include: '#comments' },
    { include: '#strings' },
    { include: '#decorators' },
    { include: '#function-definitions' },
    { include: '#class-definitions' },
    { include: '#keywords' },
    { include: '#types' },
    { include: '#builtins' },
    { include: '#constants' },
    { include: '#numbers' },
    { include: '#operators' }
  ],
  repository: {
    comments: {
      patterns: [
        {
          name: 'comment.line.number-sign.cy',
          match: '#.*$'
        }
      ]
    },
    strings: {
      patterns: [
        {
          name: 'string.quoted.triple.double.cy',
          begin: '"""',
          end: '"""',
          patterns: [{ name: 'constant.character.escape.cy', match: '\\\\.' }]
        },
        {
          name: 'string.quoted.triple.single.cy',
          begin: "'''",
          end: "'''",
          patterns: [{ name: 'constant.character.escape.cy', match: '\\\\.' }]
        },
        {
          name: 'string.quoted.double.cy',
          begin: '"',
          end: '"|$',
          patterns: [{ name: 'constant.character.escape.cy', match: '\\\\.' }]
        },
        {
          name: 'string.quoted.single.cy',
          begin: "'",
          end: "'|$",
          patterns: [{ name: 'constant.character.escape.cy', match: '\\\\.' }]
        }
      ]
    },
    decorators: {
      patterns: [
        {
          name: 'entity.name.function.decorator.cy',
          match: '^\\s*@[A-Za-z_][A-Za-z0-9_.]*'
        }
      ]
    },
    'function-definitions': {
      patterns: [
        {
          match: '\\b(def)\\s+([A-Za-z_][A-Za-z0-9_]*)',
          captures: {
            1: { name: 'keyword.other.declaration.cy' },
            2: { name: 'entity.name.function.cy' }
          }
        }
      ]
    },
    'class-definitions': {
      patterns: [
        {
          match: '\\b(class|protocol)\\s+([A-Za-z_][A-Za-z0-9_]*)',
          captures: {
            1: { name: 'keyword.other.declaration.cy' },
            2: { name: 'entity.name.type.class.cy' }
          }
        }
      ]
    },
    keywords: {
      patterns: [
        {
          name: 'keyword.control.cy',
          match: `\\b(${ctrlKeywords.join('|')})\\b`
        },
        {
          name: 'keyword.other.declaration.cy',
          match: `\\b(${declKeywords.join('|')})\\b`
        },
        {
          name: 'keyword.operator.logical.cy',
          match: `\\b(${uniqueSorted([...operatorKeywords]).join('|')})\\b`
        },
        {
          name: 'variable.language.self.cy',
          match: '\\b(self)\\b'
        }
      ]
    },
    types: {
      patterns: [
        {
          name: 'storage.type.cy',
          match: `\\b(${typeKeywords.join('|')})\\b`
        }
      ]
    },
    builtins: {
      patterns: builtinKeywords.length > 0
        ? [
            {
              name: 'support.function.builtin.cy',
              match: `\\b(${builtinKeywords.join('|')})\\b`
            }
          ]
        : []
    },
    constants: {
      patterns: [
        {
          name: 'constant.language.cy',
          match: `\\b(${uniqueSorted([...languageLiterals]).join('|')})\\b`
        }
      ]
    },
    numbers: {
      patterns: [
        { name: 'constant.numeric.hex.cy', match: '\\b0[xX][0-9a-fA-F_]+\\b' },
        { name: 'constant.numeric.octal.cy', match: '\\b0[oO][0-7_]+\\b' },
        { name: 'constant.numeric.binary.cy', match: '\\b0[bB][01_]+\\b' },
        { name: 'constant.numeric.float.cy', match: '\\b\\d[\\d_]*\\.[\\d_]*(?:[eE][+-]?[\\d_]+)?\\b' },
        { name: 'constant.numeric.float.cy', match: '\\b\\d[\\d_]*[eE][+-]?[\\d_]+\\b' },
        { name: 'constant.numeric.integer.cy', match: '\\b\\d[\\d_]*\\b' }
      ]
    },
    operators: {
      patterns: [
        {
          name: 'keyword.operator.cy',
          match: '->|//|\\*\\*|<<|>>|==|!=|<=|>=|[=+\\-*/%|&^<>]'
        }
      ]
    }
  }
};

const serialized = `${JSON.stringify(tmGrammar, null, 2)}\n`;

if (process.argv.includes('--check')) {
  const existing = await readFile(outputPath, 'utf8');
  if (existing !== serialized) {
    console.error('syntaxes/cy.tmLanguage.json is out of date with Cy.g4. Run npm run generate:syntax.');
    process.exit(1);
  }
} else {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, serialized, 'utf8');
}
