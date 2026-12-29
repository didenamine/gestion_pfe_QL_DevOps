// F-05 (complément) — Démonstration par exécution des trois défauts logiques relevés en revue (F-04).
// Les fonctions de service de l'application sont appelées telles quelles, sans modification,
// sur une base de test dédiée qui est vidée au début de chaque exécution.
// Usage : node f05_defauts_service.mjs <dossier_app> <mongo_uri_base_de_test>
// Exemple : node f05_defauts_service.mjs ~/Desktop/DevOpsQL/v0 \
//   'mongodb://localhost:27017/gestion_pfe_f05?replicaSet=rs0'
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const APP = path.resolve(process.argv[2] || ".");
const URI = process.argv[3];
if (!URI || !/gestion_pfe_f05/.test(URI)) {
  console.error("Usage : node f05_defauts_service.mjs <dossier_app> <mongo_uri contenant la base gestion_pfe_f05>");
  console.error("(la base de test est vidée : ne jamais pointer vers la base de l'API)");
  process.exit(2);
}

const require = createRequire(path.join(APP, "package.json"));
const mongoose = require("mongoose"); // même instance que celle utilisée par les modèles de l'application
const imp = async (p) => import(pathToFileURL(path.join(APP, p)).href);

const Task = (await imp("src/modules/Team_C/models/task.model.js")).default;
const TaskValidator = (await imp("src/modules/Team_C/models/taskValidator.model.js")).default;
const UserStory = (await imp("src/modules/Team_B/models/UserStory.model.js")).default;
const Sprint = (await imp("src/modules/Team_A/models/sprint.model.js")).default;
const Project = (await imp("src/modules/Team_A/models/project.model.js")).default;
const Student = (await imp("src/modules/Authentication/models/student.model.js")).default;
const CompSupervisor = (await imp("src/modules/Authentication/models/compSupervisor.model.js")).default;
const Meeting = (await imp("src/modules/Team_D/models/meeting.model.js")).default;
await imp("src/validators/validators.registry.js");
const taskService = await imp("src/modules/Team_C/services/task.service.js");
const meetingService = await imp("src/modules/Team_D/services/meeting.service.js");

const oid = () => new mongoose.Types.ObjectId();
const results = [];
function report(id, label, attendu, observe, defautConfirme) {
  results.push({ id, label, attendu, observe, defaut_confirme: defautConfirme });
  console.log(`${defautConfirme ? "DÉFAUT CONFIRMÉ" : "non reproduit  "} | ${id} ${label}`);
  console.log(`        attendu : ${attendu}`);
  console.log(`        observé : ${observe}`);
}

async function main() {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  // Données minimales, insérées directement (hors validation Mongoose) :
  // projet -> sprint -> user story, un étudiant contributeur, un encadrant entreprise qui le suit.
  const studentId = oid(), projectId = oid(), sprintId = oid(), userStoryId = oid(), compSupId = oid();
  await Student.collection.insertOne({ _id: studentId, userId: oid(), meetings: [] });
  await Project.collection.insertOne({ _id: projectId, title: "F05", contributors: [studentId] });
  await Sprint.collection.insertOne({ _id: sprintId, projectId, title: "F05" });
  await UserStory.collection.insertOne({ _id: userStoryId, sprintId, storyName: `F05-${Date.now()}`, tasks: [] });
  await CompSupervisor.collection.insertOne({ _id: compSupId, userId: oid(), studentsId: [studentId] });

  // D1 — Refus d'une validation de tâche (validateTaskStatus, branche « invalid »)
  {
    const taskId = oid(), tvId = oid();
    await Task.collection.insertOne({ _id: taskId, title: "F05-D1", status: "InProgress", userStoryId });
    await TaskValidator.collection.insertOne({ _id: tvId, taskId, taskStatus: "Done",
      validatorStatus: "in progress", validatorId: compSupId, meetingType: "hors reunion" });
    const res = await taskService.validateTaskStatus(tvId,
      { validatorStatus: "invalid", validatorId: compSupId }, "CompSupervisor");
    const after = await TaskValidator.collection.findOne({ _id: tvId });
    report("D1", "Refus d'une validation de tâche",
      "validatorStatus = \"invalid\" après le refus",
      `message renvoyé : "${res?.message}" ; validatorStatus en base = "${after?.validatorStatus}"`,
      after?.validatorStatus !== "invalid");
  }

  // D2 — Suppression d'une tâche (deleteTask) et demandes de validation associées
  {
    const taskId = oid();
    await Task.collection.insertOne({ _id: taskId, title: "F05-D2", status: "InProgress", userStoryId });
    await TaskValidator.collection.insertOne({ _id: oid(), taskId, taskStatus: "Done",
      validatorStatus: "in progress", validatorId: compSupId, meetingType: "hors reunion" });
    const res = await taskService.deleteTask(taskId);
    const taskLeft = await Task.collection.countDocuments({ _id: taskId });
    const validatorsLeft = await TaskValidator.collection.countDocuments({ taskId });
    report("D2", "Suppression d'une tâche avec une demande de validation",
      "tâche supprimée et 0 demande de validation restante",
      `message renvoyé : "${res?.message}" ; tâches restantes = ${taskLeft} ; demandes de validation restantes = ${validatorsLeft}`,
      validatorsLeft > 0);
  }

  // D3 — Création d'une réunion pour un étudiant inexistant (createMeeting)
  {
    const taskId = oid(), missingStudentId = oid();
    await Task.collection.insertOne({ _id: taskId, title: "F05-D3", status: "InProgress", userStoryId });
    const res = await meetingService.createMeeting({
      scheduledDate: new Date(Date.now() + 86400000), agenda: "F05",
      referenceType: "task", referenceId: taskId }, missingStudentId);
    const meetingsLeft = await Meeting.collection.countDocuments({ createdBy: missingStudentId });
    report("D3", "Création d'une réunion pour un étudiant inexistant",
      "erreur 404 et aucune réunion créée",
      `réponse : code ${res?.code ?? "-"}, "${res?.message}" ; réunions créées en base = ${meetingsLeft}`,
      meetingsLeft > 0);
  }

  const confirmed = results.filter((r) => r.defaut_confirme).length;
  console.log(`\nDéfauts confirmés par exécution : ${confirmed}/${results.length}`);
  console.log("\nJSON :");
  console.log(JSON.stringify({ base: URI.replace(/\/\/[^@]*@/, "//"), defauts: results }, null, 2));
}

main()
  .catch((e) => { console.error(`\nArrêt : ${e.stack || e.message}`); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
