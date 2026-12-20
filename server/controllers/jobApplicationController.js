const JobApplication = require('../models/JobApplication');

const dateFields = ['appliedAt', 'deadline', 'assessmentDate', 'interviewDate'];
const allowedFields = ['company', 'position', 'status', 'applicationLink', 'notes', ...dateFields];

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
  const applications = await JobApplication.find({ userId: req.user._id });
  res.json({ applications });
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
  createApplication, listApplications, getApplication, updateApplication, deleteApplication,
};
