import { projectFacade } from "../../facades/index.js";
import CompSupervisor from "../../Authentication/models/compSupervisor.model.js";
import UniSupervisor from "../../Authentication/models/uniSupervisor.model.js";

// Erreur métier (code prévu par le service) : réponse directe.
// Toute autre erreur (identifiant mal formé, validation, base indisponible)
// passe par les middlewares d'erreur, qui masquent le message de Mongoose.
const sendTaskError = (err, res, next) => {
  if (err.status) {
    return res.status(err.status).json({ message: err.message });
  }
  return next(err);
};

export const createTask = async (req, res, next) => {
  try {
    const { title, userStoryId, status } = req.body;

    if (!title || !userStoryId || !status) {
      return res.status(400).json({ message: "Title, userStoryId, and status are required." });
    }

    const task = await projectFacade.assignTask(userStoryId, req.body);
    res.status(201).json({ message: "Task created successfully", task });
  } catch (err) {
    sendTaskError(err, res, next);
  }
};

export const getAllTasks = async (req, res, next) => {
  try {
    const result = await projectFacade.getAllTasks();
    res.status(200).json(result);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};

export const getTaskById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ message: "Task ID is required." });
    }

    const result = await projectFacade.getTaskById(id);
    res.status(200).json(result);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};

export const deleteTask = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ message: "Task ID is required." });
    }

    const result = await projectFacade.deleteTask(id);
    res.status(200).json(result);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};
export const getAllTasksForCompSupervisor = async (req, res, next) => {
  try {
    const { compSupervisorId } = req.params;
    if (!compSupervisorId) {
      return res.status(400).json({ message: "Supervisor ID is required." });
    }

    // Check if the supervisor is a company supervisor
    let supervisor = await CompSupervisor.findById(compSupervisorId);
    let supervisorType = "Company Supervisor";
    if (!supervisor) {
      // If not found, check if the supervisor is a university supervisor
      supervisor = await UniSupervisor.findById(compSupervisorId);
      supervisorType = "University Supervisor";

      if (!supervisor) {
        return res.status(404).json({ message: "Supervisor not found." });
      }
    }
    // Fetch tasks for the supervisor
    const result = await projectFacade.getAllTasksForCompSupervisor(compSupervisorId);
    res.status(200).json(result);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};
export const getAllTasksForUnivSupervisor = async (req, res, next) => {
  try {
    const { univSupervisorId } = req.params;
    if (!univSupervisorId) {
      return res.status(400).json({ message: "Supervisor ID is required." });
    }

    // Check if the supervisor is a university supervisor
    let supervisor = await UniSupervisor.findById(univSupervisorId);
    let supervisorType = "University Supervisor";
    if (!supervisor) {
      // If not found, check if the supervisor is a university supervisor
      supervisor = await CompSupervisor.findById(univSupervisorId);
      supervisorType = "Company Supervisor";

      if (!supervisor) {
        return res.status(404).json({ message: "Supervisor not found." });
      }
    }
    // Fetch tasks for the supervisor
    const result = await projectFacade.getAllTasksForUnivSupervisor(univSupervisorId);
    res.status(200).json(result);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};

//controller for getAllTasksForUserStory  
export const getAllTasksForUserStory = async (req, res, next) => {
  try {
    const { userStoryId } = req.params;
    if (!userStoryId) {
      return res.status(400).json({ message: "User story ID is required." });
    }

    const result = await projectFacade.getAllTasksForUserStory(userStoryId);
    res.status(200).json(result);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};
//controller for updateTaskStatus
export const updateTaskStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: "Task ID is required." });
    }
    const task = await projectFacade.validateTask(id, req.body, req.user.id);
    res.status(200).json(task);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};

//controller for validateTaskStatus
export const validateTaskStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: "Task ID is required." });
    }

    const validatorRole = req.user.role; // "CompSupervisor" | "UniSupervisor"
    const result = await projectFacade.validateTaskStatus(id, req.body, validatorRole);
    res.status(200).json(result);
  } catch (err) {
    sendTaskError(err, res, next);
  }
};

//controller for makeFullReport
export const makeFullReport = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    if (!projectId) {
      return res.status(400).json({ message: "Project ID is required." });
    }
    const report = await projectFacade.makeFullReport(projectId);
    res.status(200).json({ message: "Report generated successfully", report });
  } catch (err) {
    sendTaskError(err, res, next);
  }
};
//controller for getSprintReport
export const getSprintReport = async (req, res, next) => {
  try {
    const { sprintId } = req.params;
    if (!sprintId) {
      return res.status(400).json({ message: "Sprint ID is required." });
    }
    const report = await projectFacade.makeSprintReport(sprintId);
    res.status(200).json({ message: "Report generated successfully", report });
  } catch (err) {
    sendTaskError(err, res, next);
  }
};
