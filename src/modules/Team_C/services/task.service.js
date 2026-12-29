import Task from "../models/task.model.js"
import Project from "../../Team_A/models/project.model.js"
import CompSupervisor from "../../Authentication/models/compSupervisor.model.js"
import UnivSupervisor from "../../Authentication/models/uniSupervisor.model.js"
import UserStory from "../../Team_B/models/UserStory.model.js"
import TaskValidator from "../models/taskValidator.model.js"
import TaskHistory from "../models/taskHistory.model.js"
import Sprint from "../../Team_A/models/sprint.model.js"
import ValidatorFactory from "../../../validators/ValidatorFactory.js"
import TaskStateManager from "../../../states/TaskStateManager.js"
import { runInTransaction } from "../../../shared/db/transaction.js"

async function verifyUserStoryExists(userStoryId, session) {
  const userStory = await UserStory.findById(userStoryId).session(session);
  if (!userStory) {
    const error = new Error("User story not found.");
    error.status = 404;
    throw error;
  }
  return true;
}

export const createTask = async (data) => {
  const { title, userStoryId } = data;
  if (!title || !userStoryId) {
    const error = new Error("Title and userStoryId are required.");
    error.status = 400;
    throw error;
  }

  return runInTransaction(async (session) => {
    await verifyUserStoryExists(userStoryId, session);

    const existing = await Task.findOne({ title, userStoryId }).session(session);
    if (existing) {
      const error = new Error("Task with this title already exists for this user story.");
      error.status = 409;
      throw error;
    }

    const [newTask] = await Task.create([data], { session });

    // Add the created task to the UserStory's tasks array
    await UserStory.findByIdAndUpdate(userStoryId, {
      $push: { tasks: newTask._id }
    }, { session });
    return newTask;
  });
};

export const getAllTasks = async () => {
  const tasks = await Task.find();
  return { message: "Tasks retrieved successfully", tasks };
};

//function that allows the supervisor to extract all the tasks he is envolved with 
export const getAllTasksForCompSupvisor = async (compSupervisorId) => {
  const compSupervisor = await CompSupervisor.findById(compSupervisorId).select('studentsId').lean();
  if (!compSupervisor) {
    const error = new Error("Company supervisor not found.");
    error.status = 404;
    throw error;
  }

  const studentIds = compSupervisor.studentsId || [];
  const projects = await Project.find({ contributors: { $in: studentIds } }).select('sprints').lean();
  const sprintIds = projects.flatMap(project => project.sprints || []);
  const userStories = await UserStory.find({ sprintId: { $in: sprintIds } }).select('_id').lean();
  const userStoryIds = userStories.map(userStory => userStory._id);
  const tasks = await Task.find({ userStoryId: { $in: userStoryIds } }).lean();
  return { message: "Tasks retrieved successfully", tasks };
};
//function that allows the university supervisor to extract all the tasks he is envolved with 
export const getAllTasksForUnivSupervisor = async (univSupervisorId) => {
  const univSupervisor = await UnivSupervisor.findById(univSupervisorId).select('studentsId').lean();
  if (!univSupervisor) {
    const error = new Error("University supervisor not found.");
    error.status = 404;
    throw error;
  }

  const studentIds = univSupervisor.studentsId || [];
  const projects = await Project.find({ contributors: { $in: studentIds } }).select('sprints').lean();
  const sprintIds = projects.flatMap(project => project.sprints || []);
  const userStories = await UserStory.find({ sprintId: { $in: sprintIds } }).select('_id').lean();
  const userStoryIds = userStories.map(userStory => userStory._id);
  const tasks = await Task.find({ userStoryId: { $in: userStoryIds } }).lean();
  return { message: "Tasks retrieved successfully", tasks };
};



export const getTaskById = async (id) => {
  const task = await Task.findById(id).lean();
  if (!task) {
    const error = new Error("Task not found.");
    error.status = 404;
    throw error;
  }
  return { message: "Task retrieved successfully", task };
};


/*export const updateTask = async (id, data) => {
  const task = await Task.findByIdAndUpdate(id, data, { returnDocument: "after" });
  if (!task) {
    const error = new Error("Task not found.");
    error.status = 404;
    throw error;
  }
  return { message: "Task updated successfully", task };
};
*/
export const deleteTask = async (id) => runInTransaction(async (session) => {
  const task = await Task.findByIdAndDelete(id, { session });
  if (!task) {
    const error = new Error("Task not found.");
    error.status = 404;
    throw error;
  }
  // Delete all associated TaskValidator entries
  await TaskValidator.deleteMany({ taskId: id }, { session });

  // Remove the task from its associated UserStory's tasks array
  await UserStory.findByIdAndUpdate(task.userStoryId, {
    $pull: { tasks: id }
  }, { session });

  return { message: "Task deleted successfully", task };
});


// make a function that retreive all the tasks for a specific user story by it ID 
export const getAllTasksForUserStory = async (userStoryId) => {
  const tasks = await Task.find({ userStoryId }).lean();
  if (!tasks.length) {
    const error = new Error("No tasks found for this user story.");
    error.status = 404;
    throw error;
  }
  return { message: "Tasks retrieved successfully", tasks };
};

//function that allows the student to update the status of the task to ["ToDo", "InProgress", "Standby", "Done"] and put it inside the taskvalidator model  
export const updateTaskStatus = async (id, data) => {
  const task = await Task.findById(id);
  if (!task) {
    const error = new Error("Task not found.");
    error.status = 404;
    throw error;
  }

  // Validate transition without mutating persisted task before supervisor validation.
  TaskStateManager.assertCanTransition(task, data.status);

  const taskValidator = await TaskValidator.create({
    taskId: id,
    taskStatus: data.status, // This is the proposed new status
    validatorId: data.validatorId,
    comment: data.comment,
    meetingType: data.meetingType
  });

  return { message: "Task status validation request created successfully", taskValidator };
};

async function loadValidationRequest(id, session = null) {
  const taskValidator = await TaskValidator.findById(id).session(session);
  if (!taskValidator) {
    const error = new Error("Task validator not found.");
    error.status = 404;
    throw error;
  }
  const task = await Task.findById(taskValidator.taskId).session(session);
  if (!task) {
    const error = new Error("Task not found.");
    error.status = 404;
    throw error;
  }
  return { taskValidator, task };
}

// Applies an approved status change: task, history and validation request together.
const applyApprovedStatus = (id) => runInTransaction(async (session) => {
  const { taskValidator, task } = await loadValidationRequest(id, session);
  const oldStatus = task.status;
  TaskStateManager.transition(task, taskValidator.taskStatus);
  await task.save({ session });

  await TaskHistory.create([{
    taskId: task._id,
    modifiedBy: taskValidator.validatorId,
    oldValue: { status: oldStatus },
    newValue: { status: taskValidator.taskStatus },
    fieldChanged: "status"
  }], { session });

  await TaskValidator.findByIdAndDelete(id, { session });
  return task;
});

//function that allows the supervisor to validate the status of the task
export const validateTaskStatus = async (id, data, validatorRole) => {
  const { taskValidator, task } = await loadValidationRequest(id);

  // Check authorization
  const validator = ValidatorFactory.get(validatorRole, data.validatorId);
  const canValidate = await validator.canValidate(task._id);
  if (!canValidate) {
    const error = new Error("You are not authorized to validate this task.");
    error.status = 403;
    throw error;
  }

  if (data.validatorStatus === "valid") {
    const updatedTask = await applyApprovedStatus(id);
    return { message: "Task status updated and validated successfully", task: updatedTask };
  } else {
    taskValidator.validatorStatus = data.validatorStatus;
    await taskValidator.save();
    return { message: "Task validation request updated", taskValidator };
  }
};

//Function that makes a full report about the project in a json file as follow -> Project -> Userstories -> Sprints -> Tasks
//Function that makes a full report about the project in a json file as follow -> Project -> Userstories -> Sprints -> Tasks
export const makeFullReport = async (projectId) => {
  const project = await Project.findById(projectId)
    .select('title description startDate endDate')
    .lean();
  if (!project) {
    const error = new Error("Project not found.");
    error.status = 404;
    throw error;
  }

  // Fetch sprints associated with the project
  const sprints = await Sprint.find({ projectId: projectId })
    .select('title startDate endDate')
    .lean();
  const sprintIds = sprints.map(sprint => sprint._id);

  // Fetch user stories associated with these sprints
  const userStories = sprintIds.length
    ? await UserStory.find({ sprintId: { $in: sprintIds } })
        .select('storyName description priority storyPointEstimate startDate dueDate')
        .lean()
    : [];
  const userStoryIds = userStories.map(us => us._id);

  // Fetch tasks associated with these user stories
  const tasks = userStoryIds.length
    ? await Task.find({ userStoryId: { $in: userStoryIds } })
        .select('title description status priority')
        .lean()
    : [];

  const report = {
    project: {
      title: project.title,
      description: project.description,
      startDate: project.startDate,
      endDate: project.endDate,
    },
    sprints: sprints.map(sprint => ({
      name: sprint.title,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
    })),
    userStories: userStories.map(userStory => ({
      name: userStory.storyName,
      description: userStory.description,
      priority: userStory.priority,
      storyPointEstimate: userStory.storyPointEstimate,
      startDate: userStory.startDate,
      dueDate: userStory.dueDate,
    })),
    tasks: tasks.map(task => ({
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
    })),
  };
  return report;
};

export const makeSprintReport = async (sprintId) => {
  const sprint = await Sprint.findById(sprintId)
    .select('title startDate endDate')
    .lean();
  if (!sprint) {
    const error = new Error("Sprint not found.");
    error.status = 404;
    throw error;
  }

  const userStories = await UserStory.find({ sprintId: sprint._id })
    .select('storyName description priority storyPointEstimate startDate dueDate')
    .lean();
  const userStoryIds = userStories.map(us => us._id);
  const tasks = userStoryIds.length
    ? await Task.find({ userStoryId: { $in: userStoryIds } })
        .select('title description status priority')
        .lean()
    : [];

  const report = {
    sprint: {
      title: sprint.title,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
    },
    userStories: userStories.map(userStory => ({
      name: userStory.storyName,
      description: userStory.description,
      priority: userStory.priority,
      storyPointEstimate: userStory.storyPointEstimate,
      startDate: userStory.startDate,
      dueDate: userStory.dueDate,
    })),
    tasks: tasks.map(task => ({
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
    }))
  };

  return report;
};
