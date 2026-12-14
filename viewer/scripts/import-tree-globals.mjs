#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DEFAULT_ENTRY = "util/layouthandler.ts";
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json"];

const GLOBAL_PATTERNS = [
    {name: "Worker", regex: /\bnew\s+Worker\s*\(/g},
    {name: "CSS.supports", regex: /\bCSS\s*\.\s*supports\s*\(/g},
    {name: "window", regex: /\bwindow\s*\./g},
    {name: "document", regex: /\bdocument\s*\./g},
];

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const entryArg = args.find((arg) => !arg.startsWith("--")) || DEFAULT_ENTRY;
const entryFile = resolvePath(ROOT, entryArg);

if (!entryFile) {
    console.error(`Unable to resolve entry file: ${entryArg}`);
    process.exit(1);
}

const graph = new Map();
const files = new Set();
const queue = [entryFile];

while (queue.length > 0) {
    const current = queue.shift();
    if (files.has(current)) continue;
    files.add(current);

    const content = safeRead(current);
    if (content == null) {
        graph.set(current, []);
        continue;
    }

    const imports = extractImports(content)
        .map((specifier) => resolveImport(current, specifier))
        .filter((resolved) => resolved !== undefined);

    graph.set(current, imports);
    for (const dep of imports) {
        if (!files.has(dep)) {
            queue.push(dep);
        }
    }
}

const hits = [];
for (const file of files) {
    const content = safeRead(file);
    if (content == null) continue;
    const fileHits = detectGlobals(file, content);
    if (fileHits.length > 0) {
        hits.push({file, hits: fileHits});
    }
}

const parentMap = buildParentMap(graph, entryFile);
const report = {
    entry: relative(entryFile),
    moduleCount: files.size,
    globalHits: hits.map((h) => ({
        file: relative(h.file),
        importPath: buildPath(entryFile, h.file, parentMap).map(relative),
        hits: h.hits,
    })),
};

if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exit(0);
}

printReport(report);

function printReport(data) {
    console.log(`Entry: ${data.entry}`);
    console.log(`Modules in tree: ${data.moduleCount}`);
    if (data.globalHits.length === 0) {
        console.log("No configured global patterns found.");
        return;
    }
    console.log("Global usage hits:");
    for (const item of data.globalHits) {
        console.log(`\n- ${item.file}`);
        if (item.importPath.length > 1) {
            console.log(`  path: ${item.importPath.join(" -> ")}`);
        }
        for (const hit of item.hits) {
            console.log(`  ${hit.pattern} @${hit.line}: ${hit.snippet}`);
        }
    }
}

function extractImports(content) {
    const specifiers = [];
    const patterns = [
        /\bimport\s+[^"'`]*["'`]([^"'`]+)["'`]/g,
        /\bexport\s+[^"'`]*from\s+["'`]([^"'`]+)["'`]/g,
        /\brequire\(\s*["'`]([^"'`]+)["'`]\s*\)/g,
        /\bimport\(\s*["'`]([^"'`]+)["'`]\s*\)/g,
    ];
    for (const pattern of patterns) {
        let match;
        while ((match = pattern.exec(content)) !== null) {
            specifiers.push(match[1]);
        }
    }
    return specifiers;
}

function resolveImport(fromFile, specifier) {
    if (specifier.startsWith("@/")) {
        return resolvePath(ROOT, specifier.substring(2));
    }
    if (specifier.startsWith(".")) {
        return resolvePath(path.dirname(fromFile), specifier);
    }
    if (path.isAbsolute(specifier)) {
        return resolvePath("/", specifier);
    }
    return undefined;
}

function resolvePath(base, target) {
    const normalized = target.replace(/\\/g, "/");
    const raw = path.resolve(base, normalized);

    const candidates = [];
    if (path.extname(raw)) {
        candidates.push(raw);
    } else {
        candidates.push(raw);
        for (const extension of SOURCE_EXTENSIONS) {
            candidates.push(`${raw}${extension}`);
            candidates.push(path.join(raw, `index${extension}`));
        }
    }

    for (const candidate of candidates) {
        try {
            const stat = fs.statSync(candidate);
            if (stat.isFile()) return candidate;
        } catch {
            continue;
        }
    }
    return undefined;
}

function safeRead(filePath) {
    try {
        return fs.readFileSync(filePath, "utf8");
    } catch {
        return null;
    }
}

function detectGlobals(file, content) {
    const lines = content.split(/\r?\n/);
    const found = [];
    for (const {name, regex} of GLOBAL_PATTERNS) {
        const localRegex = new RegExp(regex.source, regex.flags);
        let match;
        while ((match = localRegex.exec(content)) !== null) {
            const line = offsetToLine(lines, match.index);
            found.push({
                pattern: name,
                line,
                snippet: lines[line - 1].trim().slice(0, 180),
            });
        }
    }
    return found.sort((a, b) => a.line - b.line || a.pattern.localeCompare(b.pattern));
}

function offsetToLine(lines, offset) {
    let consumed = 0;
    for (let i = 0; i < lines.length; i++) {
        consumed += lines[i].length + 1;
        if (consumed > offset) return i + 1;
    }
    return lines.length;
}

function buildParentMap(graph, entry) {
    const parent = new Map();
    const visited = new Set([entry]);
    const q = [entry];
    parent.set(entry, undefined);
    while (q.length > 0) {
        const current = q.shift();
        const deps = graph.get(current) || [];
        for (const dep of deps) {
            if (visited.has(dep)) continue;
            visited.add(dep);
            parent.set(dep, current);
            q.push(dep);
        }
    }
    return parent;
}

function buildPath(entry, target, parentMap) {
    if (!parentMap.has(target)) return [entry, target];
    const pathList = [];
    let current = target;
    while (current !== undefined) {
        pathList.push(current);
        current = parentMap.get(current);
    }
    return pathList.reverse();
}

function relative(file) {
    return path.relative(ROOT, file).replace(/\\/g, "/");
}

