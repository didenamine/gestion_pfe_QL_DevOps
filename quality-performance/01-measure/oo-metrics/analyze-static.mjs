import fs from "node:fs";
import path from "node:path";
import { parse } from "espree";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const OUT_OO = path.join(ROOT, "quality-performance", "01-measure", "oo-metrics");
const OUT_SCOPE = path.join(ROOT, "quality-performance", "00-scope");

function walkJs(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkJs(full));
    else if (entry.isFile() && entry.name.endsWith(".js")) results.push(full);
  }
  return results.sort();
}

function rel(p) {
  return path.relative(ROOT, p).replace(/\\/g, "/");
}

function parseFile(filePath) {
  const code = fs.readFileSync(filePath, "utf8");
  const ast = parse(code, {
    ecmaVersion: "latest",
    sourceType: "module",
    loc: true,
    range: true,
    comment: false,
  });
  return { code, ast };
}

// Generic AST walker using espree VisitorKeys
import { VisitorKeys } from "espree";
function walkAst(node, visitors, ancestors = []) {
  if (!node || typeof node !== "object") return;
  if (visitors[node.type]) visitors[node.type](node, ancestors);
  const keys = VisitorKeys[node.type] || [];
  ancestors.push(node);
  for (const key of keys) {
    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) {
        if (item && typeof item.type === "string") walkAst(item, visitors, ancestors);
      }
    } else if (child && typeof child.type === "string") {
      walkAst(child, visitors, ancestors);
    }
  }
  ancestors.pop();
}

// Cyclomatic Complexity of a function/method node: 1 + decision points
function computeCyclomatic(fnNode) {
  let cc = 1;
  function visit(node, isRoot = false) {
    if (!node || typeof node !== "object") return;
    // Do not recurse into nested function/class declarations/expressions for this method's CC
    if (!isRoot && (node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression" || node.type === "ClassDeclaration" || node.type === "ClassExpression")) {
      return;
    }
    switch (node.type) {
      case "IfStatement":
      case "ConditionalExpression":
      case "ForStatement":
      case "ForInStatement":
      case "ForOfStatement":
      case "WhileStatement":
      case "DoWhileStatement":
      case "CatchClause":
        cc += 1;
        break;
      case "SwitchCase":
        if (node.test !== null) cc += 1;
        break;
      case "LogicalExpression":
        if (node.operator === "&&" || node.operator === "||" || node.operator === "??") cc += 1;
        break;
    }
    const keys = VisitorKeys[node.type] || [];
    for (const key of keys) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item.type === "string") visit(item, false);
        }
      } else if (child && typeof child.type === "string") {
        visit(child, false);
      }
    }
  }
  visit(fnNode.body || fnNode, true);
  return cc;
}

// Cognitive Complexity (SonarSource-aligned approximation)
function computeCognitive(fnNode) {
  let score = 0;

  function visit(node, nesting, lastBoolOp) {
    if (!node || typeof node !== "object") return;
    if (node.type === "ClassDeclaration" || node.type === "ClassExpression") return;
    if ((node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression") && node !== fnNode) {
      // Nested function increases nesting level for its body
      visit(node.body, nesting + 1, null);
      return;
    }

    const keys = VisitorKeys[node.type] || [];
    const recurseChildren = (nextNesting, boolOp = null) => {
      for (const key of keys) {
        const child = node[key];
        if (Array.isArray(child)) {
          for (const item of child) {
            if (item && typeof item.type === "string") visit(item, nextNesting, boolOp);
          }
        } else if (child && typeof child.type === "string") {
          visit(child, nextNesting, boolOp);
        }
      }
    };

    switch (node.type) {
      case "IfStatement": {
        score += 1 + nesting;
        visit(node.test, nesting, null);
        visit(node.consequent, nesting + 1, null);
        if (node.alternate) {
          if (node.alternate.type === "IfStatement") {
            // else if: +1, no nesting increment for the chain
            score += 1;
            visit(node.alternate.test, nesting, null);
            visit(node.alternate.consequent, nesting + 1, null);
            if (node.alternate.alternate) {
              score += 1;
              visit(node.alternate.alternate, nesting + 1, null);
            }
          } else {
            score += 1; // else
            visit(node.alternate, nesting + 1, null);
          }
        }
        return;
      }
      case "SwitchStatement":
        score += 1 + nesting;
        visit(node.discriminant, nesting, null);
        for (const c of node.cases) visit(c, nesting + 1, null);
        return;
      case "ForStatement":
      case "ForInStatement":
      case "ForOfStatement":
      case "WhileStatement":
      case "DoWhileStatement":
      case "CatchClause":
      case "ConditionalExpression":
        score += 1 + nesting;
        recurseChildren(nesting + 1, null);
        return;
      case "BreakStatement":
      case "ContinueStatement":
        if (node.label) score += 1;
        return;
      case "LogicalExpression": {
        const op = node.operator;
        if (op !== lastBoolOp && (op === "&&" || op === "||" || op === "??")) {
          score += 1;
        }
        visit(node.left, nesting, op);
        visit(node.right, nesting, op);
        return;
      }
      default:
        recurseChildren(nesting, null);
    }
  }

  visit(fnNode.body || fnNode, 0, null);
  return score;
}

// 1. Extract Endpoint Inventory
function extractEndpoints() {
  const mountFiles = [
    ["Authentication", "/api/auth", "src/modules/Authentication/routes/auth.routes.js"],
    ["Authentication", "/api", "src/modules/Authentication/routes/user.routes.js"],
    ["Team_A", "/api/project", "src/modules/Team_A/routes/project.routes.js"],
    ["Team_A", "/api/project/sprints", "src/modules/Team_A/routes/sprint.routes.js"],
    ["Team_A", "/api/dashboard", "src/modules/Team_A/routes/dashboard.routes.js"],
    ["Team_B", "/api/user-story", "src/modules/Team_B/routes/UserStory.routes.js"],
    ["Team_B", "/api/report", "src/modules/Team_B/routes/Report.routes.js"],
    ["Team_C", "/api/tasks", "src/modules/Team_C/routes/task.routes.js"],
    ["Team_C", "/api/tasks/history", "src/modules/Team_C/routes/taskHistory.routes.js"],
    ["Team_D", "/api/meetings", "src/modules/Team_D/routes/meeting.routes.js"],
    ["Team_D", "/api/validations", "src/modules/Team_D/routes/validation.routes.js"],
  ];

  const rows = [];
  for (const [mod, prefix, fileRel] of mountFiles) {
    const full = path.join(ROOT, fileRel);
    const { ast } = parseFile(full);
    walkAst(ast, {
      CallExpression(node) {
        if (
          node.callee.type === "MemberExpression" &&
          node.callee.object.type === "Identifier" &&
          node.callee.object.name === "router" &&
          node.callee.property.type === "Identifier" &&
          ["get", "post", "put", "patch", "delete"].includes(node.callee.property.name)
        ) {
          const method = node.callee.property.name.toUpperCase();
          const arg0 = node.arguments[0];
          if (!arg0 || arg0.type !== "Literal") return;
          const sub = arg0.value;
          const fullPath = (prefix + (sub === "/" ? "" : sub)).replace(/\/+/g, "/");
          const code = fs.readFileSync(full, "utf8");
          const middlewares = node.arguments
            .slice(1, -1)
            .map((a) => code.slice(a.range[0], a.range[1]).replace(/\s+/g, " "));
          const handlerNode = node.arguments[node.arguments.length - 1];
          const handler = handlerNode ? code.slice(handlerNode.range[0], handlerNode.range[1]).replace(/\s+/g, " ") : "";
          rows.push({
            module: mod,
            method,
            path: fullPath,
            routeFile: fileRel,
            middlewares: middlewares.join("; "),
            handler,
          });
        }
      },
    });
  }

  const csvLines = [
    "module,method,path,route_file,middlewares,handler",
    ...rows.map((r) =>
      [r.module, r.method, r.path, r.routeFile, r.middlewares, r.handler]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    ),
  ];
  fs.writeFileSync(path.join(OUT_SCOPE, "endpoint-inventory.csv"), csvLines.join("\n") + "\n", "utf8");
  return rows;
}

// 2. Analyze files, dependencies, functions, and classes
function analyzeCodebase() {
  const srcFiles = walkJs(SRC_DIR);
  const allFiles = [path.join(ROOT, "server.js"), ...srcFiles];

  const fileInfos = new Map();
  const classes = [];
  const allFunctions = [];

  for (const f of allFiles) {
    const r = rel(f);
    const { code, ast } = parseFile(f);
    const imports = []; // { source, resolvedRel, specifiers: [{local, imported}] }
    const exportsList = [];

    for (const stmt of ast.body) {
      if (stmt.type === "ImportDeclaration") {
        const src = stmt.source.value;
        let resolvedRel = null;
        let kind = "external";
        if (src.startsWith(".")) {
          kind = "internal";
          resolvedRel = rel(path.resolve(path.dirname(f), src));
        }
        const specifiers = stmt.specifiers.map((sp) => ({
          type: sp.type,
          local: sp.local.name,
          imported: sp.imported ? sp.imported.name : sp.type === "ImportDefaultSpecifier" ? "default" : "*",
        }));
        imports.push({ source: src, kind, resolvedRel, specifiers });
      } else if (stmt.type === "ExportNamedDeclaration" || stmt.type === "ExportDefaultDeclaration") {
        exportsList.push(stmt.type);
      }
    }

    // Collect top-level & exported functions in src/ for complementary complexity analysis
    if (r.startsWith("src/")) {
      walkAst(ast, {
        FunctionDeclaration(node, ancestors) {
          const inClass = ancestors.some((a) => a.type === "ClassDeclaration" || a.type === "ClassExpression");
          if (inClass) return;
          allFunctions.push({
            file: r,
            name: node.id ? node.id.name : "(anonymous)",
            line: node.loc.start.line,
            cc: computeCyclomatic(node),
            cognitive: computeCognitive(node),
            loc: node.loc.end.line - node.loc.start.line + 1,
          });
        },
        VariableDeclarator(node, ancestors) {
          const inClass = ancestors.some((a) => a.type === "ClassDeclaration" || a.type === "ClassExpression");
          if (inClass) return;
          if (node.init && (node.init.type === "ArrowFunctionExpression" || node.init.type === "FunctionExpression")) {
            // Only top-level or module-scope functions
            const inFn = ancestors.some((a) => a.type === "FunctionDeclaration" || a.type === "FunctionExpression" || a.type === "ArrowFunctionExpression");
            if (!inFn) {
              allFunctions.push({
                file: r,
                name: node.id?.name || "(anonymous)",
                line: node.loc.start.line,
                cc: computeCyclomatic(node.init),
                cognitive: computeCognitive(node.init),
                loc: node.init.loc.end.line - node.init.loc.start.line + 1,
              });
            }
          }
        },
      });
    }

    // Collect classes
    walkAst(ast, {
      ClassDeclaration(node) {
        classes.push({ file: r, node, imports, code });
      },
      ClassExpression(node) {
        classes.push({ file: r, node, imports, code });
      },
    });

    fileInfos.set(r, { file: r, imports, loc: code.split(/\r?\n/).length });
  }

  // Build dependency graph (internal files only)
  const internalFiles = [...fileInfos.keys()];
  const adj = new Map(internalFiles.map((f) => [f, new Set()]));
  const revAdj = new Map(internalFiles.map((f) => [f, new Set()]));

  for (const [f, info] of fileInfos.entries()) {
    for (const imp of info.imports) {
      if (imp.kind === "internal" && fileInfos.has(imp.resolvedRel)) {
        adj.get(f).add(imp.resolvedRel);
        revAdj.get(imp.resolvedRel).add(f);
      }
    }
  }

  // Tarjan SCC for cycles
  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const stack = [];
  const onStack = new Set();
  const sccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      if (scc.length > 1 || (scc.length === 1 && adj.get(scc[0]).has(scc[0]))) {
        sccs.push(scc);
      }
    }
  }

  for (const v of internalFiles) {
    if (!indices.has(v)) strongConnect(v);
  }

  // Analyze each class for CK metrics
  const classNamesSet = new Set(classes.map((c) => c.node.id?.name).filter(Boolean));
  const classByName = new Map();
  for (const c of classes) {
    if (c.node.id?.name) classByName.set(c.node.id.name, c);
  }

  // Resolve local identifier -> imported source
  const classNodeByName = new Map();
  for (const c of classes) {
    if (c.node.id?.name) classNodeByName.set(c.node.id.name, c.node);
  }
  function getAllClassMethodNames(className, seen = new Set()) {
    const res = new Set();
    let curName = className;
    while (curName && classNodeByName.has(curName) && !seen.has(curName)) {
      seen.add(curName);
      const cn = classNodeByName.get(curName);
      for (const el of cn.body.body) {
        if (el.type === "MethodDefinition" && el.key.type === "Identifier") res.add(el.key.name);
      }
      curName = cn.superClass?.type === "Identifier" ? cn.superClass.name : null;
    }
    return res;
  }

  const classMetrics = classes.map((c) => {
    const name = c.node.id?.name || "(Anonymous)";
    const superClassName = c.node.superClass?.type === "Identifier" ? c.node.superClass.name : null;

    const importMap = new Map();
    for (const imp of c.imports) {
      for (const sp of imp.specifiers) {
        importMap.set(sp.local, imp);
      }
    }

    const methods = [];
    const instanceFields = new Set();

    for (const el of c.node.body.body) {
      if (el.type === "PropertyDefinition") {
        if (!el.static && el.key.type === "Identifier") instanceFields.add(el.key.name);
        continue;
      }
      if (el.type !== "MethodDefinition") continue;

      const mName = el.key.type === "Identifier" ? el.key.name : "[computed]";
      const isConstructor = el.kind === "constructor";
      const isStatic = Boolean(el.static);
      const cc = computeCyclomatic(el.value);
      const cognitive = computeCognitive(el.value);
      const mLoc = el.loc.end.line - el.loc.start.line + 1;

      const accessedFields = new Set();
      const calledOwnMethods = new Set();
      const externalCalls = new Set(); // for RFC: distinct remote calls
      const coupledTargets = new Set(); // internal modules/classes referenced inside method

      walkAst(el.value.body, {
        MemberExpression(mNode) {
          if (mNode.object.type === "ThisExpression" && mNode.property.type === "Identifier") {
            const prop = mNode.property.name;
            if (prop !== "constructor" && !isStatic) {
              accessedFields.add(prop);
            }
          }
        },
        CallExpression(callNode) {
          if (callNode.callee.type === "MemberExpression") {
            const obj = callNode.callee.object;
            const prop = callNode.callee.property.type === "Identifier" ? callNode.callee.property.name : "[computed]";
            if (obj.type === "ThisExpression") {
              calledOwnMethods.add(prop);
            } else if (obj.type === "Super") {
              externalCalls.add(`super.${prop}`);
            } else if (obj.type === "Identifier") {
              const objName = obj.name;
              externalCalls.add(`${objName}.${prop}`);
              if (importMap.has(objName)) {
                const imp = importMap.get(objName);
                coupledTargets.add(imp.kind === "internal" ? imp.resolvedRel : `pkg:${imp.source}`);
              } else if (classNamesSet.has(objName) && objName !== name) {
                coupledTargets.add(`class:${objName}`);
              }
            } else {
              // chained call e.g. this._listeners.get(...) or arr.map(...)
              if (obj.type === "MemberExpression" && obj.object.type === "ThisExpression") {
                const f = obj.property.type === "Identifier" ? obj.property.name : "";
                if (f) externalCalls.add(`this.${f}.${prop}`);
              }
            }
          } else if (callNode.callee.type === "Identifier") {
            const fnName = callNode.callee.name;
            if (importMap.has(fnName)) {
              const imp = importMap.get(fnName);
              externalCalls.add(fnName);
              coupledTargets.add(imp.kind === "internal" ? imp.resolvedRel : `pkg:${imp.source}`);
            }
          } else if (callNode.callee.type === "Super") {
            externalCalls.add("super()");
          }
        },
        NewExpression(newNode) {
          if (newNode.callee.type === "Identifier") {
            const cls = newNode.callee.name;
            if (importMap.has(cls)) {
              const imp = importMap.get(cls);
              coupledTargets.add(imp.kind === "internal" ? imp.resolvedRel : `pkg:${imp.source}`);
            } else if (classNamesSet.has(cls) && cls !== name) {
              coupledTargets.add(`class:${cls}`);
            }
          }
        },
      });

      // Refine accessedFields: exclude method names of the class unless also stored as fields
      methods.push({
        name: mName,
        isConstructor,
        isStatic,
        cc,
        cognitive,
        loc: mLoc,
        rawThisProps: accessedFields,
        calledOwnMethods,
        externalCalls,
        coupledTargets,
      });
    }

    const ownMethodNames = getAllClassMethodNames(name);
    for (const m of methods) {
      // A `this.foo` is an instance attribute if it's not a method on this class or its ancestors
      m.fields = new Set(
        [...m.rawThisProps].filter((p) => !ownMethodNames.has(p) || instanceFields.has(p))
      );
      for (const f of m.fields) instanceFields.add(f);
    }

    // Class-level coupling: internal & external imports used + superclass + same-file other classes referenced
    const allCoupledTargets = new Set();
    if (superClassName) {
      if (importMap.has(superClassName)) {
        const imp = importMap.get(superClassName);
        allCoupledTargets.add(imp.kind === "internal" ? imp.resolvedRel : `pkg:${imp.source}`);
      } else if (classNamesSet.has(superClassName)) {
        allCoupledTargets.add(`class:${superClassName}`);
      }
    }
    // Check file-level imports that are actually referenced anywhere in the class node
    const classCode = c.code.slice(c.node.range[0], c.node.range[1]);
    for (const imp of c.imports) {
      for (const sp of imp.specifiers) {
        const re = new RegExp(`\\b${sp.local}\\b`);
        if (re.test(classCode)) {
          allCoupledTargets.add(imp.kind === "internal" ? imp.resolvedRel : `pkg:${imp.source}`);
        }
      }
    }
    for (const m of methods) {
      for (const t of m.coupledTargets) allCoupledTargets.add(t);
    }

    // Also count inbound coupling (classes/files that import this file)
    const inboundFiles = revAdj.get(c.file) || new Set();

    // CBO_internal_modules: distinct internal modules/files coupled (efferent from class)
    const cboInternalEfferent = [...allCoupledTargets].filter((t) => !t.startsWith("pkg:")).length;
    const cboAllEfferent = allCoupledTargets.size;
    // CBO_classes: coupling strictly to other ES6 classes among the 23 classes
    const coupledClassesSet = new Set();
    for (const t of allCoupledTargets) {
      if (t.startsWith("class:")) coupledClassesSet.add(t.slice(6));
      else {
        for (const other of classes) {
          if (other.file === t && other.node.id?.name && other.node.id.name !== name) {
            coupledClassesSet.add(other.node.id.name);
          }
        }
      }
    }

    // WMC
    const wmc1 = methods.length;
    const wmcNoCtor = methods.filter((m) => !m.isConstructor).length;
    const wmcCC = methods.reduce((s, m) => s + m.cc, 0);
    const totalCognitive = methods.reduce((s, m) => s + m.cognitive, 0);

    // RFC = |M| + |R|
    const remoteSet = new Set();
    for (const m of methods) {
      for (const rc of m.externalCalls) remoteSet.add(rc);
    }
    const rfc = methods.length + remoteSet.size;

    // LCOM1 & LCOM4 (evaluated on non-constructor methods if >=2, else on all methods; also flag stateless classes)
    const isStateless = instanceFields.size === 0;
    const lcomMethods = methods.filter((m) => !m.isConstructor);
    let P = 0;
    let Q = 0;
    for (let i = 0; i < lcomMethods.length; i++) {
      for (let j = i + 1; j < lcomMethods.length; j++) {
        const a = lcomMethods[i].fields;
        const b = lcomMethods[j].fields;
        const sharesField = [...a].some((x) => b.has(x));
        if (sharesField) Q++;
        else P++;
      }
    }
    const lcom1 = isStateless ? null : Math.max(0, P - Q);

    // LCOM4: connected components via shared fields OR this.method() calls
    let lcom4 = null;
    if (!isStateless && lcomMethods.length > 0) {
      const n = lcomMethods.length;
      const visited = new Array(n).fill(false);
      const mAdj = Array.from({ length: n }, () => new Set());
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const sharesField = [...lcomMethods[i].fields].some((x) => lcomMethods[j].fields.has(x));
          const callsOther =
            lcomMethods[i].calledOwnMethods.has(lcomMethods[j].name) ||
            lcomMethods[j].calledOwnMethods.has(lcomMethods[i].name);
          if (sharesField || callsOther) {
            mAdj[i].add(j);
            mAdj[j].add(i);
          }
        }
      }
      let comps = 0;
      for (let i = 0; i < n; i++) {
        if (!visited[i]) {
          comps++;
          const q = [i];
          visited[i] = true;
          while (q.length) {
            const cur = q.shift();
            for (const nxt of mAdj[cur]) {
              if (!visited[nxt]) {
                visited[nxt] = true;
                q.push(nxt);
              }
            }
          }
        }
      }
      lcom4 = comps;
    }

    return {
      className: name,
      file: c.file,
      superClass: superClassName || "",
      instanceFieldsCount: instanceFields.size,
      isStateless,
      wmc1,
      wmcNoCtor,
      wmcCC,
      totalCognitive,
      dit: 0, // computed in pass 2
      noc: 0, // computed in pass 2
      cboClasses: coupledClassesSet.size,
      cboInternalModules: cboInternalEfferent,
      cboTotalEfferent: cboAllEfferent,
      fanInFiles: inboundFiles.size,
      rfc,
      remoteCallsCount: remoteSet.size,
      lcom1,
      lcom4,
      loc: c.node.loc.end.line - c.node.loc.start.line + 1,
      methods: methods.map((m) => ({
        name: m.name,
        isConstructor: m.isConstructor,
        isStatic: m.isStatic,
        cc: m.cc,
        cognitive: m.cognitive,
        loc: m.loc,
        fieldsUsed: [...m.fields],
        externalCalls: [...m.externalCalls],
      })),
      coupledTargets: [...allCoupledTargets],
    };
  });

  // Compute DIT and NOC
  const metricByName = new Map(classMetrics.map((m) => [m.className, m]));
  for (const m of classMetrics) {
    if (m.superClass && metricByName.has(m.superClass)) {
      metricByName.get(m.superClass).noc += 1;
    }
  }
  function getDit(m, seen = new Set()) {
    if (!m.superClass || !metricByName.has(m.superClass) || seen.has(m.className)) return 0;
    seen.add(m.className);
    return 1 + getDit(metricByName.get(m.superClass), seen);
  }
  for (const m of classMetrics) {
    m.dit = getDit(m);
  }

  // Save CSV of CK metrics
  const ckHeaders = [
    "class_name",
    "file",
    "super_class",
    "is_stateless",
    "instance_fields",
    "wmc_methods_total",
    "wmc_methods_no_ctor",
    "wmc_cc",
    "cognitive_complexity_sum",
    "dit",
    "noc",
    "cbo_classes",
    "cbo_internal_modules",
    "cbo_total_efferent",
    "file_fan_in",
    "rfc",
    "remote_calls",
    "lcom1",
    "lcom4",
    "loc",
  ];
  const ckCsv = [
    ckHeaders.join(","),
    ...classMetrics.map((m) =>
      [
        m.className,
        m.file,
        m.superClass,
        m.isStateless,
        m.instanceFieldsCount,
        m.wmc1,
        m.wmcNoCtor,
        m.wmcCC,
        m.totalCognitive,
        m.dit,
        m.noc,
        m.cboClasses,
        m.cboInternalModules,
        m.cboTotalEfferent,
        m.fanInFiles,
        m.rfc,
        m.remoteCallsCount,
        m.lcom1 === null ? "N/A" : m.lcom1,
        m.lcom4 === null ? "N/A" : m.lcom4,
        m.loc,
      ].join(",")
    ),
  ].join("\n");
  fs.writeFileSync(path.join(OUT_OO, "ck-metrics-classes.csv"), ckCsv + "\n", "utf8");

  // Save module dependency metrics CSV
  const depRows = internalFiles.map((f) => {
    const ce = adj.get(f).size;
    const ca = revAdj.get(f).size;
    const instability = ca + ce === 0 ? 0 : Number((ce / (ca + ce)).toFixed(3));
    return { file: f, ca, ce, instability, loc: fileInfos.get(f).loc, imports: [...adj.get(f)] };
  });
  const depCsv = [
    "file,loc,ca_fan_in,ce_fan_out,instability",
    ...depRows.map((d) => `${d.file},${d.loc},${d.ca},${d.ce},${d.instability}`),
  ].join("\n");
  fs.writeFileSync(path.join(OUT_OO, "module-dependencies.csv"), depCsv + "\n", "utf8");

  // Save top complex functions CSV (services, controllers, validators, models, classes)
  const sortedFns = [...allFunctions].sort((a, b) => b.cognitive - a.cognitive || b.cc - a.cc);
  const fnCsv = [
    "file,function_name,line,loc,cyclomatic_cc,cognitive_complexity",
    ...sortedFns.map((fn) => `"${fn.file}","${fn.name}",${fn.line},${fn.loc},${fn.cc},${fn.cognitive}`),
  ].join("\n");
  fs.writeFileSync(path.join(OUT_OO, "functions-complexity.csv"), fnCsv + "\n", "utf8");

  // Summary JSON
  const methodCounts = classMetrics.map((m) => m.wmc1);
  const summary = {
    totalFilesInSrc: srcFiles.length,
    totalClasses: classMetrics.length,
    totalClassMethodsWithCtor: methodCounts.reduce((a, b) => a + b, 0),
    totalClassMethodsNoCtor: classMetrics.reduce((a, m) => a + m.wmcNoCtor, 0),
    meanMethodsPerClass: Number((methodCounts.reduce((a, b) => a + b, 0) / classMetrics.length).toFixed(2)),
    statelessClassesCount: classMetrics.filter((m) => m.isStateless).length,
    statefulClassesCount: classMetrics.filter((m) => !m.isStateless).length,
    maxDit: Math.max(...classMetrics.map((m) => m.dit)),
    maxNoc: Math.max(...classMetrics.map((m) => m.noc)),
    dependencyCyclesCount: sccs.length,
    dependencyCycles: sccs,
    totalModuleFunctionsAnalyzed: allFunctions.length,
    top10ComplexModuleFunctions: sortedFns.slice(0, 10),
    classes: classMetrics,
  };
  fs.writeFileSync(path.join(OUT_OO, "oo-metrics-summary.json"), JSON.stringify(summary, null, 2), "utf8");

  return summary;
}

const endpoints = extractEndpoints();
const ooSummary = analyzeCodebase();
console.log(JSON.stringify({
  endpointsCount: endpoints.length,
  totalFilesInSrc: ooSummary.totalFilesInSrc,
  totalClasses: ooSummary.totalClasses,
  totalClassMethodsWithCtor: ooSummary.totalClassMethodsWithCtor,
  meanMethodsPerClass: ooSummary.meanMethodsPerClass,
  statelessClassesCount: ooSummary.statelessClassesCount,
  statefulClassesCount: ooSummary.statefulClassesCount,
  maxDit: ooSummary.maxDit,
  maxNoc: ooSummary.maxNoc,
  dependencyCyclesCount: ooSummary.dependencyCyclesCount,
  totalModuleFunctionsAnalyzed: ooSummary.totalModuleFunctionsAnalyzed,
}, null, 2));
