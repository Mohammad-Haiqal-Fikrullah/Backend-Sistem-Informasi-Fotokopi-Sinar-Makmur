import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import * as userRepository from '../repositories/userRepository.js';
import AppError from '../utils/appError.js';
import { isValidEmail, normalizePhoneNumber } from '../utils/phoneNormalizer.js';

const BCRYPT_SALT_ROUNDS = 10;

/**
 * Membentuk inisial maksimal 2 huruf kapital dari nama lengkap pengguna.
 * @param {string} fullName
 * @returns {string}
 */
function generateInitials(fullName) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

/**
 * Membentuk objek pengguna yang aman dikirim ke klien (tanpa password_hash & metadata internal).
 */
function sanitizeUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone_number: user.phone_number,
    user_role: user.user_role,
    initials: user.initials,
    badge_label: user.badge_label ?? null,
  };
}

/**
 * Menerbitkan JWT Bearer token untuk pengguna yang terautentikasi.
 */
function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      id: user.id,
      user_role: user.user_role,
      email: user.email,
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

const VALID_USER_ROLES = ['Pelanggan', 'Admin'];

/**
 * Memvalidasi dan menyimpan akun baru ke database dengan role yang ditentukan server.
 */
async function createAccountWithRole({ payload, forcedRole, idPrefix, badgeLabel }) {
  const fullName = typeof payload.full_name === 'string' ? payload.full_name.trim() : '';
  const rawEmail = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const rawPhone = typeof payload.phone_number === 'string' ? payload.phone_number : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (fullName.length < 2 || fullName.length > 120) {
    throw new AppError('Nama lengkap harus terdiri dari 2 hingga 120 karakter', 400);
  }

  if (!isValidEmail(rawEmail)) {
    throw new AppError('Format alamat email tidak valid', 400);
  }

  const normalizedPhone = normalizePhoneNumber(rawPhone);
  if (!normalizedPhone) {
    throw new AppError(
      'Format nomor WhatsApp tidak valid. Gunakan format 08xx atau +628xx',
      400
    );
  }

  if (password.length < 8) {
    throw new AppError('Kata sandi minimal harus 8 karakter', 400);
  }

  // Periksa duplikasi email maupun nomor WhatsApp sebelum membuat akun
  const existingUser = await userRepository.findByEmailOrPhone(rawEmail, normalizedPhone);
  if (existingUser) {
    if (existingUser.email === rawEmail) {
      throw new AppError('Email sudah terdaftar', 409);
    }
    throw new AppError('Nomor WhatsApp sudah terdaftar', 409);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const newUserId = `${idPrefix}-${Date.now()}${Math.floor(Math.random() * 90 + 10)}`;
  const initials = generateInitials(fullName);

  try {
    return await userRepository.createUser({
      id: newUserId,
      full_name: fullName,
      email: rawEmail,
      phone_number: normalizedPhone,
      user_role: forcedRole,
      password_hash: passwordHash,
      initials,
      badge_label: badgeLabel,
    });
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      throw new AppError('Email atau nomor WhatsApp sudah terdaftar', 409);
    }
    throw err;
  }
}

/**
 * Mendaftarkan akun pelanggan baru.
 * Aturan wajib: selalu memaksa user_role = 'Pelanggan' dan mengabaikan role dari client.
 */
export async function registerCustomer(payload) {
  const password = typeof payload.password === 'string' ? payload.password : '';
  const confirmPassword = payload.confirm_password;
  const agreeTerms = payload.agree_terms;

  if (confirmPassword !== undefined && confirmPassword !== password) {
    throw new AppError('Konfirmasi kata sandi tidak cocok', 400);
  }

  if (agreeTerms === false) {
    throw new AppError('Anda wajib menyetujui syarat dan ketentuan layanan', 400);
  }

  // Paksa role selalu Pelanggan untuk registrasi publik (larangan keras agent.md)
  const createdUser = await createAccountWithRole({
    payload,
    forcedRole: 'Pelanggan',
    idPrefix: 'usr',
    badgeLabel: null,
  });

  const sanitizedUser = sanitizeUser(createdUser);
  const token = signAccessToken(sanitizedUser);

  return {
    token,
    user: sanitizedUser,
  };
}

/**
 * Mengautentikasi pengguna menggunakan email atau nomor WhatsApp (08xx / +62xx).
 */
export async function loginUser(payload) {
  const rawIdentifier =
    typeof payload.identifier === 'string' ? payload.identifier.trim() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';
  const portal = payload.portal;

  if (!rawIdentifier || !password) {
    throw new AppError('Email/nomor WhatsApp dan kata sandi wajib diisi', 400);
  }

  if (portal !== undefined && portal !== 'customer' && portal !== 'admin') {
    throw new AppError('Parameter portal tidak valid (gunakan customer atau admin)', 400);
  }

  let user = null;
  if (rawIdentifier.includes('@')) {
    user = await userRepository.findByEmail(rawIdentifier.toLowerCase());
  } else {
    const normalizedPhone = normalizePhoneNumber(rawIdentifier);
    if (normalizedPhone) {
      user = await userRepository.findByPhoneNumber(normalizedPhone);
    }
  }

  if (!user) {
    throw new AppError('Email/nomor WhatsApp atau kata sandi salah', 401);
  }

  if (!user.is_active) {
    throw new AppError('Akun Anda sedang dinonaktifkan. Hubungi pengelola.', 403);
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    throw new AppError('Email/nomor WhatsApp atau kata sandi salah', 401);
  }

  // Portal admin menolak akun dengan role Pelanggan sesuai kontrak API_SPECH.md
  if (portal === 'admin' && user.user_role !== 'Admin') {
    throw new AppError(
      'Akses portal admin ditolak. Akun Anda tidak memiliki hak akses Admin.',
      403
    );
  }

  const sanitizedUser = sanitizeUser(user);
  const token = signAccessToken(sanitizedUser);

  return {
    token,
    user: sanitizedUser,
  };
}

/**
 * Mengambil profil terbaru pengguna yang sedang terautentikasi.
 */
export async function getAuthenticatedProfile(userId) {
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new AppError('Akun pengguna tidak ditemukan', 404);
  }

  if (!user.is_active) {
    throw new AppError('Akun pengguna tidak aktif', 403);
  }

  return sanitizeUser(user);
}

/**
 * Mengambil seluruh daftar akun pengguna tanpa password_hash (khusus Admin).
 */
export async function listUsers(query = {}) {
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const users = await userRepository.findAllUsers(search);
  return users.map((u) => ({
    ...sanitizeUser(u),
    is_active: Boolean(u.is_active),
  }));
}

/**
 * Membuat akun pengguna baru oleh Admin (default role: Admin).
 */
export async function createManagedUser(payload) {
  const requestedRole = payload.user_role !== undefined ? payload.user_role : 'Admin';
  if (!VALID_USER_ROLES.includes(requestedRole)) {
    throw new AppError('Parameter user_role harus berupa Admin atau Pelanggan', 400);
  }

  const createdUser = await createAccountWithRole({
    payload,
    forcedRole: requestedRole,
    idPrefix: requestedRole === 'Admin' ? 'admin' : 'usr',
    badgeLabel: requestedRole === 'Admin' ? 'Admin Venue' : null,
  });

  return sanitizeUser(createdUser);
}

/**
 * Mengubah role akun pengguna oleh Admin.
 */
export async function updateUserRole(actorAdminId, targetUserId, payload) {
  const nextRole = payload.user_role;
  if (!VALID_USER_ROLES.includes(nextRole)) {
    throw new AppError('Parameter user_role harus berupa Pelanggan atau Admin', 400);
  }

  const targetUser = await userRepository.findById(targetUserId);
  if (!targetUser) {
    throw new AppError('Akun pengguna tidak ditemukan', 404);
  }

  if (actorAdminId === targetUserId && nextRole !== 'Admin') {
    throw new AppError('Admin tidak diperbolehkan menurunkan role akun dirinya sendiri', 422);
  }

  const nextBadgeLabel =
    nextRole === 'Admin' ? targetUser.badge_label || 'Admin Venue' : null;

  const updated = await userRepository.updateUserRole(targetUserId, nextRole, nextBadgeLabel);
  return sanitizeUser(updated);
}

/**
 * Menghapus akun pengguna oleh Admin (dilarang menghapus akun dirinya sendiri).
 */
export async function deleteUser(actorAdminId, targetUserId) {
  if (actorAdminId === targetUserId) {
    throw new AppError('Admin tidak diperbolehkan menghapus akun dirinya sendiri', 422);
  }

  const targetUser = await userRepository.findById(targetUserId);
  if (!targetUser) {
    throw new AppError('Akun pengguna tidak ditemukan', 404);
  }

  await userRepository.deleteUserById(targetUserId);
  return { id: targetUserId };
}
