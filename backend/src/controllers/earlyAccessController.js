import { submitEarlyAccessEnquiry } from '../services/earlyAccessService.js';

export async function submitEarlyAccessEnquiryHandler(req, res, next) {
  try {
    const enquiry = await submitEarlyAccessEnquiry(req.body || {});
    res.status(201).json({
      success: true,
      message: 'Thank you! Your early access request has been received.',
      enquiry,
    });
  } catch (error) {
    next(error);
  }
}
