/**
 * Every address our servers answer and what each demands of whoever asks, read
 * from the code. Nothing is run: no server, no database.
 *
 * Read with TypeScript's own parser, not by pattern: a pattern that takes
 * comments out also takes `'/api/*'` for the start of one.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

export interface Address {
  /** `content-api GET /api/categories`: what a line of the table starts with. */
  name: string;
  demand: string;
  /** `workers/content-api/src/routes/categories.ts:183` */
  at: string;
}

export interface Read {
  addresses: Address[];
  /** Every `procedure()` of the servers that no address was found for. */
  unplaced: string[];
}

/** An address whose code asks nobody's name through `procedure()`. */
export const NOT_SAID = 'not said';

const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all']);
/** What a policy says that isn't about who may ask. */
const NOT_ABOUT_WHO = new Set(['rateLimit', 'cache', 'variesBySession']);
const PLACE: Record<string, string> = {
  requireOrgMembership: 'in the space',
  requireOrgManagement: 'owner or admin',
};

interface Source {
  file: string;
  tree: ts.SourceFile;
  /** `const` of the file, by name. */
  consts: Map<string, ts.Expression>;
  /** Where a name comes from: a file beside it, or the folder of a package. */
  imports: Map<string, { file: string; as: string }>;
}

/**
 * @param change A fault to plant in a file before it is read, for the test of
 *   the test
 */
export function readAddresses(
  root: string,
  change: (file: string, text: string) => string = (_file, text) => text
): Read {
  const addresses: Address[] = [];
  const unplaced: string[] = [];
  const workers = join(root, 'workers');
  for (const worker of readdirSync(workers).sort()) {
    const src = join(workers, worker, 'src');
    if (!existsSync(src)) continue;
    const sources = new Map(
      filesUnder(src).map((file) => [
        file,
        parse(file, change(relative(root, file), readFileSync(file, 'utf8'))),
      ])
    );
    const placed = new Set<ts.Node>();

    const visitApp = (source: Source, app: string, base: string) => {
      for (const call of callsIn(source.tree)) {
        const { expression } = call;
        const [first, ...rest] = call.arguments;
        if (
          !ts.isPropertyAccessExpression(expression) ||
          startOf(expression) !== app ||
          !first
        )
          continue;
        const method = expression.name.text;
        const line =
          source.tree.getLineAndCharacterOfPosition(expression.name.getStart())
            .line + 1;
        const at = `${relative(root, source.file)}:${line}`;
        if (method === 'route') {
          const mounted = rest[0];
          if (!mounted || !ts.isIdentifier(mounted))
            throw new Error(`${at}: can't read what is mounted here`);
          const from = source.imports.get(mounted.text);
          const target = from ? sources.get(from.file) : source;
          if (!target) throw new Error(`${at}: can't find ${mounted.text}`);
          const name =
            from?.as === 'default'
              ? defaultExportOf(target)
              : (from?.as ?? mounted.text);
          visitApp(target, name, join('/', base, wordOf(source, first, at)));
          continue;
        }
        if (method === 'on')
          throw new Error(`${at}: \`on\` is a way of writing not read here`);
        if (!METHODS.has(method)) continue;
        const demands = rest.flatMap((arg) => {
          const found = procedureOf(source, arg);
          if (!found) return [];
          placed.add(found);
          return [demandOf(source, found, at)];
        });
        addresses.push({
          name: `${worker} ${method.toUpperCase()} ${join('/', base, wordOf(source, first, at)).replace(/(.)\/$/, '$1')}`,
          demand: demands.length > 0 ? demands.join(' and ') : NOT_SAID,
          at,
        });
      }
    };

    const index = sources.get(join(src, 'index.ts'));
    if (!index) throw new Error(`${worker} has no src/index.ts`);
    for (const [name, value] of index.consts)
      if (isApp(value) && !isMounted(index, name)) visitApp(index, name, '/');

    for (const source of sources.values())
      for (const call of callsIn(source.tree))
        if (isProcedure(call) && !placed.has(call))
          unplaced.push(
            `${relative(root, source.file)}:${source.tree.getLineAndCharacterOfPosition(call.getStart()).line + 1}`
          );
  }
  return { addresses, unplaced };
}

function filesUnder(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory())
      return entry.name === '__tests__' ? [] : filesUnder(path);
    return /\.ts$/.test(path) && !/\.(test|d)\.ts$/.test(path) ? [path] : [];
  });
}

function parse(file: string, text = readFileSync(file, 'utf8')): Source {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const consts: Source['consts'] = new Map();
  const imports: Source['imports'] = new Map();
  for (const statement of tree.statements) {
    if (ts.isVariableStatement(statement))
      for (const one of statement.declarationList.declarations)
        if (ts.isIdentifier(one.name) && one.initializer)
          consts.set(one.name.text, plain(one.initializer));
    if (
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier)
    ) {
      const from = whereIs(file, statement.moduleSpecifier.text);
      const clause = statement.importClause;
      if (!from || !clause) continue;
      if (clause.name)
        imports.set(clause.name.text, { file: from, as: 'default' });
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings))
        for (const one of clause.namedBindings.elements)
          imports.set(one.name.text, {
            file: from,
            as: (one.propertyName ?? one.name).text,
          });
    }
  }
  return { file, tree, consts, imports };
}

function whereIs(file: string, specifier: string): string | undefined {
  const ours = /^@codex\/([\w-]+)/.exec(specifier);
  if (ours?.[1])
    return join(
      file.slice(0, file.lastIndexOf('/workers/')),
      'packages',
      ours[1],
      'src'
    );
  if (!specifier.startsWith('.')) return undefined;
  const base = join(dirname(file), specifier);
  return [`${base.replace(/\.js$/, '')}.ts`, join(base, 'index.ts')].find(
    (path) => existsSync(path)
  );
}

function callsIn(tree: ts.SourceFile): ts.CallExpression[] {
  const found: ts.CallExpression[] = [];
  const walk = (node: ts.Node) => {
    if (ts.isCallExpression(node)) found.push(node);
    ts.forEachChild(node, walk);
  };
  walk(tree);
  return found;
}

/** Past `as const`, `satisfies X` and brackets. */
function plain(node: ts.Expression): ts.Expression {
  return ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node)
    ? plain(node.expression)
    : node;
}

/** The name a chain starts with: `app` in `app.get(…).post(…)`. */
function startOf(node: ts.Expression): string | null {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node) || ts.isCallExpression(node))
    return startOf(node.expression);
  return null;
}

const isApp = (node: ts.Expression) =>
  (ts.isNewExpression(node) || ts.isCallExpression(node)) &&
  ts.isIdentifier(node.expression) &&
  ['Hono', 'createWorker'].includes(node.expression.text);

const isMounted = (source: Source, name: string) =>
  callsIn(source.tree).some(
    ({ expression, arguments: args }) =>
      ts.isPropertyAccessExpression(expression) &&
      expression.name.text === 'route' &&
      args[1] !== undefined &&
      ts.isIdentifier(args[1]) &&
      args[1].text === name
  );

function defaultExportOf(source: Source): string {
  for (const statement of source.tree.statements)
    if (
      ts.isExportAssignment(statement) &&
      ts.isIdentifier(statement.expression)
    )
      return statement.expression.text;
  throw new Error(`${source.file}: can't read what it exports`);
}

const isProcedure = (node: ts.Node): node is ts.CallExpression =>
  ts.isCallExpression(node) &&
  ts.isIdentifier(node.expression) &&
  /procedure$/i.test(node.expression.text);

function procedureOf(
  source: Source,
  argument: ts.Expression
): ts.CallExpression | null {
  const value = plain(argument);
  if (isProcedure(value)) return value;
  if (!ts.isIdentifier(value)) return null;
  const kept = source.consts.get(value.text);
  return kept && isProcedure(kept) ? kept : null;
}

/** What a name stands for, followed to where it is written down. */
function behind(
  source: Source,
  node: ts.Expression
): { source: Source; value: ts.Expression } | null {
  const value = plain(node);
  if (ts.isIdentifier(value)) {
    const kept = source.consts.get(value.text);
    if (kept) return behind(source, kept);
    const from = source.imports.get(value.text);
    if (!from) return null;
    const files = from.file.endsWith('.ts')
      ? [from.file]
      : filesUnder(from.file);
    for (const file of files) {
      if (!readFileSync(file, 'utf8').includes(`const ${from.as}`)) continue;
      const other = parse(file);
      const there = other.consts.get(from.as);
      if (there) return behind(other, there);
    }
    return null;
  }
  if (ts.isPropertyAccessExpression(value)) {
    const whole = behind(source, value.expression);
    if (!whole || !ts.isObjectLiteralExpression(whole.value)) return null;
    for (const part of whole.value.properties)
      if (
        ts.isPropertyAssignment(part) &&
        part.name.getText() === value.name.text
      )
        return behind(whole.source, part.initializer);
    return null;
  }
  return { source, value };
}

function wordOf(source: Source, node: ts.Expression, at: string): string {
  const found = behind(source, node);
  if (found && ts.isStringLiteralLike(found.value)) return found.value.text;
  throw new Error(`${at}: can't read \`${node.getText()}\``);
}

function demandOf(source: Source, call: ts.CallExpression, at: string): string {
  const options = call.arguments[0] && plain(call.arguments[0]);
  if (!options || !ts.isObjectLiteralExpression(options))
    throw new Error(`${at}: can't read what this procedure is given`);
  let policy: ts.Expression | undefined;
  for (const part of options.properties) {
    if (ts.isSpreadAssignment(part))
      throw new Error(`${at}: a demand may hide in \`...\``);
    if (part.name?.getText() !== 'policy') continue;
    policy = ts.isPropertyAssignment(part)
      ? plain(part.initializer)
      : source.consts.get('policy');
  }
  // `procedure()` without a policy asks for a session.
  if (!policy) return 'signed in';
  const kept = behind(source, policy);
  if (!kept || !ts.isObjectLiteralExpression(kept.value))
    throw new Error(`${at}: can't read this policy`);

  let auth = 'required';
  const more: string[] = [];
  for (const part of kept.value.properties) {
    if (!ts.isPropertyAssignment(part))
      throw new Error(`${at}: can't read a part of this policy`);
    const key = part.name.getText();
    const value = plain(part.initializer);
    if (NOT_ABOUT_WHO.has(key)) continue;
    if (key === 'auth') auth = wordOf(kept.source, value, at);
    else if (key === 'roles')
      more.push(`account: ${rolesOf(kept.source, value, at)}`);
    else if (PLACE[key]) {
      if (value.kind === ts.SyntaxKind.TrueKeyword) more.push(PLACE[key]);
      else if (value.kind !== ts.SyntaxKind.FalseKeyword)
        throw new Error(`${at}: \`${key}\` is neither true nor false`);
    } else
      throw new Error(
        `${at}: \`${key}\` is new in a policy. Say in read-addresses.ts whether it is about who may ask.`
      );
  }
  const who =
    {
      required: 'signed in',
      platform_owner: 'platform owner',
      none: 'anybody',
      optional: 'anybody, known if signed in',
      worker: 'another server of ours',
    }[auth] ?? auth;
  return [who, ...more.sort()].join(', ');
}

function rolesOf(source: Source, node: ts.Expression, at: string): string {
  const words = (from: Source, list: ts.Expression): string[] => {
    const found = behind(from, list);
    if (!found || !ts.isArrayLiteralExpression(found.value))
      throw new Error(`${at}: can't read these roles`);
    return found.value.elements.flatMap((one) =>
      ts.isSpreadElement(one)
        ? words(found.source, one.expression)
        : [wordOf(found.source, one, at)]
    );
  };
  return words(source, node).sort().join(' or ');
}
