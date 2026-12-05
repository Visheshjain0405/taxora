import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { getClientRecentActivity, logClientActivity } from './activityService.js';

function maskPan(pan) {
  if (!pan) return '';
  if (pan.length < 4) return 'XXXX';
  return `${'X'.repeat(pan.length - 4)}${pan.slice(-4)}`;
}

function toClientListDTO(doc) {
  return {
    id: doc._id.toString(),
    clientId: doc.clientId,
    fullName: doc.fullName,
    email: doc.email,
    phone: doc.phone,
    companyName: doc.companyName,
    clientType: doc.clientType,
    hasPan: Boolean(doc.panNumber),
    panMasked: maskPan(doc.panNumber),
    city: doc.city,
    state: doc.state,
    status: doc.status,
    totalDocuments: doc.totalDocuments || 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toClientDetailDTO(doc) {
  return {
    id: doc._id.toString(),
    clientId: doc.clientId,
    fullName: doc.fullName,
    email: doc.email,
    phone: doc.phone,
    companyName: doc.companyName,
    clientType: doc.clientType,
    panNumber: doc.panNumber || '',
    panMasked: maskPan(doc.panNumber),
    address: doc.address,
    city: doc.city,
    state: doc.state,
    pinCode: doc.pinCode,
    notes: doc.notes || '',
    status: doc.status,
    totalDocuments: doc.totalDocuments || 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function pickWritableClientFields(payload = {}) {
  const allowed = {};
  const fields = [
    'fullName',
    'email',
    'phone',
    'companyName',
    'clientType',
    'panNumber',
    'address',
    'city',
    'state',
    'pinCode',
    'notes',
  ];

  for (const field of fields) {
    if (payload[field] !== undefined) {
      allowed[field] = typeof payload[field] === 'string' ? payload[field].trim() : payload[field];
    }
  }

  if (allowed.email) {
    allowed.email = allowed.email.toLowerCase();
  }
  if (allowed.panNumber !== undefined) {
    allowed.panNumber = String(allowed.panNumber || '').toUpperCase();
  }
  if (allowed.clientType) {
    allowed.clientType = String(allowed.clientType).toUpperCase();
  }

  return allowed;
}

function assertValidObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error('Invalid client identifier.');
    err.statusCode = 400;
    throw err;
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function createClient({ user, payload }) {
  const data = pickWritableClientFields(payload);

  if (data.email) {
    const existing = await Client.findOne({
      firmId: user.firmId,
      email: data.email,
      isDeleted: false,
    });
    if (existing) {
      const err = new Error('A client with this email already exists in your firm.');
      err.statusCode = 409;
      throw err;
    }
  }

  const client = await Client.create({
    ...data,
    firmId: user.firmId,
    createdBy: user.id,
    status: 'ACTIVE',
  });

  await logClientActivity({
    firmId: user.firmId,
    user,
    action: 'Created client profile',
    actionType: 'CREATE_CLIENT',
    client,
    details: `${client.clientType} · ${client.clientId}`,
  });

  return toClientDetailDTO(client);
}

export async function listClients({ user, query }) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const status = typeof query.status === 'string' ? query.status.trim().toUpperCase() : '';
  const clientType =
    typeof query.clientType === 'string' ? query.clientType.trim().toUpperCase() : '';

  const filter = {
    firmId: user.firmId,
    isDeleted: false,
  };

  if (status === 'ACTIVE' || status === 'INACTIVE') {
    filter.status = status;
  }

  if (clientType === 'INDIVIDUAL' || clientType === 'BUSINESS') {
    filter.clientType = clientType;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { fullName: regex },
      { email: regex },
      { phone: regex },
      { companyName: regex },
      { clientId: regex },
      { city: regex },
    ];
  }

  const [items, total, activeCount, totalCount] = await Promise.all([
    Client.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Client.countDocuments(filter),
    Client.countDocuments({ firmId: user.firmId, isDeleted: false, status: 'ACTIVE' }),
    Client.countDocuments({ firmId: user.firmId, isDeleted: false }),
  ]);

  return {
    clients: items.map(toClientListDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      totalClients: totalCount,
      activeClients: activeCount,
      inactiveClients: totalCount - activeCount,
    },
  };
}

export async function getClientById({ user, id }) {
  assertValidObjectId(id);

  const client = await Client.findOne({
    _id: id,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  const [recentActivity, activeDocCount, latestDoc] = await Promise.all([
    getClientRecentActivity({
      firmId: user.firmId,
      clientObjectId: client._id,
      limit: 10,
    }),
    Document.countDocuments({
      firmId: user.firmId,
      clientId: client._id,
      status: 'ACTIVE',
    }),
    Document.findOne({
      firmId: user.firmId,
      clientId: client._id,
      status: 'ACTIVE',
    })
      .sort({ createdAt: -1 })
      .select('createdAt')
      .lean(),
  ]);

  return {
    client: toClientDetailDTO(client),
    documentStats: {
      totalDocuments: activeDocCount,
      lastUploadedAt: latestDoc?.createdAt || null,
    },
    recentActivity: recentActivity.map((log) => ({
      id: log._id.toString(),
      action: log.action,
      actionType: log.actionType,
      userName: log.userName,
      userRole: log.userRole,
      details: log.details,
      createdAt: log.createdAt,
    })),
  };
}

export async function updateClientById({ user, id, payload }) {
  assertValidObjectId(id);

  const client = await Client.findOne({
    _id: id,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  const updates = pickWritableClientFields(payload);

  if (updates.email && updates.email !== client.email) {
    const duplicate = await Client.findOne({
      firmId: user.firmId,
      email: updates.email,
      isDeleted: false,
      _id: { $ne: client._id },
    });
    if (duplicate) {
      const err = new Error('Another client with this email already exists in your firm.');
      err.statusCode = 409;
      throw err;
    }
  }

  Object.assign(client, updates);
  await client.save();

  await logClientActivity({
    firmId: user.firmId,
    user,
    action: 'Updated client profile',
    actionType: 'UPDATE_CLIENT',
    client,
    details: `${client.clientId}`,
  });

  return toClientDetailDTO(client);
}

export async function updateClientStatus({ user, id, status }) {
  assertValidObjectId(id);

  const client = await Client.findOne({
    _id: id,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  let nextStatus;
  if (status) {
    const normalized = String(status).toUpperCase();
    if (normalized !== 'ACTIVE' && normalized !== 'INACTIVE') {
      const err = new Error('Status must be ACTIVE or INACTIVE.');
      err.statusCode = 400;
      throw err;
    }
    nextStatus = normalized;
  } else {
    nextStatus = client.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
  }

  client.status = nextStatus;
  await client.save();

  await logClientActivity({
    firmId: user.firmId,
    user,
    action: nextStatus === 'ACTIVE' ? 'Activated client' : 'Deactivated client',
    actionType: 'STATUS_CLIENT',
    client,
    details: `Status changed to ${nextStatus}`,
  });

  return toClientDetailDTO(client);
}

export async function archiveClientById({ user, id }) {
  assertValidObjectId(id);

  const client = await Client.findOne({
    _id: id,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  client.isDeleted = true;
  client.status = 'INACTIVE';
  client.deletedAt = new Date();
  client.deletedBy = user.id;
  await client.save();

  await logClientActivity({
    firmId: user.firmId,
    user,
    action: 'Archived client',
    actionType: 'ARCHIVE_CLIENT',
    client,
    details: `Archived ${client.clientId}`,
  });

  return { id: client._id.toString(), archived: true };
}
