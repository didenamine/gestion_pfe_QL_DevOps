import mongoose from "mongoose";
import Task from "../../modules/Team_C/models/task.model.js";
import UserStory from "../../modules/Team_B/models/UserStory.model.js";
import Sprint from "../../modules/Team_A/models/sprint.model.js";
import Project from "../../modules/Team_A/models/project.model.js";
import Student from "../../modules/Authentication/models/student.model.js";
import CompSupervisor from "../../modules/Authentication/models/compSupervisor.model.js";
import UniSupervisor from "../../modules/Authentication/models/uniSupervisor.model.js";

const fail = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

// Autorise l'accès à une tâche seulement aux membres de son projet (étudiants contributeurs)
// et aux encadrants de l'un de ces étudiants. Chaîne : tâche -> user story -> sprint -> projet.
export const authorizeTaskAccess = async (req, res, next) => {
  try {
    const taskId = req.params.id ?? req.params.task_id;
    // Identifiant mal formé : le contrôleur existant garde son comportement actuel
    if (!mongoose.isValidObjectId(taskId)) return next();

    const task = await Task.findById(taskId).select("userStoryId");
    if (!task) throw fail(404, "Task not found");

    const story = await UserStory.findById(task.userStoryId).select("sprintId");
    const sprint = story ? await Sprint.findById(story.sprintId).select("projectId") : null;
    const project = sprint ? await Project.findById(sprint.projectId).select("contributors") : null;
    if (!project) throw fail(404, "Project of this task not found");

    const members = (project.contributors || []).map(String);
    let allowed = false;

    if (req.user.role === "Student") {
      const student = await Student.findOne({ userId: req.user.id }).select("_id");
      allowed = Boolean(student) && members.includes(String(student._id));
    } else if (req.user.role === "CompSupervisor" || req.user.role === "UniSupervisor") {
      const Supervisor = req.user.role === "CompSupervisor" ? CompSupervisor : UniSupervisor;
      const supervisor = await Supervisor.findOne({ userId: req.user.id }).select("studentsId");
      allowed = Boolean(supervisor) && (supervisor.studentsId || []).some((id) => members.includes(String(id)));
    }

    if (!allowed) throw fail(403, "Access denied. You are not a member of this task's project");
    next();
  } catch (error) {
    next(error);
  }
};
