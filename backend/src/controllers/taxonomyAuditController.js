// ============================================================
// FFDB - Flora and Fauna Database of Bangladesh
// Taxonomy Audit Controller (Admin only)
// ============================================================

const {
  runTaxonomyAuditBatch,
  listTaxonomyAlerts,
  approveTaxonomyAlert,
  dismissTaxonomyAlert,
} = require('../services/taxonomyAuditService');

async function getTaxonomyAlerts(req, res, next) {
  try {
    const { status = 'pending', limit = 100 } = req.query;
    const data = await listTaxonomyAlerts({ status, limit });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function runTaxonomyAudit(req, res, next) {
  try {
    const { limit = 50, force = false } = req.body || {};
    const summary = await runTaxonomyAuditBatch({ limit, force: Boolean(force) });
    if (summary.skipped) {
      return res.status(409).json({
        success: false,
        message: summary.reason,
      });
    }
    res.json({
      success: true,
      message: `Checked ${summary.checked} species; found ${summary.flagged} taxonomy update(s).`,
      data: summary,
    });
  } catch (err) {
    next(err);
  }
}

async function approveAlert(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ success: false, message: 'Invalid alert ID' });
    }
    const updated = await approveTaxonomyAlert(id);
    res.json({
      success: true,
      message: `Updated scientific name to "${updated.suggested_name}".`,
      data: updated,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
}

async function dismissAlert(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ success: false, message: 'Invalid alert ID' });
    }
    const updated = await dismissTaxonomyAlert(id);
    res.json({
      success: true,
      message: 'Taxonomy alert dismissed.',
      data: updated,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
}

module.exports = {
  getTaxonomyAlerts,
  runTaxonomyAudit,
  approveAlert,
  dismissAlert,
};
