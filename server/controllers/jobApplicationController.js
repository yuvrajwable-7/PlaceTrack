const JobApplication = require('../models/JobApplication');

const dateFields = ['appliedAt', 'deadline', 'assessmentDate', 'interviewDate'];
const allowedFields = ['company', 'position', 'status', 'applicationLink', 'notes', ...dateFields];
const statuses = JobApplication.schema.path('status').enumValues;

function isValidDate(value) {
  // Accept YYYY-MM-DD with an optional ISO time.
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) return false;
  if (Number.isNaN(Date.parse(value))) return false;

  // JavaScript can roll February 30 into March. Check the original calendar day.
  const day = value.slice(0, 10);
  return new Date(day).toISOString().slice(0, 10) === day;
}

function validateFields(body) {
  if (!body || Array.isArray(body) || Object.keys(body).length === 0) {
    return 'Provide application fields.';
  }
  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) return 'Unsupported application field.';
    const value = body[field];
    if (dateFields.includes(field)) {
      if (value !== null && !isValidDate(value)) return 'Invalid date for ' + field + '.';
    } else if (typeof value !== 'string') {
      return field + ' must be text.';
    }
  }
  // The model checks required fields, allowed statuses and HTTP(S) links.
  return null;
}

async function createApplication(req, res) {
  const error = validateFields(req.body);
  if (error) return res.status(400).json({ error });

  const application = await JobApplication.create({ ...req.body, userId: req.user._id });
  res.status(201).json({ application });
}

async function listApplications(req, res) {
  const query = req.query;
  for (const key of Object.keys(query)) {
    if (!['search', 'status', 'sort'].includes(key) || typeof query[key] !== 'string') {
      return res.status(400).json({ error: 'Use search, status and sort at most once each.' });
    }
  }

  const { search, status, sort = 'newest' } = query;
  if (!['newest', 'deadline'].includes(sort)) {
    return res.status(400).json({ error: 'Sort must be newest or deadline.' });
  }
  const filter = { userId: req.user._id };
  if (status !== undefined) {
    if (!statuses.includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    filter.status = status;
  }
  if (search !== undefined) {
    if (!search.trim() || search.length > 100 || search.includes('\0')) {
      return res.status(400).json({ error: 'Enter a search term of 1 to 100 characters.' });
    }
    // Treat punctuation such as the plus signs in C++ as literal text.
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'i');
    filter.$or = [{ company: pattern }, { position: pattern }];
  }

  const applications = await JobApplication.find(filter).sort({ createdAt: -1, _id: -1 });
  if (sort === 'deadline') {
    // Keep past and missing deadlines at the end in newest-first order.
    const now = new Date();
    applications.sort((a, b) => {
      const first = a.deadline >= now ? a.deadline.getTime() : Infinity;
      const second = b.deadline >= now ? b.deadline.getTime() : Infinity;
      return first === second ? 0 : first - second;
    });
  }
  res.json({ applications });
}

async function getStats(req, res) {
  const applications = await JobApplication.find({ userId: req.user._id })
    .select('status deadline').lean();
  const now = new Date();
  const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const stats = {
    total: applications.length,
    applied: 0, assessment: 0, interview: 0, selected: 0, rejected: 0,
    upcomingDeadlines: 0,
  };
  for (const application of applications) {
    stats[application.status.toLowerCase()]++;
    if (application.deadline >= now && application.deadline <= weekEnd) {
      stats.upcomingDeadlines++;
    }
  }
  res.json({ stats });
}

async function getApplication(req, res) {
  const application = await JobApplication.findOne({ _id: req.params.id, userId: req.user._id });
  if (!application) return res.status(404).json({ error: 'Application not found.' });
  res.json({ application });
}

async function updateApplication(req, res) {
  const error = validateFields(req.body);
  if (error) return res.status(400).json({ error });

  const application = await JobApplication.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: req.body },
    { returnDocument: 'after', runValidators: true }
  );
  if (!application) return res.status(404).json({ error: 'Application not found.' });
  res.json({ application });
}

async function deleteApplication(req, res) {
  const application = await JobApplication.findOneAndDelete({
    _id: req.params.id, userId: req.user._id,
  });
  if (!application) return res.status(404).json({ error: 'Application not found.' });
  res.json({ message: 'Application deleted.' });
}

module.exports = {
  createApplication, listApplications, getStats, getApplication, updateApplication, deleteApplication,
};
