// Error for a failed API call. status is the HTTP status code (0 if there was no answer).
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Calls the backend API with the login token and returns the JSON answer.
// Throws ApiError when the request fails or the answer is not 2xx.
export async function apiRequest(path, { token, method = 'GET', body } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Network error');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `Request failed: ${res.status}`);
  }
  return data;
}

export function getChildTasks(token, childId) {
  return apiRequest(`/children/${childId}/tasks`, { token });
}

// task: { title, description, developmentArea, dueDate }
export function assignTask(token, childId, task) {
  return apiRequest(`/children/${childId}/tasks`, { token, method: 'POST', body: task });
}

export function markTaskDone(token, childId, taskId) {
  return apiRequest(`/children/${childId}/tasks/${taskId}`, {
    token,
    method: 'PATCH',
    body: { status: 'done' },
  });
}

export function getChildEvents(token, childId, week) {
  const query = week ? `?week=${encodeURIComponent(week)}` : '';
  return apiRequest(`/children/${childId}/events${query}`, { token });
}

// event: { title, startsAt, endsAt, eventType }
export function createChildEvent(token, childId, event) {
  return apiRequest(`/children/${childId}/events`, {
    token,
    method: 'POST',
    body: event,
  });
}

export function updateChildEvent(token, childId, eventId, event) {
  return apiRequest(`/children/${childId}/events/${eventId}`, {
    token,
    method: 'PUT',
    body: event,
  });
}

export function deleteChildEvent(token, childId, eventId) {
  return apiRequest(`/children/${childId}/events/${eventId}`, {
    token,
    method: 'DELETE',
  });
}

// Specialists linked to a child (M2). Only the parent can use these.
export function getChildSpecialists(token, childId) {
  return apiRequest(`/children/${childId}/specialists`, { token });
}

// link: { email, specialistType }
export function linkSpecialist(token, childId, link) {
  return apiRequest(`/children/${childId}/specialists`, { token, method: 'POST', body: link });
}

export function unlinkSpecialist(token, childId, specialistId) {
  return apiRequest(`/children/${childId}/specialists/${specialistId}`, {
    token,
    method: 'DELETE',
  });
}

// Specialist observation entries (M5). Children cannot use these (FR-M5-06).
export function getChildEntries(token, childId) {
  return apiRequest(`/children/${childId}/entries`, { token });
}

// entry: { entryDate, entryType, developmentArea, title, notes }
export function createEntry(token, childId, entry) {
  return apiRequest(`/children/${childId}/entries`, { token, method: 'POST', body: entry });
}

export function updateEntry(token, childId, entryId, entry) {
  return apiRequest(`/children/${childId}/entries/${entryId}`, {
    token,
    method: 'PUT',
    body: entry,
  });
}

// Weekly task completion statistics (M7). week is any day of the week (YYYY-MM-DD).
export function getWeeklyStats(token, childId, week) {
  const query = week ? `?week=${encodeURIComponent(week)}` : '';
  return apiRequest(`/children/${childId}/statistics/weekly${query}`, { token });
}
