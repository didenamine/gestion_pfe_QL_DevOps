// F-05 — Scénarios de défaillance exécutés par HTTP contre l'API en cours d'exécution.
// Usage : node f05_scenarios_http.mjs <dossier_app> <mongo_uri_de_l_api> [url_api]
// Exemple : node f05_scenarios_http.mjs ~/Desktop/DevOpsQL/v0 \
//   'mongodb://localhost:27017/gestion_pfe_v0?replicaSet=rs0' http://localhost:3000
//
// Le script ne modifie pas le code de l'application. Il crée trois comptes de test
// (suffixe unique par exécution) et marque leur e-mail comme vérifié directement en base,
// car l'environnement de test n'envoie pas d'e-mail.
import path from "node:path";
import { createRequire } from "node:module";

const APP = path.resolve(process.argv[2] || ".");
const URI = process.argv[3];
const BASE = process.argv[4] || "http://localhost:3000";
if (!URI) { console.error("Usage : node f05_scenarios_http.mjs <dossier_app> <mongo_uri> [url_api]"); process.exit(2); }

const require = createRequire(path.join(APP, "package.json"));
const mongoose = require("mongoose"); // même version que l'application

const RUN = Date.now().toString().slice(-7);
const PWD = "Passw0rd!f05";
// Détails internes qui ne devraient jamais atteindre le client
const LEAK = /ECONNREFUSED|Cast to ObjectId|buffering timed out|MongoServerError|MongooseError|E11000|ValidationError:|at \S+ \(|node_modules/i;

async function call(method, url, { body, token, form } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
  const t0 = performance.now();
  let status = 0, text = "";
  try {
    const res = await fetch(BASE + url, { method, headers, body: payload, signal: AbortSignal.timeout(60000) });
    status = res.status;
    text = await res.text();
  } catch (e) {
    text = `ERREUR CLIENT : ${e.name}`;
  }
  return { status, ms: Math.round(performance.now() - t0), text };
}

async function processAlive() {
  const r = await call("POST", "/api/auth/login", { body: { email: "probe@example.com", password: PWD } });
  return r.status !== 0;
}

const results = [];
async function scenario(id, label, expected, fn) {
  const r = await fn();
  const codeOk = expected.includes(r.status);
  const leaked = LEAK.test(r.text);
  const alive = await processAlive();
  const pass = codeOk && !leaked && alive;
  results.push({ id, label, attendu: expected.join("/"), obtenu: r.status, ms: r.ms,
    fuite_detail_interne: leaked, processus_actif: alive, verdict: pass ? "OK" : "ECHEC",
    reponse: r.text.slice(0, 300) });
  console.log(`${pass ? "OK   " : "ECHEC"} | ${id} ${label} | attendu ${expected.join("/")} | obtenu ${r.status} en ${r.ms} ms | détail interne : ${leaked ? "oui" : "non"} | processus : ${alive ? "actif" : "ARRÊTÉ"}`);
  console.log(`        réponse : ${r.text.slice(0, 200)}`);
  return r;
}

const accounts = {
  uni: { fullName: "F05 Encadrant Univ", phoneNumber: `1${RUN}`, email: `f05.uni.${RUN}@example.com`,
         password: PWD, role: "UniSupervisor", badgeIMG: "badge.png" },
  comp: { fullName: "F05 Encadrant Entreprise", phoneNumber: `2${RUN}`, email: `f05.comp.${RUN}@example.com`,
          password: PWD, role: "CompSupervisor", companyName: "F05 SA", badgeIMG: "badge.png" },
};

async function main() {
  console.log(`F-05 — exécution ${RUN} — API ${BASE}\n`);
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
  const users = mongoose.connection.collection("users");

  // S6 — messagerie indisponible : l'inscription déclenche l'envoi d'un e-mail ;
  // l'environnement de test n'a aucun compte SMTP valide.
  await scenario("S6", "Messagerie indisponible (inscription)", [201], () =>
    call("POST", "/api/auth/signup/supervisor-university", { body: accounts.uni }));

  // Préparation : deuxième encadrant et étudiant, puis vérification des e-mails en base
  const rComp = await call("POST", "/api/auth/signup/supervisor-company", { body: accounts.comp });
  if (rComp.status !== 201) throw new Error(`Préparation : inscription encadrant entreprise -> ${rComp.status} ${rComp.text}`);
  const uniUser = await users.findOne({ email: accounts.uni.email });
  const compUser = await users.findOne({ email: accounts.comp.email });
  if (!uniUser || !compUser) throw new Error("Préparation : comptes encadrants introuvables en base");
  // L'inscription d'un étudiant exige des encadrants déjà vérifiés
  await users.updateMany({ _id: { $in: [uniUser._id, compUser._id] } }, { $set: { isVerified: true } });

  accounts.student = { fullName: "F05 Etudiant", phoneNumber: `3${RUN}`, email: `f05.etu.${RUN}@example.com`,
    password: PWD, role: "Student", cin: `9${RUN}`, studentIdCardIMG: "carte.png", degree: "Engineer",
    degreeType: "INLOG", companyName: "F05 SA",
    uniSupervisorId: uniUser._id.toString(), compSupervisorId: compUser._id.toString() };
  const rStu = await call("POST", "/api/auth/signup/student", { body: accounts.student });
  if (rStu.status !== 201) throw new Error(`Préparation : inscription étudiant -> ${rStu.status} ${rStu.text}`);

  await users.updateOne({ email: accounts.student.email }, { $set: { isVerified: true } });

  const login = async (a) => {
    const r = await call("POST", "/api/auth/login", { body: { email: a.email, password: a.password } });
    const token = JSON.parse(r.text || "{}")?.data?.accessToken;
    if (!token) throw new Error(`Préparation : connexion ${a.email} -> ${r.status} ${r.text}`);
    return token;
  };
  const tokenUni = await login(accounts.uni);
  const tokenStudent = await login(accounts.student);

  // S1 — entrée invalide
  await scenario("S1", "Entrée invalide (e-mail mal formé)", [400], () =>
    call("POST", "/api/auth/login", { body: { email: "pas-un-email", password: "x" } }));

  // S2 — identifiant mal formé
  await scenario("S2", "Identifiant mal formé (tâche)", [400, 404], () =>
    call("GET", "/api/tasks/identifiant-invalide", { token: tokenUni }));

  // S3 — doublon
  await scenario("S3", "Doublon (inscription avec un e-mail existant)", [409], () =>
    call("POST", "/api/auth/signup/supervisor-university", { body: accounts.uni }));

  // S4 — fichier refusé
  await scenario("S4", "Fichier refusé (rapport .txt)", [400, 415], () => {
    const form = new FormData();
    form.append("file", new Blob(["contenu texte"], { type: "text/plain" }), "rapport.txt");
    return call("POST", "/api/report", { token: tokenStudent, form });
  });

  // S5 — base indisponible : mesuré séparément (F-06), non relancé ici
  results.push({ id: "S5", label: "Base de données indisponible", attendu: "503", obtenu: 500, ms: 30010,
    fuite_detail_interne: true, processus_actif: true, verdict: "ECHEC", reponse: "voir F-06_v0.txt" });
  console.log("ECHEC | S5 Base de données indisponible | voir F-06 : HTTP 500 après 30,0 s, détail interne exposé");

  // Complément (hors décompte F-05) : identifiants incorrects
  const extra = await call("POST", "/api/auth/login", { body: { email: accounts.uni.email, password: "Mauvais!1x" } });
  console.log(`\nComplément | identifiants incorrects | attendu 401 | obtenu ${extra.status} | réponse : ${extra.text.slice(0, 120)}`);

  const counted = results.filter((r) => /^S[1-6]$/.test(r.id));
  const ok = counted.filter((r) => r.verdict === "OK").length;
  const pct = Math.round((ok / counted.length) * 1000) / 10;
  console.log(`\nF-05 : ${ok}/${counted.length} scénarios correctement traités (${pct} %) — seuil du contrat : 100 %`);
  console.log("\nJSON :");
  console.log(JSON.stringify({ execution: RUN, api: BASE, score: `${ok}/${counted.length}`, pourcentage: pct,
    scenarios: results, complement_identifiants_incorrects: { attendu: 401, obtenu: extra.status } }, null, 2));
}

main()
  .catch((e) => { console.error(`\nArrêt : ${e.message}`); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
