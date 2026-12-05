import {
  archiveClientById,
  createClient,
  getClientById,
  listClients,
  updateClientById,
  updateClientStatus,
} from '../services/clientService.js';

function handleValidationOrDuplicateError(error, res, next) {
  if (error?.name === 'ValidationError') {
    const firstMsg = Object.values(error.errors)[0]?.message || 'Validation failed.';
    return res.status(400).json({
      success: false,
      message: firstMsg,
    });
  }
  if (error?.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A client with this email already exists in your firm.',
    });
  }
  return next(error);
}

export async function createClientHandler(req, res, next) {
  try {
    const client = await createClient({ user: req.user, payload: req.body });
    return res.status(201).json({
      success: true,
      client,
    });
  } catch (error) {
    return handleValidationOrDuplicateError(error, res, next);
  }
}

export async function listClientsHandler(req, res, next) {
  try {
    const result = await listClients({ user: req.user, query: req.query });
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getClientByIdHandler(req, res, next) {
  try {
    const data = await getClientById({ user: req.user, id: req.params.id });
    return res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateClientHandler(req, res, next) {
  try {
    const client = await updateClientById({
      user: req.user,
      id: req.params.id,
      payload: req.body,
    });
    return res.json({
      success: true,
      client,
    });
  } catch (error) {
    return handleValidationOrDuplicateError(error, res, next);
  }
}

export async function updateClientStatusHandler(req, res, next) {
  try {
    const client = await updateClientStatus({
      user: req.user,
      id: req.params.id,
      status: req.body?.status,
    });
    return res.json({
      success: true,
      client,
    });
  } catch (error) {
    return next(error);
  }
}

export async function archiveClientHandler(req, res, next) {
  try {
    const result = await archiveClientById({ user: req.user, id: req.params.id });
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}
