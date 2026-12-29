// Pure, side-effect-free rules extracted from updateUserStory.
// No Mongoose or database imports: these helpers operate only on plain values.

export function computeIsSprintChanging(sprintId, currentSprintId) {
  return sprintId && String(sprintId) !== String(currentSprintId);
}

export function assertSprintBelongsToProject(sprint, projectId, message) {
  if (String(sprint.projectId) !== String(projectId)) {
    const error = new Error(message);
    error.statusCode = 403;
    throw error;
  }
}

export function assertValidDateRange(startDate, dueDate) {
  if (dueDate <= startDate) {
    const error = new Error("Due date must be after start date");
    error.statusCode = 400;
    throw error;
  }
}

export function buildUpdateFields(updateData, userStory) {
  const {
    storyName,
    description,
    priority,
    storyPointEstimate,
    startDate,
    dueDate,
    sprintId
  } = updateData;

  const finalStartDate = startDate ? new Date(startDate) : userStory.startDate;
  const finalDueDate = dueDate ? new Date(dueDate) : userStory.dueDate;

  const updateFields = {};

  if (storyName !== undefined) updateFields.storyName = storyName;
  if (description !== undefined) updateFields.description = description;
  if (priority !== undefined) updateFields.priority = priority;
  if (storyPointEstimate !== undefined) updateFields.storyPointEstimate = storyPointEstimate;
  if (startDate !== undefined) updateFields.startDate = finalStartDate;
  if (dueDate !== undefined) updateFields.dueDate = finalDueDate;
  if (sprintId !== undefined) updateFields.sprintId = sprintId;

  return updateFields;
}
