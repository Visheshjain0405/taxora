import {
  getEarlyAccessEnquiryById,
  getEarlyAccessOverview,
  listEarlyAccessEnquiries,
  updateEarlyAccessEnquiry,
} from '../services/superAdminEarlyAccessService.js';

export async function getEarlyAccessOverviewHandler(_req, res, next) {
  try {
    const overview = await getEarlyAccessOverview();
    res.json({ success: true, overview });
  } catch (error) {
    next(error);
  }
}

export async function listEarlyAccessEnquiriesHandler(req, res, next) {
  try {
    const result = await listEarlyAccessEnquiries(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getEarlyAccessEnquiryByIdHandler(req, res, next) {
  try {
    const enquiry = await getEarlyAccessEnquiryById(req.params.id);
    res.json({ success: true, enquiry });
  } catch (error) {
    next(error);
  }
}

export async function updateEarlyAccessEnquiryHandler(req, res, next) {
  try {
    const enquiry = await updateEarlyAccessEnquiry({
      id: req.params.id,
      payload: req.body || {},
      superAdmin: req.superAdmin,
    });
    res.json({
      success: true,
      message: 'Early access enquiry updated successfully.',
      enquiry,
    });
  } catch (error) {
    next(error);
  }
}
