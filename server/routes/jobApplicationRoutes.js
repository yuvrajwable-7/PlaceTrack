const router = require('express').Router();
const mongoose = require('mongoose');
const { requireSecret, authenticate } = require('../middleware/auth');
const {
  createApplication, listApplications, getStats, getApplication, updateApplication, deleteApplication,
} = require('../controllers/jobApplicationController');

router.use(requireSecret, authenticate);

router.param('id', (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ error: 'Invalid application ID.' });
  }
  next();
});

router.post('/', createApplication);
router.get('/', listApplications);
router.get('/stats', getStats);
router.get('/:id', getApplication);
router.put('/:id', updateApplication);
router.delete('/:id', deleteApplication);

module.exports = router;
